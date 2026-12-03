import { LazyMotion, MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App, { publicPageModules, type PublicPageName } from "./App.tsx";
import { registerMediaFallbacks } from "./lib/media";
import { PublishedContentProvider, type PublishedContent } from "./lib/published-content";
import "./index.css";

async function start() {
  const root = document.getElementById("root")!;
  const snapshot = document.getElementById("published-content");
  const published: PublishedContent | undefined = snapshot?.textContent
    ? JSON.parse(snapshot.textContent)
    : undefined;
  if (published) registerMediaFallbacks(published.mediaFallbacks);
  const page = root.dataset.page as PublicPageName | undefined;
  const entry = page && publicPageModules[page] ? await publicPageModules[page]() : undefined;

  createRoot(root).render(
    <StrictMode>
      <MotionConfig reducedMotion="user">
        <LazyMotion features={() => import("./lib/motion-features").then(module => module.default)} strict>
          <BrowserRouter>
            <PublishedContentProvider collections={published?.collections}>
              <App initialPage={page && entry ? { [page]: entry.default } : undefined} />
            </PublishedContentProvider>
          </BrowserRouter>
        </LazyMotion>
      </MotionConfig>
    </StrictMode>,
  );
}

void start();
