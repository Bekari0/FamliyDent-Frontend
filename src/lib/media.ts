import { MEDIA_MANIFEST } from "../../backend/src/lib/media-manifest";
import {
  localMediaFallback,
  resolveMediaSource,
} from "../../backend/src/lib/media-policy";

const env = (import.meta as ImportMeta & { env?: Record<string, string> }).env;
const base = (env?.VITE_MEDIA_BASE_URL || "").trim().replace(/\/+$/, "");
const legacyOrigins = (env?.VITE_MEDIA_LEGACY_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const registered = new Map<string, string>();

// API fallback metadata is untrusted: only original public photo/video paths qualify.
export function isSafeLocalMediaPath(value: string): boolean {
  if (!/^\/(images|videos)\//.test(value) || /[\\?#\s\u0000-\u001f]/.test(value))
    return false;
  try {
    return decodeURIComponent(value) === value
      && !value.slice(1).split("/").some((part) => !part || part === "." || part === "..")
      && /\.(?:webp|avif|png|jpe?g|gif|mp4|webm|mov)$/i.test(value);
  } catch {
    return false;
  }
}

export function registerMediaFallbacks(record: Readonly<Record<string, string>>): void {
  for (const [cloud, local] of Object.entries(record)) {
    try {
      const url = new URL(cloud);
      if (url.protocol === "https:" && !url.username && !url.password && isSafeLocalMediaPath(local))
        registered.set(cloud, local);
    } catch { /* Ignore malformed API metadata. */ }
  }
}

export function mediaUrl(source: string): string {
  return resolveMediaSource(source, base, MEDIA_MANIFEST, legacyOrigins);
}

export function localFallback(source: string): string | undefined {
  const fallback = registered.get(source)
    ?? registered.get(mediaUrl(source))
    ?? localMediaFallback(source, base, MEDIA_MANIFEST, legacyOrigins);
  return fallback && isSafeLocalMediaPath(fallback) ? fallback : undefined;
}
