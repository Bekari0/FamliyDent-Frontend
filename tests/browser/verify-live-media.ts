/** Explicit real-API verification: no fixtures, snapshots or successful mutations. */
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { config as dotenv } from "dotenv";
import { contentDefinitions } from "../../backend/src/database/schema";
import { MEDIA_MANIFEST } from "../../backend/src/lib/media-manifest";

const base = process.env.MEDIA_VERIFY_BASE_URL?.replace(/\/$/, "");
if (!base || !/^https:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base))
  throw new Error("MEDIA_VERIFY_BASE_URL must be an explicitly started loopback HTTPS API; no public production mutations are tested");
const output = path.resolve(process.env.MEDIA_VERIFY_OUTPUT ?? "/tmp/fml004-real-verification.json");
const keys = JSON.parse(await readFile(path.resolve("r2-manifest.json"), "utf8")) as string[];
dotenv({ path: "backend/.env", quiet: true });
const expectedMedia = process.env.MEDIA_BASE_URL;
if (!expectedMedia || new URL(expectedMedia).protocol !== "https:") throw new Error("Configure the public MEDIA_BASE_URL first");
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, reducedMotion: "reduce", userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36" });
  let forbiddenMutations = 0, cloudRequests = 0;
  await context.route("**/*", route => {
    const request = route.request();
    if (!["GET", "HEAD"].includes(request.method())) { forbiddenMutations++; return route.abort(); }
    if (new URL(request.url()).origin === expectedMedia) cloudRequests++;
    return route.continue();
  });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem("familydent-cookie-consent-v1", "necessary"));
  const errors: string[] = [], cspErrors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (/content security policy|violates.*directive/i.test(message.text())) cspErrors.push(message.text()); });
  const content: Record<string, Array<Record<string, unknown>>> = {}, apiChecks: unknown[] = [];
  const unexpectedLocal: string[] = [];
  function scan(value: unknown) {
    if (typeof value === "string" && Object.hasOwn(MEDIA_MANIFEST, value)) unexpectedLocal.push(value);
    else if (Array.isArray(value)) value.forEach(scan);
    else if (value && typeof value === "object") Object.values(value).forEach(scan);
  }
  for (const type of Object.keys(contentDefinitions)) {
    const response = await context.request.get(`${base}/api/content/${type}`);
    if (!response.ok()) throw new Error(`Real content API failed: ${type} (${response.status()})`);
    const body = await response.json();
    if (!Array.isArray(body.data)) throw new Error(`Real API returned invalid data: ${type}`);
    content[type] = body.data;
    scan(body.data);
    apiChecks.push({ type, status: response.status(), documents: body.data.length, fallbacks: Object.keys(body.mediaFallbacks ?? {}).length });
  }
  const health = await context.request.get(`${base}/api/health/ready`);
  if (!health.ok() || (await health.json()).database !== "familydent_web") throw new Error("Verification is not connected to the authorized website database");
  const routes = ["/", "/doctors", "/about", "/results", "/tourism", "/services", "/pricing", "/reviews", "/blog", "/contacts", "/people", "/about/clinic-tour", "/about/equipment", "/academy", "/faq",
    ...content.services.map(service => `/services/${service.slug}`), ...content.blogPosts.map(post => `/blog/${post.slug}`)];
  const pages = [];
  for (const route of routes) {
    await page.goto(`${base}${route}`);
    await page.locator("main h1").first().waitFor();
    await page.waitForTimeout(1200);
    const pictures = await page.locator("main img").evaluateAll(async images => {
      images.forEach(image => { (image as HTMLImageElement).loading = "eager"; });
      await new Promise(resolve => setTimeout(resolve, 1200));
      await Promise.all(images.map(image => Promise.race([(image as HTMLImageElement).decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, 12_000))])));
      return images.map(image => { const el = image as HTMLImageElement; return { src: el.currentSrc || el.src, alt: el.alt, complete: el.complete && el.naturalWidth > 0 }; });
    });
    pages.push({ route, resolvedRoute: new URL(page.url()).pathname, pictures, csp: (await page.request.get(page.url())).headers()["content-security-policy"] });
  }
  const mediaPage = await context.newPage();
  await mediaPage.goto(`${base}/contacts`);
  const decoded = [];
  const imageKeys = keys.filter(key => !key.endsWith(".mp4"));
  for (let i = 0; i < imageKeys.length; i += 4) {
    decoded.push(...await mediaPage.evaluate(async ({ origin, chunk }) => Promise.all(chunk.map(async key => {
      const image = new Image(); image.src = `${origin}/${key}`;
      try {
        await Promise.race([image.decode(), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 20_000))]);
        return { key, ok: image.naturalWidth > 0, width: image.naturalWidth, height: image.naturalHeight };
      } catch { return { key, ok: false }; }
    })), { origin: expectedMedia, chunk: imageKeys.slice(i, i + 4) }));
  }
  const videos = [];
  for (const key of keys.filter(key => key.endsWith(".mp4"))) {
    videos.push(await mediaPage.evaluate(async ({ origin, key }) => {
      const video = document.createElement("video"); video.muted = true; video.src = `${origin}/${key}`; document.body.append(video);
      try {
        await Promise.race([new Promise<void>((resolve, reject) => { video.onloadedmetadata = () => resolve(); video.onerror = () => reject(new Error("media error")); }), new Promise((_, reject) => setTimeout(() => reject(new Error("metadata timeout")), 25_000))]);
        await video.play(); await new Promise(resolve => setTimeout(resolve, 1200));
        const played = video.currentTime > 0;
        const sought = new Promise<void>(resolve => { video.onseeked = () => resolve(); });
        video.currentTime = Math.min(2, video.duration / 2);
        await Promise.race([sought, new Promise(resolve => setTimeout(resolve, 8000))]);
        return { key, ok: played && video.currentTime > 0, played, duration: video.duration, seekPosition: video.currentTime };
      } catch { return { key, ok: false }; }
      finally { video.pause(); video.removeAttribute("src"); video.load(); video.remove(); }
    }, { origin: expectedMedia, key }));
  }
  const broken = pages.flatMap(result => result.pictures.filter(image => !image.complete).map(image => ({ route: result.route, ...image })));
  const migrationFailures = broken.filter(image => image.src.startsWith(expectedMedia) || /\/images\//.test(image.src));
  const result = { mode: "real-production-backend-and-MongoDB", database: "familydent_web", createdAt: new Date().toISOString(), apiChecks, pages, decoded, videos, javascriptErrors: errors, cspErrors, cloudRequests, forbiddenMutations, unexpectedLocal, migrationFailures, otherMediaFailures: broken.filter(image => !migrationFailures.includes(image)) };
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ output, realApiCollections: apiChecks.length, routes: routes.length, imageDecodes: decoded.filter(image => image.ok).length, videos: videos.filter(video => video.ok).length, cloudRequests, migrationFailures: migrationFailures.length, otherMediaFailures: result.otherMediaFailures.length, javascriptErrors: errors.length, cspErrors: cspErrors.length, forbiddenMutations, unexpectedLocal }));
  if (migrationFailures.length || decoded.some(image => !image.ok) || videos.some(video => !video.ok) || errors.length || cspErrors.length || forbiddenMutations || unexpectedLocal.length)
    process.exitCode = 1;
} finally { await browser.close(); }
