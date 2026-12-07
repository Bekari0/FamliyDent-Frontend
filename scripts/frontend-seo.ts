import type {} from "vite/types/metadata.d.ts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer, type InlineConfig, type Plugin } from "vite";
import { normalizeApiBaseUrl } from "../src/lib/api-url";
import { aliases, dynamicSections, metadataForPath, missingPage, pages, pageSchema, SITE_NAME, type PageMetadata } from "../src/lib/seo";
import { resolveMediaSource } from "@familydent/contracts/media-policy";
import { contentForPage, fetchPublishedContent } from "./public-seo-content";
import type { PublicPageName } from "../src/App";
import type { Doctor } from "@familydent/contracts/content-types";
import { MEDIA_MANIFEST } from "@familydent/contracts/media-manifest";

export function seoSettings(site: string, optIn: boolean, netlify: boolean, context?: string) {
  const origin = normalizeApiBaseUrl(site);
  if (origin && !origin.startsWith("https://"))
    throw new Error("VITE_SITE_URL must be an HTTPS origin");
  const temporary = !origin || new URL(origin).hostname.endsWith(".netlify.app");
  if (optIn && temporary) throw new Error("Indexing requires the clinic's official domain");
  return { origin, index: optIn && (!netlify || context === "production") };
}

const escape = (text: string) => text.replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

export function seoHtml(html: string, page: PageMetadata, settings: ReturnType<typeof seoSettings>, image?: string, performanceTags: string[] = [], doctors?: readonly Doctor[]) {
  image = page.image ?? image;
  const graph = pageSchema(page, settings.origin, doctors);
  const canonical = settings.origin && page.canonicalPath && new URL(page.canonicalPath, settings.origin).href;
  const meta = (attr: string, key: string, value: string) => `<meta ${attr}="${key}" content="${escape(value)}">`;
  const social: Record<string, string> = {
    "og:title": page.title, "og:description": page.description, "og:type": page.type ?? "website",
    "og:site_name": SITE_NAME, "og:locale": "ru_TJ",
    ...(canonical ? { "og:url": canonical } : {}),
    ...(image ? { "og:image": image } : {}),
  };
  const tags = [
    meta("name", "description", page.description),
    meta("name", "robots", settings.index && !page.noindex ? "index,follow" : "noindex,follow"),
    ...(canonical ? [`<link rel="canonical" href="${escape(canonical)}">`] : []),
    ...Object.entries(social).map(([key, value]) => meta("property", key, value)),
    meta("name", "twitter:card", image ? "summary_large_image" : "summary"),
    meta("name", "twitter:title", page.title), meta("name", "twitter:description", page.description),
    ...(image ? [meta("name", "twitter:image", image)] : []),
    ...(graph.length ? [
      `<script id="page-schema" type="application/ld+json">${json({ "@context": "https://schema.org", "@graph": graph })}</script>`,
    ] : []),
    ...performanceTags,
  ];
  return html.replace(/<title>[^<]*<\/title>/, () => `<title>${escape(page.title)}</title>`)
    .replace("</head>", () => `  ${tags.join("\n    ")}\n  </head>`);
}

const pageChunks: Record<string, PublicPageName> = {
  "/": "HomePage", "/doctors": "DoctorsPage", "/about": "AboutPage", "/results": "ResultsPage",
  "/tourism": "TourismPage", "/services": "ServicesPage", "/pricing": "ServicesPage",
  "/reviews": "ReviewsPage", "/blog": "BlogPage", "/contacts": "ContactsPage", "/privacy": "PrivacyPage",
};

export function seoRedirects(settings: ReturnType<typeof seoSettings>) {
  return [
    ...(settings.index ? [`https://familydent.netlify.app/*  ${settings.origin}/:splat  301!`] : []),
    ...Object.entries(aliases).map(([from, to]) => `${from}  ${to}  301`),
  ];
}

const detailChunks: Record<(typeof dynamicSections)[number], PublicPageName> = {
  "/services": "ServiceDetailPage", "/doctors": "DoctorDetailPage", "/blog": "BlogPostPage",
};

export function frontendSeoPlugin(
  settings: ReturnType<typeof seoSettings>,
  { apiOrigin, image, mediaBase, renderer }: {
    apiOrigin: string;
    image: string;
    mediaBase: string;
    renderer: InlineConfig;
  },
): Plugin {
  return {
    name: "familydent-public-html",
    async writeBundle(output, bundle) {
      const dir = output.dir!;
      const index = await readFile(path.join(dir, "index.html"), "utf8");
      const assets = Object.values(bundle);
      const pageStyles = (chunkName?: string) => {
        const styles = new Set<string>();
        const visited = new Set<string>();
        function collect(file: string) {
          if (visited.has(file)) return;
          visited.add(file);
          const chunk = bundle[file];
          if (chunk?.type !== "chunk") return;
          chunk.imports.forEach(collect);
          chunk.viteMetadata?.importedCss.forEach(css => styles.add(css));
        }
        const entry = assets.find(asset => asset.type === "chunk" && asset.name === chunkName);
        if (entry) collect(entry.fileName);
        return [...styles].filter(css => !index.includes('href="/' + css + '"'));
      };
      const headingFont = assets.find(asset => /^assets\/roboto-serif-cyrillic-400-700-.*\.woff2$/.test(asset.fileName));
      const heroSources: Record<string, string> = {
        "/services": "/images/services/DSC08274.webp",
        "/pricing": "/images/services/DSC08274.webp",
        "/tourism": "/images/tourism/hero-dushanbe.jpg",
      };
      async function write(page: PageMetadata, route: string, chunkName?: string,
        { body, doctors }: { body?: string; doctors?: Doctor[] } = {}) {
        const file = path.join(dir, route);
        const entry = assets.find(asset => asset.type === "chunk" && asset.name === chunkName);
        const preloads = entry ? [`<link rel="modulepreload" href="/${escape(entry.fileName)}">`] : [];
        if (body)
          for (const css of pageStyles(chunkName))
            preloads.push('<link rel="stylesheet" href="/' + escape(css) + '">');
        if (headingFont)
          preloads.push(`<link rel="preload" href="/${escape(headingFont.fileName)}" as="font" type="font/woff2" crossorigin>`);
        const hero = heroSources[page.canonicalPath ?? ""];
        if (hero) {
          const href = resolveMediaSource(hero, mediaBase, MEDIA_MANIFEST, []);
          if (href && !href.startsWith("data:"))
            preloads.push(`<link rel="preload" href="${escape(href)}" as="image" fetchpriority="high">`);
        }
        const template = body ? index.replace('<div id="root"></div>', () => body) : index;
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, seoHtml(template, page, settings, image, preloads, doctors));
      }
      const entries: [string, PageMetadata][] = Object.keys(pages).map(route => [route, metadataForPath(route)]);
      if (apiOrigin) {
        const published = await fetchPublishedContent(apiOrigin);
        const server = await createServer({
          ...renderer,
          configFile: false,
          optimizeDeps: { noDiscovery: true, include: [] },
          ssr: {
            noExternal: ["react-router-dom", "react-router"],
            resolve: { conditions: ["module-sync", "node", "production"] },
          },
          server: { middlewareMode: true, ws: false, watch: null },
        });
        try {
          const { renderPublicPage, doctorMetadata, serviceMetadata, articleMetadata } =
            await server.ssrLoadModule("/scripts/prerender-app.tsx") as typeof import("./prerender-app");
          for (const page of [
            ...published.collections.doctors!.map(doctorMetadata),
            ...published.collections.services!.map(serviceMetadata),
            ...published.collections.blogPosts!.map(articleMetadata),
          ]) entries.push([page.canonicalPath!, page]);
          for (const [route, page] of [...entries, ["/404", missingPage] as const]) {
            const content = contentForPage(published, route);
            const chunk = pageChunks[route] ?? (page.detail ? detailChunks[page.detail.section] : "NotFoundPage");
            const html = await renderPublicPage(route, chunk, content);
            const body = '<div id="root" data-page="' + chunk + '">' + html + '</div>\n' +
              '<script id="published-content" type="application/json">' + json(content) + '</script>';
            const file = route === "/404" ? "404.html" : route === "/" ? "index.html" : `.${route}/index.html`;
            await write(page, file, chunk, { body, doctors: route === "/doctors" ? content.collections.doctors : undefined });
          }
        } finally {
          await server.close();
        }
      } else {
        for (const [route, page] of entries)
          await write(page, route === "/" ? "index.html" : `.${route}/index.html`, pageChunks[route]);
        for (const section of dynamicSections)
          await write(pages[section], `.${section}-detail.html`, detailChunks[section]);
        await write(missingPage, "404.html", "NotFoundPage");
      }
      const robots = ["User-agent: *", "Allow: /", "Disallow: /api/", "Allow: /api/content/"];
      if (settings.index) {
        robots.push(`Sitemap: ${settings.origin}/sitemap.xml`);
        const urls = entries.filter(([route, page]) => !page.noindex && page.canonicalPath === route)
          .map(([route]) => `  <url><loc>${escape(new URL(route, settings.origin).href)}</loc></url>`);
        await writeFile(path.join(dir, "sitemap.xml"), [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, "</urlset>",
        ].join("\n"));
      }
      await writeFile(path.join(dir, "robots.txt"), robots.join("\n") + "\n");
    },
  };
}
