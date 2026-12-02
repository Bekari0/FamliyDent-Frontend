import { test, expect, openPage } from "./fixtures";
import path from "node:path";

test("doctor photographs fall back to their original local bytes when the CDN is unavailable", async ({ page }) => {
  await openPage(page, "/doctors");
  const image = page.locator('main img[alt]').filter({ visible: true }).first();
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(image).toHaveAttribute("src", /^\/images\/doctors\//);
});

test("API media fallback metadata preserves the exact original for a mapping outside the build manifest", async ({ page }) => {
  await page.route("**/api/content/doctors", (route) => route.fulfill({ json: {
    data: [{ id: "media-test", slug: "media-test", name: "Media test", specialty: "Test", specialties: [], education: [], bio: [], image: "https://cdn.example/renamed.webp" }],
    mediaFallbacks: { "https://cdn.example/renamed.webp": "/images/doctors/nurov-dilshod.webp" },
  } }));
  await openPage(page, "/doctors");
  const image = page.getByRole("img", { name: "Врач Media test", exact: true });
  await expect(image).toHaveAttribute("src", "/images/doctors/nurov-dilshod.webp");
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
});

test("clinic video plays from its local original when R2 is blocked", async ({ page }) => {
  await openPage(page, "/about");
  const video = page.locator("main video").first();
  await video.scrollIntoViewIfNeeded();
  await video.evaluate((element: HTMLVideoElement) => { element.muted = true; void element.play().catch(() => {}); });
  await expect(video).toHaveAttribute("src", "/videos/about-family-dent.mp4", { timeout: 15_000 });
  await video.evaluate(async (element: HTMLVideoElement) => { element.muted = true; await element.play(); });
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0.1);
  await video.evaluate((element: HTMLVideoElement) => element.pause());
});

test("video falls back if playback stops progressing after metadata without a media error", async ({ page }) => {
  await page.route(/^https:\/\/[^/]+\/videos\/about-family-dent\.mp4$/, route =>
    route.fulfill({ path: path.resolve("public/videos/about-family-dent.mp4"), contentType: "video/mp4" }));
  await openPage(page, "/about");
  const video = page.locator("main video").first();
  await video.scrollIntoViewIfNeeded();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(1);
  await video.evaluate(async (element: HTMLVideoElement) => {
    element.muted = true;
    await element.play();
    const time = element.currentTime;
    Object.defineProperty(element, "currentTime", { configurable: true, get: () => time, set: () => {} });
    element.dispatchEvent(new Event("waiting"));
  });
  await expect(video).toHaveAttribute("src", "/videos/about-family-dent.mp4", { timeout: 15_000 });
  await video.evaluate((element: HTMLVideoElement) => { delete (element as unknown as Record<string, unknown>).currentTime; element.pause(); });
});
