import assert from "node:assert/strict";
import test, { afterEach, beforeEach, type TestContext } from "node:test";
import {
  applicationAttemptStatus, createBooking, createTourismConsultation,
  discardApplicationAttempt, getContent, loadContent, ApiError,
} from "./api";

const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { dispatchEvent: () => true, sessionStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    } },
  });
  discardApplicationAttempt("booking");
  discardApplicationAttempt("tourism_consultation");
});
afterEach(() => Reflect.deleteProperty(globalThis, "window"));

const receipt = { ok: true, id: "0123456789abcdef01234567", status: "new", delivery: "pending_configuration" };
const accepted = () => Response.json(receipt, { status: 201 });
const serverTime = new Date("2028-02-28T12:00:00Z");
const fixture = { name: "Fixture", phone: "+992000000001" };

function mockApplications(t: TestContext, respond: (index: number) => Response | Promise<Response>) {
  const posts: { path: string; init: RequestInit; key: string }[] = [];
  t.mock.method(globalThis, "fetch", async (url: RequestInfo | URL, init: RequestInit = {}) => {
    if (init.method === "HEAD" && String(url) === "/api/health/live")
      return new Response(null, { headers: { Date: serverTime.toUTCString() } });
    posts.push({ path: String(url), init, key: new Headers(init.headers).get("Idempotency-Key") ?? "" });
    return respond(posts.length);
  });
  return posts;
}

test("both forms send one JSON POST without a session request or cookies", async t => {
  const posts = mockApplications(t, accepted);
  await createBooking(fixture);
  await createTourismConsultation({
    ...fixture, email: "fixture@example.org", country: "Fixture", service: "therapy",
  });
  assert.deepEqual(posts.map(({ path }) => path), ["/api/bookings", "/api/tourism-consultations"]);
  for (const { init, key } of posts) {
    const headers = new Headers(init.headers);
    assert.equal(init.method, "POST");
    assert.equal(init.credentials, "omit");
    assert.equal(headers.get("Content-Type"), "application/json");
    assert.ok(key);
    assert.equal(headers.get("X-CSRF-Token"), null);
  }
});

test("browser client reports backend validation errors", async t => {
  mockApplications(t, () => Response.json({ code: "VALIDATION_ERROR" }, { status: 400 }));
  await assert.rejects(createBooking({ ...fixture, phone: "bad" }), { status: 400 });
  assert.equal(storage.size, 0);
});

test("API requests have bounded cancellation and reject redirects without reviving failed content", async t => {
  let options: RequestInit | undefined;
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    options = init;
    throw new DOMException("private upstream failure", "TimeoutError");
  });
  assert.deepEqual(await loadContent("doctors"), []);
  assert.equal(options?.redirect, "error");
  assert.ok(options?.signal instanceof AbortSignal);
});

test("uncertain submissions reuse their key; confirmed success starts a new submission", async t => {
  const posts = mockApplications(t, index => {
    if (index === 1) throw new TypeError("connection lost after commit");
    return accepted();
  });
  await assert.rejects(createBooking(fixture), { status: 0 });
  await createBooking({ phone: fixture.phone, name: fixture.name });
  assert.equal(posts[0].key, posts[1].key);
  await createBooking(fixture);
  assert.notEqual(posts[1].key, posts[2].key);
});

test("only a valid 201 receipt clears an uncertain attempt", async t => {
  const invalid = [
    new Response("<html>SPA</html>"), new Response("{", { status: 201 }),
    Response.json(receipt), Response.json({ ok: true }, { status: 201 }),
    Response.json({ ...receipt, ok: false }, { status: 201 }),
    Response.json({ ...receipt, id: "unrelated-fixture" }, { status: 201 }),
  ];
  const posts = mockApplications(t, index => invalid[index - 1] ?? accepted());
  for (const _response of invalid) {
    await assert.rejects(createBooking(fixture), { status: 502 });
    assert.equal(applicationAttemptStatus("booking"), "retry");
    assert.equal(storage.size, 1);
  }
  await createBooking(fixture, true);
  assert.equal(posts.length, invalid.length + 1);
  assert.equal(new Set(posts.map(post => post.key)).size, 1);
  assert.equal(storage.size, 0);
});

test("network failures show a useful error without exposing upstream details", async t => {
  mockApplications(t, () => { throw new TypeError("private infrastructure details"); });
  await assert.rejects(createBooking(fixture),
    error => error instanceof ApiError && error.status === 0 && /соединение/.test(error.message) && !error.message.includes("private"));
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

test("parallel submissions send a single POST", async t => {
  const posts = mockApplications(t, accepted);
  await Promise.all([createBooking(fixture), createBooking(fixture)]);
  assert.equal(posts.length, 1);
});

test("reload requires explicit retry and persists only versioned attempt metadata", async t => {
  let snapshot: string[] = [];
  const posts = mockApplications(t, index => {
    if (index === 1) {
      snapshot = [...storage.values()];
      throw new TypeError("receipt lost");
    }
    return accepted();
  });
  const payload = { ...fixture, service: "Private service", preferredDate: "2028-02-29" };
  await assert.rejects(createBooking(payload), { status: 0 });
  assert.equal(snapshot.length, 1);
  assert.deepEqual(JSON.parse(snapshot[0]), {
    key: posts[0].key, kind: "booking", startedAt: serverTime.getTime(), version: 1,
  });
  const moduleUrl = "./api.ts?reload";
  const reloaded: typeof import("./api") = await import(moduleUrl);
  assert.equal(reloaded.applicationAttemptStatus("booking"), "retry");
  await assert.rejects(reloaded.createBooking(payload), { status: 409 });
  assert.equal(posts.length, 1);
  await reloaded.createBooking(payload, true);
  assert.equal(posts[0].key, posts[1].key);
  assert.equal(storage.size, 0);
});

test("changed data, rate limits and invalid retries preserve an uncertain attempt", async t => {
  const posts = mockApplications(t, index => {
    if (index === 1) throw new DOMException("connection timed out", "TimeoutError");
    if (index === 2) return Response.json({ code: "RATE_LIMITED" }, { status: 429 });
    if (index === 3) return Response.json({ code: "VALIDATION_ERROR" }, { status: 400 });
    if (index === 4) return Response.json({ code: "IDEMPOTENCY_CONFLICT" }, { status: 409 });
    return accepted();
  });
  await assert.rejects(createBooking(fixture), { status: 0 });
  const pending = [...storage.entries()];
  await assert.rejects(createBooking({ ...fixture, name: "Edited" }, true), { code: "IDEMPOTENCY_CONFLICT" });
  assert.equal(posts.length, 1);
  for (const code of ["RATE_LIMITED", "VALIDATION_ERROR", "IDEMPOTENCY_CONFLICT"])
    await assert.rejects(createBooking(fixture, true), { code });
  assert.deepEqual([...storage.entries()], pending);
  assert.equal(new Set(posts.map(post => post.key)).size, 1);
  discardApplicationAttempt("booking");
  assert.equal(storage.size, 0);
  await createBooking({ ...fixture, name: "New" });
  assert.notEqual(posts[0].key, posts[4].key);
});

test("server time sets the key and determines expiry across client clock jumps", async t => {
  const clock = t.mock.method(Date, "now", () => Date.parse("1999-01-01"));
  const posts = mockApplications(t, index => {
    if (index === 1) throw new TypeError("lost response");
    return Response.json({ code: "IDEMPOTENCY_EXPIRED" }, { status: 409 });
  });
  await assert.rejects(createBooking(fixture), { status: 0 });
  assert.ok(posts[0].key.startsWith(`fd1_${serverTime.getTime()}_`));
  clock.mock.mockImplementation(() => Date.parse("2099-01-01"));
  assert.equal(applicationAttemptStatus("booking"), "retry");
  await assert.rejects(createBooking(fixture, true), { code: "IDEMPOTENCY_EXPIRED" });
  assert.equal(applicationAttemptStatus("booking"), "expired");
  assert.equal(posts[0].key, posts[1].key);
  assert.equal(storage.size, 1);
});

test("failure to read server time leaves date validation to the booking API", async t => {
  const methods: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init?: RequestInit) => {
    methods.push(init?.method ?? "GET");
    if (init?.method === "HEAD") throw new TypeError("clock unavailable");
    return Response.json({ code: "VISIT_DATE_IN_PAST" }, { status: 400 });
  });
  await assert.rejects(createBooking({ ...fixture, preferredDate: "2000-01-01" }), { code: "VISIT_DATE_IN_PAST" });
  assert.deepEqual(methods, ["HEAD", "POST"]);
  assert.equal(storage.size, 0);
});

for (const failure of ["offline", "missing", "invalid"]) {
  test(`server time ${failure}: a skewed device cannot date the first key or change it on reload`, async t => {
    const clock = t.mock.method(Date, "now", () => Date.parse("2099-01-01"));
    const keys: string[] = [];
    t.mock.method(globalThis, "fetch", async (_url: RequestInfo | URL, init: RequestInit = {}) => {
      if (init.method === "HEAD") {
        if (failure === "offline") throw new TypeError("clock unavailable");
        return new Response(null, failure === "missing" ? {} : { headers: { Date: "invalid" } });
      }
      keys.push(new Headers(init.headers).get("Idempotency-Key") ?? "");
      if (keys.length === 1) throw new TypeError("receipt lost");
      return accepted();
    });
    const payload = { ...fixture, preferredDate: "2028-02-29" };
    await assert.rejects(createBooking(payload), { status: 0 });
    assert.match(keys[0], /^fd0_[a-f0-9]{32}$/);
    assert.deepEqual(JSON.parse([...storage.values()][0]), {
      version: 1, kind: "booking", key: keys[0], startedAt: null,
    });
    clock.mock.mockImplementation(() => Date.parse("1999-01-01"));
    const reloaded: typeof import("./api") = await import(`./api.ts?clockless-${failure}`);
    assert.equal(reloaded.applicationAttemptStatus("booking"), "retry");
    await reloaded.createBooking(payload, true);
    assert.deepEqual(keys, [keys[0], keys[0]]);
    assert.equal(storage.size, 0);
  });
}

for (const failure of ["SecurityError", "QuotaExceededError", "clear during POST", "clear after POST"]) {
  test(`${failure} keeps the original key in memory for retry`, async t => {
    if (failure === "SecurityError") {
      t.mock.method(window.sessionStorage, "getItem", () => { throw new DOMException("access", failure); });
      t.mock.method(window.sessionStorage, "setItem", () => { throw new DOMException("access", failure); });
      assert.equal(applicationAttemptStatus("booking"), "memory");
    }
    if (failure === "QuotaExceededError")
      t.mock.method(window.sessionStorage, "setItem", () => { throw new DOMException("quota", failure); });
    let sendingStatus: string | undefined;
    const posts = mockApplications(t, index => {
      if (index === 1) {
        sendingStatus = applicationAttemptStatus("booking");
        if (failure === "clear during POST") storage.clear();
        throw new TypeError("receipt lost");
      }
      return accepted();
    });
    await assert.rejects(createBooking(fixture), { status: 0 });
    assert.equal(sendingStatus, failure.endsWith("Error") ? "sending-memory" : "sending");
    if (failure === "clear after POST") storage.clear();
    assert.equal(storage.size, 0);
    assert.equal(applicationAttemptStatus("booking"), "retry-memory");
    await createBooking(fixture, true);
    assert.equal(posts.length, 2);
    assert.ok(posts[0].key);
    assert.equal(posts[0].key, posts[1].key);
    assert.equal(applicationAttemptStatus("booking"), failure === "SecurityError" ? "memory" : "none");
  });
}

test("corrupt metadata needs explicit reset and a failed removal cannot revive a confirmed attempt", async t => {
  const posts = mockApplications(t, accepted);
  storage.set("familydent:application:booking", "{");
  assert.equal(applicationAttemptStatus("booking"), "unavailable");
  await assert.rejects(createBooking(fixture), { code: "ATTEMPT_STORAGE_UNAVAILABLE" });
  assert.equal(posts.length, 0);
  t.mock.method(window.sessionStorage, "removeItem", () => { throw new DOMException("access", "SecurityError"); });
  discardApplicationAttempt("booking");
  await createBooking(fixture);
  assert.equal(applicationAttemptStatus("booking"), "none");
  await createBooking(fixture);
  assert.equal(posts.length, 2);
  assert.notEqual(posts[0].key, posts[1].key);
});
