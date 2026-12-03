import { normalizeApiBaseUrl } from "./src/lib/api-url";
import { frontendSecurityPlugin } from "./scripts/frontend-security";
import { mediaFallbackPlugin } from "./scripts/media-fallback";
import { netlifyApiProxy } from "./scripts/netlify-api-proxy";
import { frontendSeoPlugin, publishedPages, seoRedirects, seoSettings } from "./scripts/frontend-seo";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(async ({ mode }) => {
  const env = loadEnv(mode, path.resolve(process.cwd(), "backend"), "PORT");
  const webEnv = loadEnv(mode, process.cwd(), "WEB_PORT");
  const apiEnv = loadEnv(mode, process.cwd(), "VITE_API_URL");
  const apiBase = normalizeApiBaseUrl(process.env.VITE_API_URL ?? apiEnv.VITE_API_URL ?? "");
  if (process.env.NETLIFY === "true" && !apiBase)
    throw new Error("Set VITE_API_URL to the deployed HTTPS API origin for Netlify builds");
  const netlify = process.env.NETLIFY === "true";
  // Netlify uses the configured origin only as a server-side rewrite destination.
  // The browser always calls /api, so host-only session cookies remain first-party.
  const browserApiBase = netlify ? "" : apiBase;
  const apiPort = process.env.PORT || env.PORT || "8787";
  // Only public MEDIA settings are read from the backend environment, never credentials.
  const mediaEnv = loadEnv(mode, path.resolve(process.cwd(), "backend"), "MEDIA_");
  const publicMediaEnv = loadEnv(mode, process.cwd(), "VITE_MEDIA_");
  const mediaBase = process.env.VITE_MEDIA_BASE_URL || publicMediaEnv.VITE_MEDIA_BASE_URL || process.env.MEDIA_BASE_URL || mediaEnv.MEDIA_BASE_URL || "";
  const legacyMedia = process.env.VITE_MEDIA_LEGACY_ORIGINS || publicMediaEnv.VITE_MEDIA_LEGACY_ORIGINS || process.env.MEDIA_LEGACY_ORIGINS || mediaEnv.MEDIA_LEGACY_ORIGINS || "";
  const seoEnv = loadEnv(mode, process.cwd(), "VITE_");
  const seo = seoSettings(process.env.VITE_SITE_URL ?? seoEnv.VITE_SITE_URL ?? "",
    (process.env.VITE_SEO_INDEX ?? seoEnv.VITE_SEO_INDEX) === "true", netlify, process.env.CONTEXT);
  const published = await publishedPages(process.env.SEO_PUBLISHED_PAGES_FILE);
  const socialImage = mediaBase.startsWith("https://")
    ? new URL("clinics/clinic-exterior-poster.webp", mediaBase.replace(/\/+$/, "") + "/").href
    : "";
  return {
    plugins: [
      ...(netlify ? [netlifyApiProxy(apiBase, seoRedirects(seo))] : []),
      frontendSecurityPlugin({ apiBase: browserApiBase, mediaBase, legacyMedia, noindex: !seo.index }),
      frontendSeoPlugin(seo, published, socialImage, mediaBase),
      react(), tailwindcss(),
      mediaFallbackPlugin(process.env.MEDIA_FALLBACK_DIR || loadEnv(mode, process.cwd(), "MEDIA_FALLBACK_DIR").MEDIA_FALLBACK_DIR || ""),
    ],
    define: {
      "import.meta.env.VITE_API_URL": JSON.stringify(browserApiBase),
      "import.meta.env.VITE_MEDIA_BASE_URL": JSON.stringify(mediaBase),
      "import.meta.env.VITE_MEDIA_LEGACY_ORIGINS": JSON.stringify(legacyMedia),
      "import.meta.env.VITE_SITE_URL": JSON.stringify(seo.origin),
      "import.meta.env.VITE_SEO_INDEX": JSON.stringify(String(seo.index)),
      "import.meta.env.VITE_SEO_IMAGE": JSON.stringify(socialImage),
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    server: {
      port: Number(process.env.WEB_PORT || webEnv.WEB_PORT || 3000),
      proxy: {
        "/api": `http://127.0.0.1:${apiPort}`,
      },
    },
  };
});
