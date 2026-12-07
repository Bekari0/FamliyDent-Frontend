import { MEDIA_FALLBACK_PATHS } from "./media-fallback-manifest.ts";

export const NEUTRAL_MEDIA_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9'%3E%3Cpath fill='%23e8e8e8' d='M0 0h16v9H0z'/%3E%3C/svg%3E";

export type MediaManifest = Readonly<Record<string, string>>;

export function mediaBaseUrl(value: string): string {
  if (!value) return "";
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
    throw new Error("Media base must be an HTTPS URL without credentials, query or fragment");
  if (url.pathname !== "/") throw new Error("Media base must be an origin, without a path");
  return url.origin;
}

export function safeObjectKey(key: string): boolean {
  if (!key || key.startsWith("/") || /[?#\\\x00-\x1f]/.test(key)) return false;
  try {
    return key.split("/").every((part) => {
      const decoded = decodeURIComponent(part);
      return decoded !== "" && decoded !== "." && decoded !== ".." && !/[\\/\x00-\x1f]/.test(decoded);
    });
  } catch { return false; }
}

export function isLocalMediaPath(value: string): boolean {
  return /^\/(images|videos|icons)\//.test(value) && safeObjectKey(value.slice(1));
}

export function objectUrl(base: string, key: string): string {
  if (!safeObjectKey(key)) throw new Error("Invalid media object key");
  return `${mediaBaseUrl(base)}/${key.split("/").map((part) => encodeURIComponent(decodeURIComponent(part))).join("/")}`;
}

export function resolveMediaSource(
  source: string,
  base: string,
  manifest: MediaManifest,
  legacyOrigins: readonly string[],
): string {
  if (source === "/images/clinic_about.jpg") return NEUTRAL_MEDIA_IMAGE;
  if (!base) return localMediaFallback(source, base, manifest, legacyOrigins) ?? source;
  const normalizedBase = mediaBaseUrl(base);
  const key = Object.hasOwn(manifest, source) ? manifest[source] : undefined;
  if (key) return objectUrl(normalizedBase, key);
  try {
    const url = new URL(source);
    if (url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash &&
        [normalizedBase, ...legacyOrigins].includes(url.origin) && safeObjectKey(url.pathname.slice(1)))
      return objectUrl(normalizedBase, url.pathname.slice(1));
  } catch { /* A local or unrelated source is intentionally preserved. */ }
  return source;
}

export function mediaObjectKey(
  source: string,
  base: string,
  manifest: MediaManifest,
  legacyOrigins: readonly string[],
): string | undefined {
  if (Object.hasOwn(manifest, source)) return manifest[source];
  try {
    const url = new URL(source);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        ![base, ...legacyOrigins].filter(Boolean).map(mediaBaseUrl).includes(url.origin)) return undefined;
    const key = decodeURIComponent(url.pathname.slice(1));
    return safeObjectKey(key) && Object.hasOwn(MEDIA_FALLBACK_PATHS, key) ? key : undefined;
  } catch { return undefined; }
}

export function localMediaFallback(
  source: string,
  base: string,
  manifest: MediaManifest,
  legacyOrigins: readonly string[],
): string | undefined {
  const key = mediaObjectKey(source, base, manifest, legacyOrigins);
  return key ? MEDIA_FALLBACK_PATHS[key] : undefined;
}
