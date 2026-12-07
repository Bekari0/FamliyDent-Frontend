import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { defaultSocialImage, indexingEnabled, metadataForPath, pageSchema, seoOrigin, SITE_NAME, type PageMetadata } from "../../lib/seo";

import type { Doctor } from "@familydent/contracts/content-types";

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

function updateHead(page: PageMetadata, doctors?: readonly Doctor[]) {
  const graph = pageSchema(page, seoOrigin, doctors);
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
    updateHead(metadataForPath(pathname));
  }, [pathname]);
  return null;
}

export function PageHead({ page, doctors }: { page: PageMetadata; doctors?: readonly Doctor[] }) {
  useEffect(() => {
    updateHead(page, doctors);
  }, [page, doctors]);
  return null;
}
