import assert from "node:assert/strict";
import test from "node:test";
import { isSafeLocalMediaPath, localFallback, mediaUrl, registerMediaFallbacks } from "./media";

test("API fallbacks accept only canonical local photo/video paths", () => {
  for (const path of ["/images/team/doctor.webp", "/videos/clinic.mp4"])
    assert.equal(isSafeLocalMediaPath(path), true);
  for (const path of ["//evil.test/image.jpg", "/images/../secret.jpg", "/images/%2e%2e/x.jpg", "/images//x.jpg", "/images/x.jpg?x=1", "/images/x.svg", "/videos/\\evil.mp4", "https://evil.test/x.jpg"])
    assert.equal(isSafeLocalMediaPath(path), false, path);
});

test("API fallback metadata ignores insecure URLs and unsafe targets", () => {
  registerMediaFallbacks({
    "https://media.example.test/doctor.webp": "/images/team/doctor.webp",
    "https://media.example.test/unsafe.webp": "/images/../secret.jpg",
    "http://media.example.test/insecure.webp": "/images/doctor.webp",
  });
  assert.equal(localFallback("https://media.example.test/doctor.webp"), "/images/team/doctor.webp");
  assert.equal(localFallback("https://media.example.test/unsafe.webp"), undefined);
  assert.equal(localFallback("http://media.example.test/insecure.webp"), undefined);
});

test("unconfirmed media paths never acquire guessed R2 keys", () => {
  assert.equal(mediaUrl("/images/not-in-manifest.webp"), "/images/not-in-manifest.webp");
});
