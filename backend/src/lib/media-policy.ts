import { MEDIA_LOCAL_FALLBACKS } from "./media-manifest.js";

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
  if (!base) return MEDIA_LOCAL_FALLBACKS[source] ?? source;
  const normalizedBase = mediaBaseUrl(base);
  const key = manifest[source];
  if (key) return objectUrl(normalizedBase, key);
  try {
    const url = new URL(source);
    if (url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash &&
        [normalizedBase, ...legacyOrigins].includes(url.origin) && safeObjectKey(url.pathname.slice(1)))
      return objectUrl(normalizedBase, url.pathname.slice(1));
  } catch { /* A local or unrelated source is intentionally preserved. */ }
  return source;
}

export function localMediaFallback(
  source: string,
  base: string,
  manifest: MediaManifest,
  legacyOrigins: readonly string[],
): string | undefined {
  if (isLocalMediaPath(source)) return MEDIA_LOCAL_FALLBACKS[source] ?? source;
  for (const [local, key] of Object.entries(manifest)) {
    if (!isLocalMediaPath(local)) continue;
    for (const origin of [base, ...legacyOrigins].filter(Boolean)) {
      if (source === objectUrl(origin, key)) return MEDIA_LOCAL_FALLBACKS[local] ?? local;
    }
  }
  return undefined;
}
