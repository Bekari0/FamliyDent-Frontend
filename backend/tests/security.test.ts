import assert from "node:assert/strict";
import test from "node:test";
import { MongoClient } from "mongodb";
import mongoose from "mongoose";
import { connectDatabase } from "../src/database/connection.js";
import { readConfig, integrationUrl } from "../src/config/env.js";
import {
  signBotBody,
  verifyBotSignature,
} from "../src/modules/bot/signature.js";
import { boundedJson } from "../src/lib/http-client.js";
import { isDatabaseUnavailable } from "../src/lib/errors.js";
import { isPublicMediaUrl } from "../src/lib/media-url.js";

const env = {
  MONGODB_URI: "mongodb://127.0.0.1:27017",
  SESSION_SECRET: "s".repeat(48),
};

test("production configuration rejects unsafe origins, database names and proxy settings", () => {
  assert.throws(() => readConfig({ ...env, NODE_ENV: "production" }), /HTTPS/);
  assert.throws(
    () => readConfig({ ...env, MONGODB_DATABASE: "FamilyDent" }),
    /MONGODB_DATABASE/,
  );
  assert.throws(() => readConfig({ ...env, APP_ORIGINS: "*" }), /APP_ORIGINS/);
  assert.throws(
    () => readConfig({ ...env, TRUST_PROXY: "true" }),
    /TRUST_PROXY/,
  );
  assert.equal(
    readConfig({
      ...env,
      NODE_ENV: "production",
      APP_ORIGINS: "https://clinic.example",
    }).NODE_ENV,
    "production",
  );
});

test("proxy trust accepts only valid IPs and CIDRs", () => {
  for (const proxy of [
    "172.30.0.2/99",
    "untrusted.example",
    "false",
    "127.0.0.1/",
    "0.0.0.0/0",
    "::/0",
    "192.0.2.1/0",
  ]) {
    assert.throws(
      () => readConfig({ ...env, TRUST_PROXY: proxy }),
      /TRUST_PROXY/,
    );
  }
  assert.equal(
    readConfig({ ...env, TRUST_PROXY: "172.30.0.2/32,::1/128" }).TRUST_PROXY,
    "172.30.0.2/32,::1/128",
  );
});

test("integration endpoints must be fixed HTTPS URLs without embedded secrets", () => {
  for (const url of [
    "http://example.org",
    "https://user:pass@example.org",
    "https://example.org?token=secret",
    "file:///tmp/key",
  ])
    assert.throws(() => integrationUrl(url, false));
  assert.equal(
    integrationUrl("http://127.0.0.1:11434", true).protocol,
    "http:",
  );
  assert.throws(
    () =>
      readConfig({
        ...env,
        BOT_ENABLED: "true",
        BOT_API_URL: "https://bot.example",
        BOT_SIGNING_SECRET: "a".repeat(32),
        BOT_WEBHOOK_SECRET: "a".repeat(32),
      }),
    /different secrets/,
  );
});

test("production bot requires HTTPS and an explicit backlog cutoff", () => {
  const prodBot = {
    ...env, NODE_ENV: "production", APP_ORIGINS: "https://clinic.example",
    BOT_ENABLED: "true", BOT_SIGNING_SECRET: "a".repeat(32),
    BOT_WEBHOOK_SECRET: "b".repeat(32), INTEGRATIONS_ALLOW_HTTP: "true",
  };
  assert.throws(() => readConfig({ ...prodBot, BOT_API_URL: "http://bot.example" }), /HTTPS/);
  const secure = { ...prodBot, BOT_API_URL: "https://bot.example" };
  assert.throws(() => readConfig(secure), /BOT_DELIVERY_NOT_BEFORE/);
  assert.throws(() => readConfig({ ...secure, BOT_DELIVERY_NOT_BEFORE: "2999-01-01T00:00:00Z" }), /BOT_DELIVERY_NOT_BEFORE/);
  const cutoff = "2026-01-01T00:00:00.000Z";
  assert.equal(readConfig({ ...secure, BOT_DELIVERY_NOT_BEFORE: cutoff }).botDeliveryNotBefore?.toISOString(), cutoff);
});

test("bot signature authenticates exact bytes and rejects expired or forged messages", () => {
  const secret = "s".repeat(32),
    body = Buffer.from('{"ok":true}'),
    timestamp = String(Math.floor(Date.now() / 1000));
  const signature = signBotBody(secret, timestamp, body);
  assert.doesNotThrow(() =>
    verifyBotSignature(secret, timestamp, signature, body),
  );
  assert.throws(() =>
    verifyBotSignature(
      secret,
      timestamp,
      signature,
      Buffer.from('{"ok":false}'),
    ),
  );
  assert.throws(() =>
    verifyBotSignature(
      secret,
      timestamp,
      signature,
      body,
      Date.now() + 301_000,
    ),
  );
  assert.throws(() => verifyBotSignature(secret, undefined, signature, body));
});

test("public media URLs cannot disclose embedded credentials", () => {
  assert.equal(
    isPublicMediaUrl("https://cdn.example/image.webp?width=800"),
    true,
  );
  for (const value of [
    "https://user:password@cdn.example/image.webp",
    "http://cdn.example/a.webp",
    "javascript:alert(1)",
    "invalid",
    null,
  ])
    assert.equal(isPublicMediaUrl(value), false);
});

test("upstream responses cannot allocate an unbounded JSON payload", async () => {
  await assert.rejects(
    boundedJson(new Response('"' + "a".repeat(100) + '"'), 16),
  );
});

test("cross-site cookies are opt-in and require production HTTPS", () => {
  assert.equal(readConfig(env).SESSION_SAME_SITE, "lax");
  assert.throws(() => readConfig({ ...env, SESSION_SAME_SITE: "none" }), /SESSION_SAME_SITE/);
  assert.equal(readConfig({ ...env, NODE_ENV: "production", APP_ORIGINS: "https://frontend.example", SESSION_SAME_SITE: "none" }).SESSION_SAME_SITE, "none");
});

test("production requires authenticated TLS for MongoDB with both URI schemes", async t => {
  const production = { ...env, NODE_ENV: "production", APP_ORIGINS: "https://frontend.example" };
  const connect = t.mock.method(mongoose, "createConnection", (uri: string, settings: mongoose.ConnectOptions) => {
    const { tls, rejectUnauthorized, checkServerIdentity } = new MongoClient(uri, {
      tls: settings.tls,
      rejectUnauthorized: settings.rejectUnauthorized,
    }).options;
    assert.equal(tls, true);
    assert.equal(rejectUnauthorized, true);
    assert.equal(checkServerIdentity, undefined);
    return { asPromise: async () => ({}) };
  });
  for (const scheme of ["mongodb", "mongodb+srv"]) {
    const uri = scheme + "://example.invalid/";
    for (const option of ["tls=false", "ssl=false", "tlsInsecure=true", "tlsAllowInvalidCertificates=true", "tlsAllowInvalidHostnames=true"])
      assert.throws(() => readConfig({ ...production, MONGODB_URI: uri + "?" + option }), /TLS/);
    const config = readConfig({ ...production, MONGODB_URI: uri + "?retryWrites=true" });
    assert.equal(config.MONGODB_URI, uri + "?retryWrites=true");
    await connectDatabase(config);
  }
  assert.equal(connect.mock.callCount(), 2);
});

test("database transport errors are classified without exposing raw driver messages", () => {
  const error = new Error("private connection details"); error.name = "MongoServerSelectionError";
  assert.equal(isDatabaseUnavailable(error), true);
  assert.equal(isDatabaseUnavailable(new Error("unrelated")), false);
});
