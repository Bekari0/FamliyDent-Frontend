import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import { localMediaFallback, mediaBaseUrl, objectUrl, resolveMediaSource, safeObjectKey } from "@familydent/contracts/media-policy";
import { probePublicMedia } from "../src/lib/media-probe.js";
import { deserialize, planHash, serialize, validatePlan, type MigrationPlan } from "../scripts/lib/media-migration.js";

const old = "https://old.example", cdn = "https://cdn.example";
const mappings = { "/images/clinic.jpg": "clinics/clinic.webp" };
test("CDN replacement rebases known hosts only and preserves exact object keys", () => {
  assert.equal(resolveMediaSource("/images/clinic.jpg", cdn, mappings, [old]), `${cdn}/clinics/clinic.webp`);
  assert.equal(resolveMediaSource(`${old}/clinics/clinic.webp`, cdn, mappings, [old]), `${cdn}/clinics/clinic.webp`);
  assert.equal(localMediaFallback(`${old}/clinics/clinic.webp`, cdn, mappings, [old]), undefined);
  for (const source of ["/images/unknown.jpg", "https://external.example/photo.jpg", `${old}/photo.jpg?token=private`])
    assert.equal(resolveMediaSource(source, cdn, mappings, [old]), source);
  assert.equal(resolveMediaSource("/images/clinic.jpg", "", mappings, [old]), "/images/clinic.jpg");
});
test("media keys and base origins reject traversal, credentials and insecure delivery", () => {
  for (const base of ["http://cdn.example", "https://u:p@cdn.example", "https://cdn.example?key=x", "https://cdn.example/prefix"])
    assert.throws(() => mediaBaseUrl(base));
  for (const key of ["../secret", "images/%2e%2e/x.jpg", "images/%2fhidden.jpg", "/images/a.jpg", "images/a.jpg?key=x", "images//a.jpg"])
    assert.equal(safeObjectKey(key), false, key);
  assert.equal(objectUrl(cdn, "clinics/a b.webp"), `${cdn}/clinics/a%20b.webp`);
});
test("HTTP verification rejects wrong origins before fetch and HTML disguised as an image", async () => {
  let calls = 0;
  const fake: typeof fetch = async () => { calls++; return new Response("<html>not an image</html>", { headers: { "content-type": "image/webp", "content-length": "25" } }); };
  const outside = await probePublicMedia("https://other.example/a.webp", { baseUrl: cdn, fetcher: fake });
  assert.equal(outside.ok, false); assert.equal(calls, 0);
  const disguised = await probePublicMedia(`${cdn}/a.webp`, { baseUrl: cdn, fetcher: fake });
  assert.equal(disguised.ok, false);
});
test("video verification requires exact ranged bytes in addition to the complete MP4 hash", async () => {
  const bytes = Buffer.alloc(40); bytes.write("ftyp", 4);
  const fake: typeof fetch = async (_url, init) => {
    const range = new Headers(init?.headers).get("Range");
    return new Response(init?.method === "HEAD" ? null : range ? bytes.subarray(0,32) : bytes, {
      status: range ? 206 : 200,
      headers: { "content-type": "video/mp4", "content-length": range ? "32" : "40", ...(range ? { "content-range": "bytes 0-31/40" } : {}) },
    });
  };
  const result = await probePublicMedia(`${cdn}/clip.mp4`, { baseUrl: cdn, video: true, fetcher: fake });
  assert.equal(result.ok, true); assert.equal(result.rangeSupported, true); assert.equal(result.sha256?.length, 64);
  const noRange: typeof fetch = async (url, init) => new Headers(init?.headers).has("Range")
    ? new Response(bytes, { headers: { "content-type": "video/mp4" } }) : fake(url, init);
  assert.equal((await probePublicMedia(`${cdn}/clip.mp4`, { baseUrl: cdn, video: true, fetcher: noRange })).ok, false);
});
test("approved migration plans survive BSON backup and reject tampering and clinical targets", () => {
  const plan: MigrationPlan = {
    version: 1, database: "familydent_web_test", baseUrl: cdn, createdAt: new Date().toISOString(), unresolved: [], hash: "",
    changes: [{ id: new ObjectId(), localPath: "/images/clinic.jpg", objectKey: "clinics/clinic.webp", cloudUrl: `${cdn}/clinics/clinic.webp`, operation: "update", before: { cloudUrl: null, status: "pending_upload", updatedAt: new Date() }, verification: { url: `${cdn}/clinics/clinic.webp`, ok: true, status: 200, contentType: "image/webp", bytes: 42, sha256: "a".repeat(64), rangeSupported: false, checkedAt: new Date().toISOString() } }],
  };
  plan.hash = planHash(plan);
  const restored = deserialize<MigrationPlan>(serialize(plan));
  validatePlan(restored, "familydent_web_test", plan.hash);
  assert.ok(restored.changes[0].before?.updatedAt instanceof Date);
  assert.equal(String(restored.changes[0].id), String(plan.changes[0].id));
  assert.throws(() => validatePlan(restored, "FamilyDent", plan.hash));
  restored.changes[0].cloudUrl = `${cdn}/wrong.webp`;
  assert.throws(() => validatePlan(restored, "familydent_web_test", plan.hash));
});

test("known origins and exact R2 identities use VPS fallbacks without guessing extensions", () => {
  const manifest = { "/images/results/anterior-after.jpg": "results/anterior-after.jpg" };
  assert.equal(localMediaFallback("/images/results/anterior-after.jpg", cdn, manifest, [old]), "/fallback/results/anterior-after.webp");
  assert.equal(localMediaFallback(`${old}/results/anterior-after.jpg`, cdn, manifest, [old]), "/fallback/results/anterior-after.webp");
  assert.equal(localMediaFallback("https://untrusted.example/results/anterior-after.jpg", cdn, manifest, [old]), undefined);
  assert.equal(resolveMediaSource("/images/results/anterior-after.jpg", "", manifest, []), "/fallback/results/anterior-after.webp");
});
