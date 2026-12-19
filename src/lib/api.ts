import { isRetiredDoctorRecord } from "@familydent/contracts/retired-doctors";
import {
  applicationAttemptStartedAt,
  isClocklessApplicationKey,
  visitDateError,
  type BookingRequest,
  type TourismRequest,
} from "@familydent/contracts/applications";
import type { ContentType } from "@familydent/contracts/content-fields";
import type { PublicCollections, PublicContentResponse } from "@familydent/contracts/content-types";
import { normalizeApiBaseUrl } from "./api-url";
import { registerMediaFallbacks } from "./media";

const viteEnv = (
  import.meta as ImportMeta & { env?: { VITE_API_URL?: string; DEV?: boolean } }
).env;
const apiBaseUrl = normalizeApiBaseUrl(viteEnv?.VITE_API_URL || "");

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiError("Не удалось связаться с сервером. Проверьте соединение и повторите попытку. Если отправляли заявку, повторите её с теми же данными.", 0);
  }
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const mutation = init?.method === "POST";
  const response = await apiFetch(`${apiBaseUrl}${path}`, {
    ...init,
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    headers: {
      ...(mutation ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  let payload: { error?: string; ok?: boolean; code?: string; id?: unknown };
  try { payload = await response.json(); }
  catch {
    if (response.ok) throw new ApiError("Некорректный ответ сервера", 502);
    payload = {};
  }
  if (!response.ok) {
    const message = response.status >= 500
      ? "Сервис временно недоступен. Повторите попытку позже с теми же данными."
      : response.status === 429
        ? "Слишком много запросов. Повторите попытку позже с теми же данными."
        : typeof payload?.error === "string" ? payload.error : "Ошибка запроса";
    throw new ApiError(message, response.status, typeof payload?.code === "string" ? payload.code : undefined);
  }
  if (!payload || typeof payload !== "object")
    throw new ApiError("Некорректный ответ сервера", 502);
  if (mutation && (response.status !== 201 || payload.ok !== true ||
      typeof payload.id !== "string" || !/^[a-f0-9]{24}$/i.test(payload.id)))
    throw new ApiError("Некорректный ответ сервера", 502);
  return payload as T;
}

const pendingContent = new Map<ContentType, Promise<PublicCollections[ContentType]>>();

export async function getContent<K extends ContentType>(type: K): Promise<PublicCollections[K]> {
  const pending = pendingContent.get(type);
  if (pending) return pending as Promise<PublicCollections[K]>;
  const load = readContent(type);
  pendingContent.set(type, load);
  try {
    return await load;
  } finally {
    pendingContent.delete(type);
  }
}

async function readContent<K extends ContentType>(type: K): Promise<PublicCollections[K]> {
  const result = await request<PublicContentResponse<K>>(
    `/api/content/${encodeURIComponent(type)}`,
  );
  if (!Array.isArray(result.data))
    throw new ApiError("Некорректный ответ сервера", 502);
  if (result.mediaFallbacks) registerMediaFallbacks(result.mediaFallbacks);
  const data = result.data;
  return (type === "doctors" || type === "team")
    ? data.filter(row => !isRetiredDoctorRecord(type, row)) as PublicCollections[K]
    : data;
}

export function reportContentUnavailable() {
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event("familydent:content-unavailable"));
}

// An empty published collection stays empty; failed requests never resurrect bootstrap content.
export async function loadContent<K extends ContentType>(type: K): Promise<PublicCollections[K]> {
  try {
    return await getContent(type);
  } catch {
    reportContentUnavailable();
    return [];
  }
}

export type ApplicationKind = "booking" | "tourism_consultation";
type ApplicationAttempt = { version: 1; kind: ApplicationKind; key: string; startedAt: number | null };
type AttemptStatus = "none" | "sending" | "retry" | "expired" | "unavailable" | "memory" | "sending-memory" | "retry-memory";
type PendingAttempt = { metadata: ApplicationAttempt; identity?: string; expired?: boolean };
const paths = { booking: "/api/bookings", tourism_consultation: "/api/tourism-consultations" };
const applicationStorageKey = (kind: ApplicationKind) => `familydent:application:${kind}`;
// null means the user closed the attempt or received a receipt, even if removeItem failed.
const attempts = new Map<ApplicationKind, PendingAttempt | null>();
const activeSubmissions = new Map<ApplicationKind, { body: string; submission: Promise<void> }>();
const attemptListeners = new Set<() => void>();
const preWriteErrors = new Set([
  "VALIDATION_ERROR", "JSON_REQUIRED", "INVALID_JSON", "PAYLOAD_TOO_LARGE",
  "ORIGIN_FORBIDDEN", "RATE_LIMITED", "VISIT_DATE_IN_PAST", "IDEMPOTENCY_CLOCK", "DOCTOR_UNAVAILABLE",
]);

export function subscribeToApplicationAttempts(listener: () => void) {
  attemptListeners.add(listener);
  return () => { attemptListeners.delete(listener); };
}

function notifyAttemptChanged() {
  for (const listener of attemptListeners) listener();
}

function readStoredAttempt(kind: ApplicationKind): ApplicationAttempt | "unavailable" | "memory" | null {
  let raw: string | null;
  try {
    raw = window.sessionStorage.getItem(applicationStorageKey(kind));
  } catch {
    return "memory";
  }
  if (raw === null) return null;
  try {
    const metadata: Partial<ApplicationAttempt> = JSON.parse(raw);
    if (metadata?.version === 1 && metadata.kind === kind && typeof metadata.key === "string" &&
        metadata.startedAt !== undefined && (metadata.startedAt === null
          ? isClocklessApplicationKey(metadata.key)
          : applicationAttemptStartedAt(metadata.key) === metadata.startedAt)) {
      return { version: 1, kind, key: metadata.key, startedAt: metadata.startedAt };
    }
  } catch { /* An unreadable marker needs an explicit reset. */ }
  return "unavailable";
}

function readAttempt(kind: ApplicationKind): PendingAttempt | "unavailable" | "memory" | null {
  const known = attempts.get(kind);
  if (known !== undefined) return known;
  const metadata = readStoredAttempt(kind);
  if (!metadata || typeof metadata === "string") return metadata;
  const pending = { metadata };
  attempts.set(kind, pending);
  return pending;
}

function saveAttempt(kind: ApplicationKind, pending: PendingAttempt | null) {
  attempts.set(kind, pending);
  try {
    const key = applicationStorageKey(kind);
    if (pending) window.sessionStorage.setItem(key, JSON.stringify(pending.metadata));
    else {
      window.sessionStorage.removeItem(key);
      attempts.delete(kind);
    }
  } catch { /* The in-memory key still protects retries in this document. */ }
}

export function applicationAttemptStatus(kind: ApplicationKind): AttemptStatus {
  const sending = activeSubmissions.has(kind);
  const pending = readAttempt(kind);
  if (!pending || typeof pending === "string") {
    if (sending) return pending === "memory" ? "sending-memory" : "sending";
    return pending ?? "none";
  }
  if (pending.expired) return "expired";
  const stored = readStoredAttempt(kind);
  const persisted = stored && typeof stored !== "string" && stored.key === pending.metadata.key;
  if (sending) return persisted ? "sending" : "sending-memory";
  return persisted ? "retry" : "retry-memory";
}

export function discardApplicationAttempt(kind: ApplicationKind) {
  if (activeSubmissions.has(kind)) return;
  saveAttempt(kind, null);
  notifyAttemptChanged();
}

// Use the existing uncached liveness endpoint. A missing Date header must not prevent a POST.
export async function applicationTime(): Promise<Date | undefined> {
  try {
    const response = await fetch(`${apiBaseUrl}/api/health/live`, {
      method: "HEAD", credentials: "omit", redirect: "error", cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    const date = Date.parse(response.headers.get("Date") ?? "");
    if (response.ok && /^\d{13}$/.test(String(date))) return new Date(date);
  } catch { /* The API still validates visit dates and key deadlines. */ }
}

async function hashIdentity(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function submitApplication(kind: ApplicationKind, payload: BookingRequest | TourismRequest, retry: boolean): Promise<void> {
  const body = JSON.stringify(Object.fromEntries(Object.entries(payload).sort(([a], [b]) => a.localeCompare(b))));
  const active = activeSubmissions.get(kind);
  if (active) {
    if (active.body === body) return active.submission;
    throw new ApiError("Дождитесь результата предыдущей отправки.", 409);
  }
  const submission = sendApplication(kind, body, retry, "preferredDate" in payload ? payload.preferredDate : undefined);
  activeSubmissions.set(kind, { body, submission });
  notifyAttemptChanged();
  try {
    await submission;
  } finally {
    activeSubmissions.delete(kind);
    notifyAttemptChanged();
  }
}

async function sendApplication(kind: ApplicationKind, body: string, retry: boolean, preferredDate?: string) {
  const identity = await hashIdentity(body);
  const previous = readAttempt(kind);
  if (previous === "unavailable")
    throw new ApiError("Уточните статус предыдущей заявки или начните новую.", 409, "ATTEMPT_STORAGE_UNAVAILABLE");

  let pending = previous === "memory" ? null : previous;
  const firstAttempt = !pending;
  if (pending) {
    if (pending.expired)
      throw new ApiError("Срок безопасного повтора истёк. Уточните статус заявки по телефону.", 409, "IDEMPOTENCY_EXPIRED");
    if (pending.identity && pending.identity !== identity)
      throw new ApiError("Данные изменились. Восстановите исходные данные для повтора или уточните статус заявки по телефону.", 409, "IDEMPOTENCY_CONFLICT");
    if (!retry && !pending.identity)
      throw new ApiError("Результат предыдущей отправки неизвестен. Выберите повтор заявки.", 409);
  } else {
    if (retry) throw new ApiError("Предыдущая попытка уже закрыта. Проверьте данные перед новой отправкой.", 409);
    const now = await applicationTime();
    if (preferredDate && now && Number.isFinite(Date.parse(preferredDate))) {
      const error = visitDateError(new Date(preferredDate), now);
      if (error) throw new ApiError(error, 400, "VISIT_DATE_IN_PAST");
    }
    const startedAt = now?.getTime() ?? null;
    const random = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    const key = startedAt === null ? `fd0_${random}` : `fd1_${startedAt}_${random}`;
    pending = { metadata: { version: 1, kind, startedAt, key }, identity };
  }
  saveAttempt(kind, pending);
  notifyAttemptChanged();
  try {
    await request(paths[kind], {
      method: "POST",
      headers: { "Idempotency-Key": pending.metadata.key },
      body,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.code === "IDEMPOTENCY_EXPIRED") pending.expired = true;
      if (firstAttempt && error.status >= 400 && error.status < 500 &&
          error.code && preWriteErrors.has(error.code)) saveAttempt(kind, null);
    }
    throw error;
  }
  saveAttempt(kind, null);
}

export async function createBooking(payload: BookingRequest, retry = false): Promise<void> {
  await submitApplication("booking", payload, retry);
}

export async function createTourismConsultation(payload: TourismRequest, retry = false): Promise<void> {
  await submitApplication("tourism_consultation", payload, retry);
}
