import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { PublishedContentProvider } from "../../lib/published-content";
import { ClinicMetricsSection } from "./clinic-metrics-section";

test("prerenders the clinic poster and metrics before mounting the background video", () => {
  const markup = renderToStaticMarkup(
    <StaticRouter location="/">
      <PublishedContentProvider collections={{
        metrics: [{ id: "fixture", label: "Лет работы клиники", value: 7, suffix: "+" }],
      }}>
        <ClinicMetricsSection />
      </PublishedContentProvider>
    </StaticRouter>,
  );

  assert.match(markup, /<section[^>]*aria-labelledby="clinic-presentation-title"[^>]*><div class="[^"]*min-h-\(--clinic-presentation-min-height\)/);
  assert.doesNotMatch(markup, /<section[^>]*min-h-\(--clinic-presentation-min-height\)/);
  assert.match(markup, /<div class="[^"]*min-h-\(--control-height-md\)[^"]*"><\/div>/);
  assert.doesNotMatch(markup, /--hero-min-height|bg-\[url|<video\b/);
  assert.match(markup, /<img[^>]*src="\/fallback\/clinics\/clinic-exterior-poster.webp"/);
  assert.equal((markup.match(/bg-linear-to-b from-ink\/90/g) ?? []).length, 1);
  assert.match(markup, /<header[\s\S]*id="clinic-presentation-title"[\s\S]*<\/header>[\s\S]*<dl\b/);
  assert.match(markup, /<dt[^>]*>Лет работы клиники<\/dt><dd[^>]*>.*<span class="sr-only">7<\/span>/);
});
