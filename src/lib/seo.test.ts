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

test("dynamic metadata renders canonical pages and structured data from published fields", async () => {
  const { articleMetadata, doctorMetadata, pageSchema, serviceMetadata } = await import("./seo");
  const origin = "https://clinic.example";
  const settings = seoSettings(origin, true, true, "production");
  const doctor = doctorMetadata({
    id: "doctor", slug: "doctor", name: 'Doctor <Example>', specialty: "Стоматолог",
    specialties: [], education: [], bio: [],
  });
  const service = serviceMetadata({
    id: "service", slug: "service", title: "Терапия", description: "Описание услуги",
    image: "https://media.clinic.example/service.webp", category: "", shortTitle: "", priceFrom: "",
  });
  const article = articleMetadata({
    id: "article", slug: "article", title: "Статья", excerpt: "Описание статьи",
    content: "Текст", author: "Автор", image: "", category: "", date: "05 июня 2026",
  });
  for (const [page, route, type] of [
    [doctor, "/doctors/doctor", "Person"],
    [service, "/services/service", "Service"],
    [article, "/blog/article", "BlogPosting"],
  ] as const) {
    const html = seoHtml("<head><title></title></head>", page, settings);
    assert.ok(html.includes('rel="canonical" href="' + origin + route + '"'));
    assert.ok(html.includes('property="og:title"'));
    const entity = pageSchema(page, origin).find(entry => entry["@type"] === type);
    assert.equal(entity?.url, origin + route);
    assert.doesNotMatch(html, /Doctor <Example>/);
    assert.match(html, /"@type":"BreadcrumbList"/);
  }
  assert.equal(pageSchema(article, origin).find(entry => entry["@type"] === "BlogPosting")?.datePublished, "2026-06-05");
  assert.doesNotMatch(seoRedirects(settings).join("\n"), /:slug|detail\.html/);
});

test("prerender reads public content and fails closed on upstream errors or partial data", async t => {
  const { fetchPublishedContent, contentForPage } = await import("../../scripts/public-seo-content");
  const doctor = {
    id: "doctor", slug: "doctor", name: "Fixture doctor", specialty: "Fixture specialty",
    bio: [], education: [], specialties: [], image: "/images/doctor-fixture.webp",
  };
  const service = {
    id: "service", slug: "service", title: "Fixture service", shortTitle: "Service",
    category: "Fixture", description: "Published service description", priceFrom: "", image: "",
  };
  let fault = "";
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    assert.equal(input.origin, "https://api.clinic.example");
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    const key = input.pathname.split("/").pop()!;
    const data = key === "doctors" ? [doctor] : key === "services" ? [service] : [];
    if (fault === "503" && key === "clinicSpaces") return Response.json({}, { status: 503 });
    if (fault === "cap" && key === "services") return Response.json({ data: Array(500).fill(data[0]) });
    if (fault === "bad slug" && key === "doctors")
      return Response.json({ data: [{ ...data[0], slug: "../other" }] });
    if (fault === "missing data" && key === "blogPosts") return Response.json({});
    return Response.json({ data });
  });
  const read = () => fetchPublishedContent("https://api.clinic.example");
  const published = await read();
  const first = published.collections.doctors![0];
  const scoped = contentForPage(published, "/doctors/" + first.slug);
  assert.deepEqual(scoped.collections, { doctors: [first] });
  for (const [problem, message] of [
    ["503", /clinicSpaces.*503/],
    ["cap", /truncated.*services/],
    ["bad slug", /published record.*doctors/],
    ["missing data", /blogPosts/],
  ] as const) {
    fault = problem;
    await assert.rejects(read, message);
  }
});
