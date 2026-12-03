import assert from "node:assert/strict";
import test from "node:test";
import { buildFrontendSecurityHeaders, frontendSecurityPlugin } from "../../scripts/frontend-security";

const options = {
  apiBase: "https://api.example.test",
  mediaBase: "https://media.example.test",
  legacyMedia: "https://old.example.test, https://media.example.test",
};
const directives = (policy: string) => Object.fromEntries(policy.split("; ").map(value => {
  const [name, ...sources] = value.split(" ");
  return [name, sources];
}));

test("CSP permits configured API, R2 images/video and exact local fallback without broad sources", () => {
  const headers = buildFrontendSecurityHeaders(options);
  const policy = headers["Content-Security-Policy"];
  const csp = directives(policy);
  assert.ok(!policy.includes("*"));
  assert.ok(!policy.includes("unsafe-eval"));
  assert.deepEqual(csp["script-src"], ["'self'"]);
  assert.deepEqual(csp["connect-src"], ["'self'", options.apiBase]);
  assert.deepEqual(csp["form-action"], ["'self'", options.apiBase]);
  assert.deepEqual(csp["media-src"], ["'self'", options.mediaBase, "https://old.example.test"]);
  for (const source of ["'self'", "data:", options.mediaBase, "https://old.example.test", "https://images.pexels.com", "https://cdn.jsdelivr.net", "https://static.2gis.com"])
    assert.ok(csp["img-src"].includes(source));
  assert.deepEqual(csp["style-src"], ["'self'", "'unsafe-inline'"]);
  assert.deepEqual(csp["font-src"], ["'self'"]);
  for (const key of ["frame-ancestors", "object-src"]) assert.deepEqual(csp[key], ["'none'"]);
  assert.deepEqual(csp["base-uri"], ["'self'"]);
  assert.deepEqual(csp["frame-src"], ["https://yandex.ru", "https://www.instagram.com", "https://instagram.com"]);
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
});

test("empty public settings keep same-origin API and fallback; public API hostname normalizes", () => {
  const csp = directives(buildFrontendSecurityHeaders({ apiBase: "", mediaBase: "", legacyMedia: "" })["Content-Security-Policy"]);
  assert.deepEqual(csp["connect-src"], ["'self'"]);
  assert.deepEqual(csp["media-src"], ["'self'"]);
  assert.deepEqual(csp["form-action"], ["'self'"]);
  assert.ok(buildFrontendSecurityHeaders({ ...options, apiBase: "api.example.test" })["Content-Security-Policy"].includes("connect-src 'self' https://api.example.test"));
});

test("malformed origins and header/CSP injection fail closed without echoing input", () => {
  for (const value of ["https://example.test\r\nInjected: yes", "https://exa\nmple.test", "https://*.example.test", "https://%2a.example.test", "https://example.test%3bscript-src", "https://example.test;script-src *", "https://user:secret@example.test", "https://example.test/path", "https://example.test?secret=x", "https://example.test/#x", "javascript:alert(1)", "//example.test", "https://example.test\\evil", "http://example.test"]) {
    for (const key of ["apiBase", "mediaBase", "legacyMedia"]) {
      assert.throws(() => buildFrontendSecurityHeaders({ ...options, [key]: value }), { message: "Invalid public security-header origin" });
    }
  }
});

test("build asset and preview use identical headers; development has no CSP middleware", () => {
  const plugin = frontendSecurityPlugin(options);
  assert.equal(plugin.configureServer, undefined);
  let asset: any;
  (plugin.generateBundle as Function).call({ emitFile(value: unknown) { asset = value; } });
  assert.equal(asset.fileName, "_headers");
  const expected = buildFrontendSecurityHeaders(options);
  assert.equal(asset.source, `/*\n${Object.entries(expected).map(([key, value]) => `  ${key}: ${value}`).join("\n")}\n`);
  let middleware: Function;
  (plugin.configurePreviewServer as Function)({ middlewares: { use(value: Function) { middleware = value; } } });
  const actual: Record<string, string> = {};
  let continued = false;
  middleware!({}, { setHeader(key: string, value: string) { actual[key] = value; } }, () => { continued = true; });
  assert.deepEqual(actual, expected);
  assert.ok(continued);
});
