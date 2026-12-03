import { AnimatePresence, MotionConfig } from "motion/react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import App, { publicPageModules, type PublicPageName } from "../src/App";
import { registerMediaFallbacks } from "../src/lib/media";
import { PublishedContentContext, type PublishedContent } from "../src/lib/published-content";
export { articleMetadata, doctorMetadata, serviceMetadata } from "../src/lib/seo";

export async function renderPublicPage(route: string, page: PublicPageName, content: PublishedContent): Promise<string> {
  const { default: Component } = await publicPageModules[page]();
  registerMediaFallbacks(content.mediaFallbacks);
  const html = renderToStaticMarkup(
    <StaticRouter location={route}>
      <PublishedContentContext.Provider value={content.collections}>
        <MotionConfig isStatic>
          <AnimatePresence initial={false}>
            <App initialPage={{ [page]: Component }} />
          </AnimatePresence>
        </MotionConfig>
      </PublishedContentContext.Provider>
    </StaticRouter>,
  );
  if (!html.includes("<h1") || /<script[\s>]|<template[\s>]/i.test(html))
    throw new Error("Incomplete HTML while prerendering " + route);
  return html;
}
