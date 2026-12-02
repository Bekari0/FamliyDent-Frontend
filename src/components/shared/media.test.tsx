import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { registerMediaFallbacks } from "../../lib/media";
import { MediaImage, MediaVideo, mediaCandidates, NEUTRAL_MEDIA_IMAGE } from "./media";

test("cloud failures have a finite, deduplicated local and neutral fallback chain", () => {
  const cloud = "https://media.example.test/clinic.webp";
  registerMediaFallbacks({ [cloud]: "/fallback/clinics/ayni-1.webp" });
  assert.deepEqual(mediaCandidates(cloud, true), [cloud, "/fallback/clinics/ayni-1.webp", NEUTRAL_MEDIA_IMAGE]);
  assert.deepEqual(mediaCandidates("/images/clinic.jpg", true), ["/images/clinic.jpg", NEUTRAL_MEDIA_IMAGE]);
  assert.deepEqual(mediaCandidates(cloud, false), [cloud, "/fallback/clinics/ayni-1.webp"]);
});

test("image and video wrappers preserve native geometry and loading contracts", () => {
  const image = renderToStaticMarkup(<MediaImage src="/images/clinic.jpg" alt="Clinic" width={640} height={480} loading="lazy" decoding="async" style={{ objectPosition: "top" }} />);
  assert.match(image, /width="640" height="480" loading="lazy" decoding="async"/);
  assert.match(image, /object-position:top/);
  const video = renderToStaticMarkup(<MediaVideo src="/videos/clinic.mp4" poster="/images/clinic.jpg" controls muted playsInline preload="none" className="existing-layout" />);
  assert.match(video, /preload="none"/);
  assert.match(video, /controls=""/);
  assert.match(video, /poster="\/images\/clinic.jpg"/);
  assert.match(video, /src="\/videos\/clinic.mp4"/);
  assert.match(video, /class="existing-layout"/);
});

 test("mapped media never retries retired originals, and corrupted photos use neutral output", () => {
  const paths = mediaCandidates("/images/doctors/nurov-dilshod.webp", true);
  assert.ok(paths.includes("/fallback/doctors/nurov-dilshod.webp"));
  assert.ok(!paths.includes("/images/doctors/nurov-dilshod.webp"));
  assert.deepEqual(mediaCandidates("/images/clinic_about.jpg", true), [NEUTRAL_MEDIA_IMAGE]);
});
