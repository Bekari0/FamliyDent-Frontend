import type { Plugin } from "vite";
import { normalizeApiBaseUrl } from "../src/lib/api-url";
import { mediaBaseUrl } from "@familydent/contracts/media-policy";

export interface FrontendSecurityOptions {
  apiBase: string;
  mediaBase: string;
  legacyMedia: string;
  noindex?: boolean;
}

// Validate before URL parsing: URL parsers can silently discard control characters.
function origin(value: string, api = false): string {
  if (/[\x00-\x20\x7f*;\\]/.test(value.trim()) || /[\r\n\x00-\x1f\x7f]/.test(value))
    throw new Error("Invalid public security-header origin");
  try {
    const normalized = api ? normalizeApiBaseUrl(value) : mediaBaseUrl(value.trim());
    if (/[\x00-\x20\x7f*;\\'",<>]/.test(normalized))
      throw new Error("Invalid public security-header origin");
    return normalized;
  } catch {
    // Never echo configuration values, which may contain accidental credentials.
    throw new Error("Invalid public security-header origin");
  }
}

export function buildFrontendSecurityHeaders(options: FrontendSecurityOptions): Record<string, string> {
  const api = origin(options.apiBase, true);
  const media = origin(options.mediaBase);
  const legacy = options.legacyMedia.split(",").map(value => origin(value)).filter(Boolean);
  const sources = (...values: string[]) => [...new Set(values.filter(Boolean))].join(" ");
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    `img-src ${sources("'self'", "data:", media, ...legacy, "https://images.pexels.com", "https://cdn.jsdelivr.net", "https://static.2gis.com")}`,
    `connect-src ${sources("'self'", api)}`,
    `media-src ${sources("'self'", media, ...legacy)}`,
    "frame-src https://yandex.ru https://www.instagram.com https://instagram.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action ${sources("'self'", api)}`,
  ].join("; ");
  return {
    "Content-Security-Policy": policy,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    ...(options.noindex ? { "X-Robots-Tag": "noindex, follow" } : {}),
  };
}

export function frontendSecurityPlugin(options: FrontendSecurityOptions): Plugin {
  const headers = buildFrontendSecurityHeaders(options);
  return {
    name: "frontend-production-security",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: `/*\n${Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`).join("\n")}\n` +
          (options.noindex !== undefined ? "/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n" : ""),
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((_request, response, next) => {
        for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
        next();
      });
    },
  };
}
