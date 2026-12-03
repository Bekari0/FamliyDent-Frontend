import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";
import { normalizeApiBaseUrl } from "../src/lib/api-url";
import { aliases, clinicSchema, dynamicSections, metadataForPath, missingPage, pages, SITE_NAME, type PageMetadata } from "../src/lib/seo";
import { resolveMediaSource } from "../backend/src/lib/media-policy";
import { MEDIA_MANIFEST } from "../backend/src/lib/media-manifest";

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

export type PublishedPages = Record<string, PageMetadata>;
export async function publishedPages(file?: string): Promise<PublishedPages> {
  if (!file) return {};
  const input: unknown = JSON.parse(await readFile(file, "utf8"));
  if (!Array.isArray(input) || input.length > 1000)
    throw new Error("SEO_PUBLISHED_PAGES_FILE must be an array of up to 1000 public routes");
  const result: PublishedPages = {};
  for (const entry of input) {
    if (!entry || typeof entry !== "object" || typeof entry.path !== "string" ||
        !/^\/(?:services|blog)\/[a-z\d]+(?:-[a-z\d]+)*$/.test(entry.path) ||
        typeof entry.title !== "string" || !entry.title.trim() || entry.title.length > 180 ||
        typeof entry.description !== "string" || !entry.description.trim() || entry.description.length > 600 ||
        Object.hasOwn(result, entry.path))
      throw new Error("Invalid or duplicate published SEO route");
    result[entry.path] = {
      title: entry.title.trim(), description: entry.description.trim(),
      canonicalPath: entry.path, type: entry.path.startsWith("/blog/") ? "article" : "website",
    };
  }
  return result;
}

export function seoHtml(html: string, page: PageMetadata, settings: ReturnType<typeof seoSettings>, image?: string, performanceTags: string[] = []) {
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
    ...(settings.origin && ["/", "/about", "/contacts"].includes(page.canonicalPath ?? "") ? [
      `<script id="page-schema" type="application/ld+json">${json({ "@context": "https://schema.org", "@graph": clinicSchema(settings.origin) })}</script>`,
    ] : []),
    ...performanceTags,
  ];
  return html.replace(/<title>[^<]*<\/title>/, () => `<title>${escape(page.title)}</title>`)
    .replace("</head>", () => `  ${tags.join("\n    ")}\n  </head>`);
}

const pageChunks: Record<string, string> = {
  "/": "HomePage", "/doctors": "DoctorsPage", "/about": "AboutPage", "/results": "ResultsPage",
  "/tourism": "TourismPage", "/services": "ServicesPage", "/pricing": "ServicesPage",
  "/reviews": "ReviewsPage", "/blog": "BlogPage", "/contacts": "ContactsPage",
};

export function seoRedirects(settings: ReturnType<typeof seoSettings>) {
  return [
    ...(settings.index ? [`https://familydent.netlify.app/*  ${settings.origin}/:splat  301!`] : []),
    ...Object.entries(aliases).map(([from, to]) => `${from}  ${to}  301`),
    ...dynamicSections.map(section => `${section}/:slug  ${section}-detail.html  200`),
  ];
}

export function frontendSeoPlugin(settings: ReturnType<typeof seoSettings>, published: PublishedPages, image: string, mediaBase: string): Plugin {
  return {
    name: "familydent-page-metadata",
    async writeBundle(output, bundle) {
      const dir = output.dir!;
      const index = await readFile(path.join(dir, "index.html"), "utf8");
      const assets = Object.values(bundle);
      const headingFont = assets.find(asset => /^assets\/roboto-serif-cyrillic-400-700-.*\.woff2$/.test(asset.fileName));
      const heroSources: Record<string, string> = {
        "/services": "/images/services/DSC08274.webp",
        "/pricing": "/images/services/DSC08274.webp",
        "/tourism": "/images/tourism/hero-dushanbe.jpg",
      };
      async function write(page: PageMetadata, route: string, chunkName?: string) {
        const file = path.join(dir, route);
        const entry = assets.find(asset => asset.type === "chunk" && asset.name === chunkName);
        const preloads = entry ? [`<link rel="modulepreload" href="/${escape(entry.fileName)}">`] : [];
        if (headingFont)
          preloads.push(`<link rel="preload" href="/${escape(headingFont.fileName)}" as="font" type="font/woff2" crossorigin>`);
        const hero = heroSources[page.canonicalPath ?? ""];
        if (hero) {
          const href = resolveMediaSource(hero, mediaBase, MEDIA_MANIFEST, []);
          if (href && !href.startsWith("data:"))
            preloads.push(`<link rel="preload" href="${escape(href)}" as="image" fetchpriority="high">`);
        }
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, seoHtml(index, page, settings, image, preloads));
      }
      const entries = [
        ...Object.keys(pages).map(route => [route, metadataForPath(route)] as const),
        ...Object.entries(published),
      ];
      await Promise.all([
        ...entries.map(([route, page]) => {
          const chunk = pageChunks[route] ?? (route.startsWith("/services/") ? "ServiceDetailPage" : "BlogPostPage");
          return write(page, route === "/" ? "index.html" : `.${route}/index.html`, chunk);
        }),
        ...dynamicSections.map(section => write(pages[section], `.${section}-detail.html`,
          section === "/services" ? "ServiceDetailPage" : "BlogPostPage")),
        write(missingPage, "404.html", "NotFoundPage"),
      ]);
      const robots = ["User-agent: *", "Allow: /", "Disallow: /api/", "Allow: /api/content/"];
      if (settings.index) {
        robots.push(`Sitemap: ${settings.origin}/sitemap.xml`);
        const urls = entries.filter(([route, page]) => page.canonicalPath === route)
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
