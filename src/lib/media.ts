import { MEDIA_MANIFEST } from "../../backend/src/lib/media-manifest";
import {
  localMediaFallback,
  resolveMediaSource,
  mediaObjectKey,
} from "../../backend/src/lib/media-policy";

import { FALLBACK_PUBLIC_PATHS, MEDIA_VIDEO_POSTERS } from "../../backend/src/lib/media-fallback-manifest";

const env = (import.meta as ImportMeta & { env?: Record<string, string> }).env;
const base = (env?.VITE_MEDIA_BASE_URL || "").trim().replace(/\/+$/, "");
const legacyOrigins = (env?.VITE_MEDIA_LEGACY_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const registered = new Map<string, string>();

// API metadata may select only audited public fallback assets.
export function isSafeLocalMediaPath(value: string): boolean {
  return FALLBACK_PUBLIC_PATHS.has(value);
}

export function videoPosterFallback(source: string): string | undefined {
  const key = mediaObjectKey(source, base, MEDIA_MANIFEST, legacyOrigins);
  return key ? MEDIA_VIDEO_POSTERS[key] : undefined;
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
  const fallback = localMediaFallback(source, base, MEDIA_MANIFEST, legacyOrigins)
    ?? registered.get(source)
    ?? registered.get(mediaUrl(source));
  return fallback && isSafeLocalMediaPath(fallback) ? fallback : undefined;
}
