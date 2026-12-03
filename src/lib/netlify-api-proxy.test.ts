import assert from "node:assert/strict";
import test from "node:test";
import { netlifyApiRedirects } from "../../scripts/netlify-api-proxy";

test("Netlify rewrites API to the configured HTTPS origin before SPA routing", () => {
  assert.equal(netlifyApiRedirects("api.example/"),
    "/api/*  https://api.example/api/:splat  200!\n/api  https://api.example/api  200!\n");
  for (const origin of ["", "http://127.0.0.1", "https://api.example/api", "https://user:password@api.example", "https://api.example\n/* /index.html 200"])
    assert.throws(() => netlifyApiRedirects(origin));
});
