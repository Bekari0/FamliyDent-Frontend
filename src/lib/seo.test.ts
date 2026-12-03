import assert from "node:assert/strict";
import test from "node:test";
import { metadataForPath, pages } from "./seo";
import { seoHtml, seoRedirects, seoSettings } from "../../scripts/frontend-seo";

test("public routes have unique metadata, aliases share canonicals and dynamic misses await the API", () => {
  const entries = Object.values(pages);
  assert.equal(new Set(entries.map(page => page.title)).size, entries.length);
  assert.equal(new Set(entries.map(page => page.description)).size, entries.length);
  assert.equal(metadataForPath("/pricing").canonicalPath, "/services");
  assert.equal(metadataForPath("/people").canonicalPath, "/doctors");
  assert.equal(metadataForPath("/services/the-current-slug").canonicalPath, undefined);
  assert.equal(metadataForPath("/unknown/path").noindex, true);
});

test("indexing requires an approved origin and the Netlify production context", () => {
  assert.equal(seoSettings("", false, true, "production").index, false);
  assert.equal(seoSettings("https://clinic.example", true, true, "deploy-preview").index, false);
  const official = seoSettings("https://clinic.example", true, true, "production");
  assert.equal(official.index, true);
  assert.throws(() => seoSettings("https://familydent.netlify.app", true, true, "production"));
  assert.throws(() => seoSettings("https://user:token@clinic.example", true, true, "production"));
  assert.match(seoRedirects(official)[0], /^https:\/\/familydent\.netlify\.app\/\*/);
  assert.ok(!seoRedirects(official).some(rule => rule.startsWith("/*")));
});

test("initial HTML escapes editorial metadata and distinguishes previews from the official site", () => {
  const template = "<html><head><title>Old</title></head><body></body></html>";
  const preview = seoHtml(template, metadataForPath("/doctors"), seoSettings("", false, true));
  assert.match(preview, /noindex,follow/);
  assert.doesNotMatch(preview, /rel="canonical"/);
  const official = seoSettings("https://clinic.example", true, true, "production");
  const doc = seoHtml(template, { ...metadataForPath("/"), description: 'Quote " <script> &' }, official);
  assert.match(doc, /name="robots" content="index,follow"/);
  assert.match(doc, /rel="canonical" href="https:\/\/clinic\.example\/"/);
  assert.match(doc, /&quot; &lt;script&gt; &amp;/);
  assert.match(doc, /application\/ld\+json/);
});
