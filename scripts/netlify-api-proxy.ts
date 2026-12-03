import type { Plugin } from "vite";
import { normalizeApiBaseUrl } from "../src/lib/api-url";

/** _redirects is evaluated before netlify.toml's SPA rewrite. Never redirect API to HTML. */
export function netlifyApiRedirects(upstream: string): string {
  const origin = normalizeApiBaseUrl(upstream);
  if (!origin.startsWith("https://"))
    throw new Error("Netlify API proxy requires an HTTPS upstream origin");
  return `/api/*  ${origin}/api/:splat  200!\n/api  ${origin}/api  200!\n`;
}

export function netlifyApiProxy(upstream: string, redirects: string[] = []): Plugin {
  const source = netlifyApiRedirects(upstream) + (redirects.length ? redirects.join("\n") + "\n" : "");
  return {
    name: "netlify-same-origin-api",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "_redirects", source });
    },
  };
}
