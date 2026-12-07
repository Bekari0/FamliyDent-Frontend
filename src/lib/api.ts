import type { BookingRequest, TourismRequest } from "@familydent/contracts/applications";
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
function idempotencyKey(): string {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("")
  );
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
  let payload: { error?: string; ok?: boolean; code?: string };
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
  if (!payload || typeof payload !== "object" || (mutation && payload.ok !== true))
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
  return result.data;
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

// Keep only hashed identities in memory; no patient payloads or tokens in storage.
// A lost response must not turn a retry into a second application/outbox event.
const uncertainSubmissions = new Map<string, {
  key: string;
  startedAt: number;
}>();
const activeSubmissions = new Map<string, Promise<void>>();
const preWriteErrors = new Set([
  "VALIDATION_ERROR", "JSON_REQUIRED", "INVALID_JSON", "PAYLOAD_TOO_LARGE",
  "ORIGIN_FORBIDDEN", "RATE_LIMITED",
]);
async function hashIdentity(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
async function submitApplication(path: string, payload: object): Promise<void> {
  const canonical = JSON.stringify(Object.fromEntries(Object.entries(payload).sort(([a], [b]) => a.localeCompare(b))));
  const identity = await hashIdentity(`${path}:${canonical}`);
  const active = activeSubmissions.get(identity);
  if (active) return active;
  const submission = sendApplication(path, canonical, identity);
  activeSubmissions.set(identity, submission);
  try {
    await submission;
  } finally {
    activeSubmissions.delete(identity);
  }
}

async function sendApplication(path: string, body: string, identity: string): Promise<void> {
  let pending = uncertainSubmissions.get(identity);
  // The backend may create a new application once the previous key expires.
  if (pending && Date.now() - pending.startedAt >= 86_400_000)
    throw new ApiError("Срок безопасного повтора истёк. Уточните статус заявки по телефону.", 409);
  const firstAttempt = !pending;
  if (!pending) {
    if (uncertainSubmissions.size >= 50)
      throw new ApiError("Проверьте статус предыдущих заявок перед новой отправкой", 409);
    pending = { key: idempotencyKey(), startedAt: Date.now() };
    uncertainSubmissions.set(identity, pending);
  }
  try {
    const result = await request<{ id?: unknown }>(path, {
      method: "POST",
      headers: { "Idempotency-Key": pending.key },
      body,
    });
    if (typeof result.id !== "string" || !result.id)
      throw new ApiError("Некорректный ответ сервера", 502);
    uncertainSubmissions.delete(identity);
  } catch (error) {
    if (firstAttempt && error instanceof ApiError && error.code &&
        error.status >= 400 && error.status < 500 && preWriteErrors.has(error.code))
      uncertainSubmissions.delete(identity);
    throw error;
  }
}

export async function createBooking(payload: BookingRequest): Promise<void> {
  await submitApplication("/api/bookings", payload);
}

export async function createTourismConsultation(payload: TourismRequest): Promise<void> {
  await submitApplication("/api/tourism-consultations", payload);
}
