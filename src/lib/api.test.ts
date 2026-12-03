import assert from "node:assert/strict";
import test from "node:test";
import { createBooking, createTourismConsultation, getContent, loadContent, ApiError } from "./api";

test("both public forms submit one JSON POST without a session request or cookies", async () => {
  const original = globalThis.fetch;
  const requests: { path: string; init?: RequestInit }[] = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ path: String(url), init });
    return Response.json({ ok: true, id: "receipt-test" }, { status: 201 });
  };
  try {
    await createBooking({ name: "Patient", phone: "+992000000000" });
    await createTourismConsultation({
      name: "Patient", phone: "+992000000000", email: "fixture@example.org",
      country: "Fixture", service: "therapy",
    });
    assert.deepEqual(requests.map(({ path }) => path), ["/api/bookings", "/api/tourism-consultations"]);
    for (const { init } of requests) {
      const headers = new Headers(init?.headers);
      assert.equal(init?.method, "POST");
      assert.equal(init?.credentials, "omit");
      assert.equal(headers.get("Content-Type"), "application/json");
      assert.ok(headers.get("Idempotency-Key"));
      assert.equal(headers.get("X-CSRF-Token"), null);
    }
  } finally { globalThis.fetch = original; }
});

test("browser client reports backend validation errors", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({ error: "Проверьте заполненные поля", code: "VALIDATION_ERROR" }, { status: 400 });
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
  globalThis.fetch = async (_url, init) => {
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
      globalThis.fetch = async () => response;
      await assert.rejects(createBooking({ name: "Invalid response", phone: "+992000000002" }), error => error instanceof ApiError && error.status === 502);
    }
  } finally { globalThis.fetch = original; }
});

test("network failures show a useful error without exposing upstream details", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError("private infrastructure details"); };
  try {
    await assert.rejects(createBooking({ name: "Network fixture", phone: "+992000000010" }),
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

test("parallel submissions send a single POST", async () => {
  const original = globalThis.fetch;
  const payload = { name: "Parallel fixture", phone: "+992000000011" };
  let posts = 0;
  globalThis.fetch = async () => {
    await new Promise(resolve => setTimeout(resolve, 20));
    posts++;
    return Response.json({ ok: true, id: "parallel-fixture" });
  };
  try {
    await Promise.all([createBooking(payload), createBooking(payload)]);
    assert.equal(posts, 1);
  } finally { globalThis.fetch = original; }
});

test("a rate limit on retry preserves the pending key after an uncertain write", async () => {
  const original = globalThis.fetch;
  const payload = { name: "Limited fixture", phone: "+992000000012" };
  const keys: string[] = [];
  globalThis.fetch = async (_url, init) => {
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
