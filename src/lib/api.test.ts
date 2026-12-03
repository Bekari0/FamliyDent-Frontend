import assert from "node:assert/strict";
import test from "node:test";
import { authenticate, createBooking, getContent, loadContent, logout, ApiError } from "./api";

test("browser client obtains CSRF from the current session and omits the UI mode from credentials", async () => {
  const original = globalThis.fetch;
  const requests: { path: string; init?: RequestInit }[] = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ path: String(url), init });
    return Response.json(
      String(url).endsWith("/me")
        ? { user: { id: "user-test" }, csrfToken: "csrf-current-tab" }
        : { ok: true, id: "receipt-test", user: { id: "user-test" } },
    );
  };
  try {
    await authenticate({
      mode: "login",
      email: "patient@example.org",
      password: "password",
    });
    const login = requests[1];
    assert.equal(login.path, "/api/auth/login");
    assert.deepEqual(JSON.parse(String(login.init?.body)), {
      email: "patient@example.org",
      password: "password",
    });
    assert.equal(
      new Headers(login.init?.headers).get("X-CSRF-Token"),
      "csrf-current-tab",
    );
    assert.equal(login.init?.credentials, "include");
    await createBooking({ name: "Patient", phone: "+992000000000" });
    assert.ok(new Headers(requests[4].init?.headers).get("Idempotency-Key"));
    assert.equal(requests[3].path, "/api/auth/me");
  } finally {
    globalThis.fetch = original;
  }
});

test("browser client reports backend validation errors", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) =>
    Response.json(
      String(url).endsWith("/me")
        ? { user: null, csrfToken: null }
        : { error: "Проверьте заполненные поля" },
      { status: String(url).endsWith("/me") ? 200 : 400 },
    );
  try {
    await assert.rejects(
      createBooking({ name: "Patient", phone: "bad" }),
      (error) => error instanceof ApiError && error.status === 400,
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("API requests have bounded cancellation and reject redirects without reviving failed content", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    assert.equal(init?.redirect, "error");
    assert.ok(init?.signal instanceof AbortSignal);
    throw new DOMException("private upstream failure", "TimeoutError");
  };
  try { assert.deepEqual(await loadContent("doctors"), []); }
  finally { globalThis.fetch = original; }
});

test("uncertain submissions reuse their key; confirmed success starts a new submission", async () => {
  const original = globalThis.fetch;
  const keys: string[] = [];
  const payload = { name: "Retry test", phone: "+992000000001" };
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/me")) return Response.json({ user: null, csrfToken: null });
    keys.push(new Headers(init?.headers).get("Idempotency-Key")!);
    if (keys.length === 1) throw new TypeError("connection lost after commit");
    return Response.json({ ok: true, id: "receipt-retry" });
  };
  try {
    await assert.rejects(createBooking(payload));
    await createBooking({ phone: payload.phone, name: payload.name });
    assert.equal(keys[0], keys[1]);
    await createBooking(payload);
    assert.notEqual(keys[1], keys[2]);
  } finally { globalThis.fetch = original; }
});
test("successful HTTP status cannot acknowledge HTML, malformed JSON or missing receipt", async () => {
  const original = globalThis.fetch;
  try {
    for (const response of [new Response("<html>SPA</html>"), new Response("{"), Response.json({}), Response.json({ ok: true })]) {
      globalThis.fetch = async url => String(url).endsWith("/me") ? Response.json({ user: null, csrfToken: null }) : response;
      await assert.rejects(createBooking({ name: "Invalid response", phone: "+992000000002" }), error => error instanceof ApiError && error.status === 502);
    }
  } finally { globalThis.fetch = original; }
});

test("account changes cannot silently reuse or rotate an uncertain submission", async () => {
  const original = globalThis.fetch;
  let subject = "first-user";
  const keys: string[] = [];
  const payload = { name: "Account retry", phone: "+992000000003" };
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/me")) return Response.json({ user: { id: subject }, csrfToken: "session-csrf" });
    keys.push(new Headers(init?.headers).get("Idempotency-Key")!);
    if (keys.length === 1) throw new TypeError("lost response");
    return Response.json({ ok: true, id: "receipt-account" });
  };
  try {
    await assert.rejects(createBooking(payload));
    subject = "second-user";
    await assert.rejects(createBooking(payload), error => error instanceof ApiError && error.status === 409);
    assert.equal(keys.length, 1);
    subject = "first-user";
    await createBooking(payload);
    assert.equal(keys[0], keys[1]);
  } finally { globalThis.fetch = original; }
});

test("authentication cannot succeed when the browser discards the session cookie", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async url => String(url).endsWith("/me")
    ? Response.json({ user: null, csrfToken: null })
    : Response.json({ ok: true, user: { id: "blocked-cookie-user" } });
  try {
    await assert.rejects(authenticate({ mode: "login", email: "fixture@example.test", password: "fixture" }),
      error => error instanceof ApiError && error.status === 401 && /сессию/.test(error.message));
  } finally { globalThis.fetch = original; }
});

test("unusable session responses stop mutations before they reach the API", async () => {
  const original = globalThis.fetch;
  try {
    for (const body of ["<html>SPA</html>", "null", "{}", '{"user":{"id":"fixture"},"csrfToken":null}']) {
      let mutations = 0;
      globalThis.fetch = async (url) => {
        if (!String(url).endsWith("/me")) mutations++;
        return new Response(body);
      };
      await assert.rejects(createBooking({ name: "Fixture", phone: "+992000000010" }), error => error instanceof ApiError && error.status === 502);
      assert.equal(mutations, 0);
    }
  } finally { globalThis.fetch = original; }
});

test("logout restores the current CSRF token and sends an empty JSON object", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/me")) return Response.json({ user: { id: "logout-fixture" }, csrfToken: "logout-csrf" });
    assert.equal(String(url), "/api/auth/logout");
    assert.equal(new Headers(init?.headers).get("X-CSRF-Token"), "logout-csrf");
    assert.equal(init?.body, "{}");
    return Response.json({ ok: true });
  };
  try { await logout(); } finally { globalThis.fetch = original; }
});

test("network failures show a useful error without exposing upstream details", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError("private infrastructure details"); };
  try {
    await assert.rejects(authenticate({ mode: "login", email: "fixture@example.test", password: "fixture" }),
      error => error instanceof ApiError && error.status === 0 && /соединение/.test(error.message) && !error.message.includes("private"));
  } finally { globalThis.fetch = original; }
});

test("concurrent reads share one request and failed content can be requested again", async () => {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return requests === 1
      ? Response.json({ error: "Offline" }, { status: 503 })
      : Response.json({ data: [{ id: "fixture" }] });
  };
  try {
    const results = await Promise.allSettled([getContent("doctors"), getContent("doctors")]);
    assert.deepEqual(results.map(result => result.status), ["rejected", "rejected"]);
    assert.equal(requests, 1);
    assert.deepEqual(await getContent("doctors"), [{ id: "fixture" }]);
    assert.equal(requests, 2);
  } finally { globalThis.fetch = original; }
});

test("parallel submissions share the first session check and send one mutation", async () => {
  const original = globalThis.fetch;
  const payload = { name: "Parallel fixture", phone: "+992000000011" };
  let sessions = 0, posts = 0;
  globalThis.fetch = async url => {
    if (String(url).endsWith("/me")) {
      sessions++;
      await new Promise(resolve => setTimeout(resolve, 20));
      return Response.json({ user: null, csrfToken: null });
    }
    posts++;
    return Response.json({ ok: true, id: "parallel-fixture" });
  };
  try {
    await Promise.all([createBooking(payload), createBooking(payload)]);
    assert.equal(sessions, 1);
    assert.equal(posts, 1);
  } finally { globalThis.fetch = original; }
});

test("a rate limit on retry preserves the pending key after an uncertain write", async () => {
  const original = globalThis.fetch;
  const payload = { name: "Limited fixture", phone: "+992000000012" };
  const keys: string[] = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/me")) return Response.json({ user: null, csrfToken: null });
    keys.push(new Headers(init?.headers).get("Idempotency-Key")!);
    if (keys.length === 1) throw new TypeError("lost response");
    if (keys.length === 2) return Response.json({ code: "RATE_LIMITED" }, { status: 429 });
    return Response.json({ ok: true, id: "limited-fixture" });
  };
  try {
    await assert.rejects(createBooking(payload));
    await assert.rejects(createBooking(payload), error => error instanceof ApiError && error.status === 429);
    await createBooking(payload);
    assert.equal(keys.length, 3);
    assert.equal(new Set(keys).size, 1);
  } finally { globalThis.fetch = original; }
});
