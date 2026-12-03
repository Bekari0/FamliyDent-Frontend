import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { ClinicMetricsSection } from "./clinic-metrics-section";

test("renders the existing clinic video below one translucent overlay", () => {
  const markup = renderToStaticMarkup(
    <StaticRouter location="/">
      <ClinicMetricsSection />
    </StaticRouter>,
  );

  assert.match(
    markup,
    /<section[^>]*class="[^"]*relative[^"]*overflow-hidden[^"]*"/,
  );
  assert.doesNotMatch(markup, /<section[^>]*class="[^"]*bg-\[#1A1A1A\][^"]*"/);
  assert.doesNotMatch(markup, /<video[^>]*>/);
  assert.match(markup, /<img[^>]*class="absolute inset-0 h-full w-full object-cover object-center"[^>]*src="\/fallback\/clinics\/clinic-exterior-poster.webp"/);
  assert.doesNotMatch(markup, /bg-\[url/);
  assert.match(
    markup,
    /<div class="absolute inset-0 bg-overlay\/30 pointer-events-none z-\[1\]"><\/div>/,
  );
  assert.equal((markup.match(/pointer-events-none z-\[1\]/g) ?? []).length, 1);
  assert.ok((markup.match(/relative z-10/g) ?? []).length >= 2);
});
