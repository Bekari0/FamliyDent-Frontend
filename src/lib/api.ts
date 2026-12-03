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

type SessionContext = { csrfToken: string | null; subject: string };
async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiError("Не удалось связаться с сервером. Проверьте соединение и повторите попытку. Если отправляли заявку, повторите её с теми же данными.", 0);
  }
}
async function sessionContext(): Promise<SessionContext> {
  const response = await apiFetch(`${apiBaseUrl}/api/auth/me`, {
    credentials: "include",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok)
    throw new ApiError("Не удалось проверить сессию", response.status);
  let session: { csrfToken?: unknown; user?: { id?: unknown } | null };
  try { session = await response.json(); }
  catch { throw new ApiError("Некорректный ответ сервера", 502); }
  if (!session || typeof session !== "object")
    throw new ApiError("Некорректный ответ сервера", 502);
  if (session.user === null && session.csrfToken === null)
    return { csrfToken: null, subject: "anonymous" };
  if (typeof session.user?.id !== "string" || !session.user.id ||
      typeof session.csrfToken !== "string" || !session.csrfToken)
    throw new ApiError("Некорректный ответ сервера", 502);
  return { csrfToken: session.csrfToken, subject: session.user.id };
}

function idempotencyKey(): string {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("")
  );
}

async function request<T>(path: string, init?: RequestInit, currentSession?: SessionContext): Promise<T> {
  const mutation =
    init?.method && !["GET", "HEAD", "OPTIONS"].includes(init.method);
  const session = mutation ? currentSession ?? await sessionContext() : undefined;
  const token = session?.csrfToken;
  const response = await apiFetch(`${apiBaseUrl}${path}`, {
    ...init,
    credentials: "include",
    redirect: "error",
    signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000),
    headers: {
      ...(mutation ? { "Content-Type": "application/json" } : {}),
      ...(token ? { "X-CSRF-Token": token } : {}),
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

const pendingContent = new Map<string, Promise<unknown[]>>();

export async function getContent<T>(type: string): Promise<T[]> {
  const pending = pendingContent.get(type);
  if (pending) return pending as Promise<T[]>;
  const load = readContent<T>(type);
  pendingContent.set(type, load);
  try {
    return await load;
  } finally {
    pendingContent.delete(type);
  }
}

async function readContent<T>(type: string): Promise<T[]> {
  const result = await request<{ data: T[]; mediaFallbacks?: Record<string, string> }>(
    `/api/content/${encodeURIComponent(type)}`,
  );
  if (!Array.isArray(result.data))
    throw new ApiError("Некорректный ответ сервера", 502);
  if (result.mediaFallbacks) registerMediaFallbacks(result.mediaFallbacks);
  return result.data;
}

// An empty published collection stays empty; failed requests never resurrect bootstrap content.
export async function loadContent<T>(type: string): Promise<T[]> {
  try {
    return await getContent<T>(type);
  } catch {
    if (typeof window !== "undefined")
      window.dispatchEvent(new Event("familydent:content-unavailable"));
    return [];
  }
}

// Keep only hashed identities in memory; no patient payloads or tokens in storage.
// A lost response must not turn a retry into a second application/outbox event.
const uncertainSubmissions = new Map<string, {
  key: string;
  subject: string;
  startedAt: number;
}>();
const activeSubmissions = new Map<string, Promise<void>>();
const preWriteErrors = new Set([
  "VALIDATION_ERROR", "JSON_REQUIRED", "INVALID_JSON", "PAYLOAD_TOO_LARGE",
  "ORIGIN_FORBIDDEN", "CSRF_INVALID", "RATE_LIMITED",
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
  const session = await sessionContext();
  const subject = await hashIdentity(session.subject);
  let pending = uncertainSubmissions.get(identity);
  if (pending && pending.subject !== subject)
    throw new ApiError("Аккаунт изменился. Проверьте статус предыдущей заявки; для новой отправки обновите страницу", 409);
  // The backend may create a new application once the previous key expires.
  if (pending && Date.now() - pending.startedAt >= 86_400_000)
    throw new ApiError("Срок безопасного повтора истёк. Уточните статус заявки по телефону.", 409);
  const firstAttempt = !pending;
  if (!pending) {
    if (uncertainSubmissions.size >= 50)
      throw new ApiError("Проверьте статус предыдущих заявок перед новой отправкой", 409);
    pending = { key: idempotencyKey(), subject, startedAt: Date.now() };
    uncertainSubmissions.set(identity, pending);
  }
  try {
    const result = await request<{ id?: unknown }>(path, {
      method: "POST",
      headers: { "Idempotency-Key": pending.key },
      body,
    }, session);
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

export async function createBooking(payload: {
  name: string;
  phone: string;
  doctor?: string;
  service?: string;
  preferredDate?: string;
}): Promise<void> {
  await submitApplication("/api/bookings", payload);
}

export async function createTourismConsultation(payload: {
  name: string;
  email: string;
  phone: string;
  country: string;
  service: string;
  telegram?: string;
  message?: string;
}): Promise<void> {
  await submitApplication("/api/tourism-consultations", payload);
}

export async function authenticate(payload: {
  mode: "login" | "register";
  email: string;
  password: string;
  name?: string;
}): Promise<void> {
  const { mode, ...credentials } = payload;
  const result = await request<{ user?: { id?: unknown } }>(`/api/auth/${mode}`, {
    method: "POST",
    credentials: "include",
    body: JSON.stringify(credentials),
  });
  if (typeof result.user?.id !== "string" || !result.user.id)
    throw new ApiError("Некорректный ответ сервера", 502);
  const restored = await sessionContext();
  if (restored.subject !== result.user.id)
    throw new ApiError("Браузер не сохранил сессию. Разрешите cookies сайта и повторите вход.", 401);
}

export async function logout(): Promise<void> {
  await request("/api/auth/logout", { method: "POST", body: "{}" });
}
