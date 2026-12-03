import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { breadcrumbs, clinicSchema, defaultSocialImage, indexingEnabled, metadataForPath, seoOrigin, SITE_NAME, type PageMetadata } from "../../lib/seo";

type Schema = Record<string, unknown>[];
const labels: Record<string, string> = {
  "/": "Главная", "/doctors": "Врачи", "/about": "О клинике", "/results": "Результаты",
  "/tourism": "Стоматологический туризм", "/services": "Услуги", "/reviews": "Отзывы",
  "/blog": "Блог", "/contacts": "Контакты",
};

function setHeadElement<K extends keyof HTMLElementTagNameMap>(
  tag: K, identity: Record<string, string>, attributes?: Record<string, string>,
) {
  const selector = tag + Object.entries(identity).map(([name, value]) => `[${name}="${value}"]`).join("");
  const existing = document.head.querySelector<HTMLElementTagNameMap[K]>(selector);
  if (!attributes) {
    existing?.remove();
    return;
  }
  const element = existing ?? document.createElement(tag);
  for (const [name, value] of Object.entries({ ...identity, ...attributes })) element.setAttribute(name, value);
  if (!existing) document.head.append(element);
  return element;
}

function updateHead(page: PageMetadata, graph: Schema = []) {
  document.title = page.title;
  const canonical = seoOrigin && page.canonicalPath && new URL(page.canonicalPath, seoOrigin).href;
  const index = indexingEnabled && location.origin === seoOrigin && !page.noindex;
  setHeadElement("meta", { name: "description" }, { content: page.description });
  setHeadElement("meta", { name: "robots" }, { content: index ? "index,follow" : "noindex,follow" });
  setHeadElement("link", { rel: "canonical" }, canonical ? { href: canonical } : undefined);
  const image = page.image?.startsWith("https://") ? page.image : defaultSocialImage;
  const social = {
    "og:title": page.title, "og:description": page.description, "og:site_name": SITE_NAME,
    "og:type": page.type ?? "website", "og:locale": "ru_TJ", "og:url": canonical,
    "og:image": image,
  };
  for (const [property, content] of Object.entries(social))
    setHeadElement("meta", { property }, content ? { content } : undefined);
  const twitter = { "twitter:card": image ? "summary_large_image" : "summary",
    "twitter:title": page.title, "twitter:description": page.description, "twitter:image": image };
  for (const [name, content] of Object.entries(twitter))
    setHeadElement("meta", { name }, content ? { content } : undefined);
  const script = setHeadElement("script", { id: "page-schema" },
    graph.length ? { type: "application/ld+json" } : undefined);
  if (script) script.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
}

export function RouteHead() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const page = metadataForPath(pathname);
    const path = page.canonicalPath;
    const graph = seoOrigin && path ? [
      ...(["/", "/about", "/contacts"].includes(path) ? clinicSchema(seoOrigin) : []),
      ...(path === "/" ? [] : [breadcrumbs(seoOrigin, [["Главная", "/"], [labels[path], path]])]),
    ] : [];
    updateHead(page, graph);
  }, [pathname]);
  return null;
}

export function PageHead({ page, section, label, schema = [] }: {
  page: PageMetadata;
  section?: "/blog" | "/services";
  label?: string;
  schema?: Schema;
}) {
  useEffect(() => {
    const path = page.canonicalPath;
    const graph = seoOrigin && path && label ? [
      breadcrumbs(seoOrigin, section
        ? [["Главная", "/"], [labels[section], section], [label, path]]
        : [["Главная", "/"], [label, path]]),
      ...schema,
    ] : [];
    updateHead(page, graph);
  }, [page, section, label, schema]);
  return null;
}
