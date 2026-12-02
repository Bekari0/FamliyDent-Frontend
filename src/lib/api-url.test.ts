import assert from "node:assert/strict";
import test from "node:test";
import { normalizeApiBaseUrl } from "./api-url";

test("public API hostnames become absolute HTTPS origins, never Netlify-relative paths", () => {
  const host = "api--familydent--example.code.run";
  assert.equal(normalizeApiBaseUrl(host), `https://${host}`);
  assert.equal(normalizeApiBaseUrl(`  https://${host}///  `), `https://${host}`);
  assert.equal(new URL(`${normalizeApiBaseUrl(host)}/api/content/doctors`, "https://familydent.netlify.app").origin, `https://${host}`);
});
test("same-origin and loopback development remain supported", () => {
  assert.equal(normalizeApiBaseUrl(""), "");
  assert.equal(normalizeApiBaseUrl("http://localhost:8787/"), "http://localhost:8787");
  assert.equal(normalizeApiBaseUrl("http://127.0.0.1:8787"), "http://127.0.0.1:8787");
});
test("API configuration rejects insecure remote URLs and ambiguous credentials or paths", () => {
  for (const value of ["http://api.example", "//api.example", "https://user:password@api.example", "https://api.example/api", "https://api.example?token=private", "https://api.example/#fragment", "javascript:alert(1)", "/api"])
    assert.throws(() => normalizeApiBaseUrl(value));
});
