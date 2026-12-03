import assert from "node:assert/strict";
import test from "node:test";
import { readinessProbe } from "../src/lib/readiness.js";

test("readiness coalesces concurrent pings and caches both healthy and failed results", async () => {
  let calls = 0;
  let finish!: () => void;
  const probe = readinessProbe(() => { calls++; return new Promise<void>(resolve => { finish = resolve; }); });
  const checks = Array.from({ length: 50 }, () => probe());
  await Promise.resolve();
  assert.equal(calls, 1); finish();
  assert.ok((await Promise.all(checks)).every(Boolean));
  assert.equal(await probe(), true); assert.equal(calls, 1);
  let failures = 0;
  const down = readinessProbe(async () => { failures++; throw new Error("private driver error"); });
  assert.deepEqual(await Promise.all([down(), down(), down()]), [false, false, false]);
  assert.equal(await down(), false); assert.equal(failures, 1);
});
test("an expired readiness result can recover without restarting the process", async () => {
  let fail = true;
  const probe = readinessProbe(async () => { if (fail) throw new Error("offline"); }, 0);
  assert.equal(await probe(), false); fail = false; assert.equal(await probe(), true);
});
