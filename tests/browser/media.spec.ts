import { test, expect, openPage } from "./fixtures";
import path from "node:path";

test("doctor photographs fall back to VPS fallback assets when the CDN is unavailable", async ({ page }) => {
  await openPage(page, "/doctors");
  const image = page.locator('main img[alt]').filter({ visible: true }).first();
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(image).toHaveAttribute("src", /^\/fallback\/doctors\//);
});

test("API media fallback metadata preserves the exact original for a mapping outside the build manifest", async ({ page }) => {
  await page.route("**/api/content/doctors", (route) => route.fulfill({ json: {
    data: [{ id: "media-test", slug: "media-test", name: "Media test", specialty: "Test", specialties: [], education: [], bio: [], image: "https://cdn.example/renamed.webp" }],
    mediaFallbacks: { "https://cdn.example/renamed.webp": "/fallback/doctors/nurov-dilshod.webp" },
  } }));
  await openPage(page, "/doctors");
  const image = page.getByRole("img", { name: "Врач Media test", exact: true });
  await expect(image).toHaveAttribute("src", "/fallback/doctors/nurov-dilshod.webp");
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
});

test("clinic video plays from its VPS fallback when R2 is blocked", async ({ page }) => {
  await openPage(page, "/about");
  const video = page.locator("main video").first();
  await video.scrollIntoViewIfNeeded();
  await video.evaluate((element: HTMLVideoElement) => { element.muted = true; void element.play().catch(() => {}); });
  await expect(video).toHaveAttribute("src", "/fallback/videos/about-family-dent.mp4", { timeout: 15_000 });
  await video.evaluate(async (element: HTMLVideoElement) => { element.muted = true; await element.play(); });
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0.1);
  await video.evaluate((element: HTMLVideoElement) => element.pause());
});

test("the homepage clinic presentation keeps its height while fallback playback becomes available", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/content/metrics", route => route.fulfill({ json: {
    data: Array.from({ length: 6 }, (_, index) => ({
      id: `clinic-metric-${index}`,
      label: "Подпись показателя с длинным текстом для проверки переноса строки",
      value: index + 10,
    })),
  } }));
  let releaseVideo!: () => void;
  const videoReady = new Promise<void>(resolve => { releaseVideo = resolve; });
  await page.route("**/fallback/videos/familydent.mp4", async route => {
    await videoReady;
    await route.continue();
  });

  await page.goto("/", { waitUntil: "domcontentloaded" });
  const presentation = page.getByRole("region", { name: /Раскройте совершенство/ });
  const pause = presentation.getByRole("button", { name: "Приостановить фоновое видео" });
  const geometry = () => presentation.evaluate(element => {
    const poster = element.querySelector("img")!.getBoundingClientRect();
    const metrics = element.querySelector("dl")!.getBoundingClientRect();
    return {
      videoHeight: poster.height,
      metricsTop: metrics.top - poster.top,
      metricsBottom: metrics.bottom - poster.top,
    };
  });
  let before: Awaited<ReturnType<typeof geometry>>;
  try {
    await presentation.getByRole("heading").first().scrollIntoViewIfNeeded();
    await expect(presentation.locator("dt")).toHaveCount(6);
    await page.evaluate(() => document.fonts.ready);
    await expect(pause).toBeHidden();
    const minimum = await geometry();
    expect(minimum.videoHeight).toBeGreaterThanOrEqual(420);
    expect(minimum.metricsTop).toBeGreaterThan(0);
    expect(minimum.metricsBottom).toBeLessThan(minimum.videoHeight);

    // Exercise a stage that grows beyond its minimum when the copy takes more space.
    await presentation.locator("header").evaluate(header => {
      header.style.minHeight = "var(--clinic-presentation-min-height)";
    });
    before = await geometry();
    expect(before.videoHeight).toBeGreaterThan(minimum.videoHeight);
  } finally {
    releaseVideo();
  }

  const video = presentation.locator("video");
  await expect(video).toHaveAttribute("src", "/fallback/videos/familydent.mp4", { timeout: 15_000 });
  await expect(pause).toBeVisible();
  expect(await geometry()).toEqual(before);
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
  await pause.click();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
  await presentation.getByRole("button", { name: "Возобновить фоновое видео" }).click();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false);
});

test("video falls back if playback stops progressing after metadata without a media error", async ({ page }) => {
  let cloudLoads = 0;
  await page.route(/^https:\/\/[^/]+\/videos\/about-family-dent\.mp4$/, route => {
    cloudLoads++;
    return route.fulfill({ path: path.resolve(process.env.MEDIA_FALLBACK_DIR!, "videos/about-family-dent.mp4"), contentType: "video/mp4" });
  });
  await openPage(page, "/about");
  const video = page.locator("main video").first();
  await video.scrollIntoViewIfNeeded();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(1);
  await expect(video).toHaveAttribute("src", /^https:\/\//);
  expect(cloudLoads).toBeGreaterThan(0);
  await video.evaluate(async (element: HTMLVideoElement) => {
    element.muted = true;
    await element.play();
    const time = element.currentTime;
    Object.defineProperty(element, "currentTime", { configurable: true, get: () => time, set: () => {} });
    element.dispatchEvent(new Event("waiting"));
  });
  await expect(video).toHaveAttribute("src", "/fallback/videos/about-family-dent.mp4", { timeout: 15_000 });
  await video.evaluate((element: HTMLVideoElement) => { delete (element as unknown as Record<string, unknown>).currentTime; element.pause(); });
});

test("all public routes decode media with R2 blocked and never request retired originals", async ({ page }) => {
  test.setTimeout(180_000);
  const { loadSeedContent } = await import("../../backend/scripts/seeds/index");
  const { MEDIA_MANIFEST } = await import("@familydent/contracts/media-manifest");
  const content = await loadSeedContent();
  const retired: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.hostname === "127.0.0.1" && (Object.hasOwn(MEDIA_MANIFEST, url.pathname) || url.pathname === "/images/clinic_about.jpg")) retired.push(url.pathname);
  });
  const routes = ["/", "/doctors", "/about", "/about/clinic-tour", "/about/equipment", "/results", "/tourism", "/services", "/pricing", "/reviews", "/blog", "/contacts", "/people", "/academy", "/faq",
    ...content.services.map(item => `/services/${item.slug}`), ...content.blogPosts.map(item => `/blog/${item.slug}`)];
  for (const route of routes) {
    await openPage(page, route);
    await page.locator("main img").evaluateAll(images => images.forEach(img => { (img as HTMLImageElement).loading = "eager"; }));
    await expect.poll(() => page.locator("main img").evaluateAll(images => images.every(img => {
      const image = img as HTMLImageElement;
      return image.complete && image.naturalWidth > 0;
    })), { message: `No broken images on ${route}`, timeout: 15_000 }).toBe(true);
  }
  expect(retired).toEqual([]);
});

test("both R2 and VPS unavailable terminate at a neutral image without retry loops", async ({ page }) => {
  let requests = 0;
  await page.route("**/fallback/**", route => { requests++; return route.abort(); });
  await openPage(page, "/doctors");
  const image = page.locator("main img").first();
  await expect(image).toHaveAttribute("src", /^data:image\/svg\+xml,/);
  expect(requests, "R2 failure must try the manifest fallback before neutral output").toBeGreaterThan(0);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  const count = requests;
  await page.waitForTimeout(600);
  expect(requests).toBe(count);
});

test("all mapped fallback files decode, videos play and seek, and private manifest paths are denied", async ({ page, request }) => {
  test.setTimeout(90_000);
  const { FALLBACK_PUBLIC_PATHS } = await import("@familydent/contracts/media-fallback-manifest");
  for (const file of ["/fallback/fallback-manifest.json", "/fallback/README.md", "/fallback/unknown.webp"]) {
    expect((await request.get(file)).status()).toBe(404);
  }
  await openPage(page, "/contacts");
  const images = [...FALLBACK_PUBLIC_PATHS].filter(p => p.endsWith(".webp"));
  const failures = await page.evaluate(async paths => {
    const results = await Promise.all(paths.map(async src => {
      const image = new Image(); image.src = src;
      try { await image.decode(); return image.naturalWidth > 0 ? null : src; } catch { return src; }
    }));
    return results.filter(Boolean);
  }, images);
  expect(failures).toEqual([]);
  for (const src of [...FALLBACK_PUBLIC_PATHS].filter(p => p.endsWith(".mp4"))) {
    const response = await request.get(src, { headers: { Range: "bytes=0-31" } });
    expect(response.status()).toBe(206);
    expect((await response.body()).length).toBe(32);
    const played = await page.evaluate(async src => {
      const video = document.createElement("video"); video.muted = true; video.playsInline = true; video.src = src;
      // WebKit can suspend an offscreen video; verify the visible playback patients use.
      video.style.cssText = "position:fixed;inset:0;width:320px;height:180px;z-index:9999";
      document.body.append(video);
      try {
        await video.play();
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`playback did not progress: ${src}`)), 5000);
          const progress = () => {
            if (video.currentTime > 0) { clearTimeout(timer); resolve(); }
            else requestAnimationFrame(progress);
          };
          progress();
        });
        const progressed = video.currentTime > 0;
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("seek timeout")), 8000);
          video.onseeked = () => { clearTimeout(timer); resolve(); };
          video.currentTime = 2;
        });
        return progressed && video.currentTime >= 2;
      } finally { video.pause(); video.removeAttribute("src"); video.load(); video.remove(); }
    }, src);
    expect(played).toBe(true);
  }
});

test("an available cloud image remains primary without requesting its VPS fallback", async ({ page }) => {
  const policy = (await page.request.get("/")).headers()["content-security-policy"];
  const trustedMedia = /img-src[^;]*?(https:\/\/[^\s;]+)/.exec(policy)?.[1];
  expect(trustedMedia).toBeTruthy();
  const cloud = `${trustedMedia}/doctors/nurov-dilshod.webp`;
  let fallbackRequests = 0;
  await page.route(cloud, route => route.fulfill({ path: path.resolve(process.env.MEDIA_FALLBACK_DIR!, "doctors/nurov-dilshod.webp"), contentType: "image/webp" }));
  await page.route("**/fallback/doctors/nurov-dilshod.webp", route => { fallbackRequests++; return route.fallback(); });
  await page.route("**/api/content/doctors", route => route.fulfill({ json: {
    data: [{ id: "primary-test", slug: "primary-test", name: "Primary test", specialty: "Test", specialties: [], education: [], bio: [], image: cloud }],
    mediaFallbacks: { [cloud]: "/fallback/doctors/nurov-dilshod.webp" },
  } }));
  await openPage(page, "/doctors");
  const image = page.getByRole("img", { name: "Врач Primary test", exact: true });
  await expect(image).toHaveAttribute("src", cloud);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(fallbackRequests).toBe(0);
});
