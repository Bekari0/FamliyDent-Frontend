import assert from "node:assert/strict";
import { randomUUID, randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, beforeEach, describe, test } from "node:test";
import request from "supertest";
import pino from "pino";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { readConfig, type AppConfig } from "../src/config/env.js";
import {
  connectDatabase,
  verifyReadiness,
} from "../src/database/connection.js";
import {
  collectionDefinitions,
  setupDatabase,
} from "../src/database/schema.js";
import { createApp } from "../src/app.js";
import { createModels, type Models } from "../src/models/index.js";
import { deliverNext } from "../src/modules/bot/worker.js";
import { signBotBody } from "../src/modules/bot/signature.js";
import { createApplicationRecord } from "../src/modules/applications/service.js";
import { hashPassword } from "../src/modules/auth/password.js";
import { sha256 } from "../src/lib/crypto.js";
import { applyMediaPlan, prepareMediaPlan, rollbackMediaPlan } from "../scripts/lib/media-migration.js";
import { servicesData } from "../scripts/seeds/services.js";
import { applicationAttemptWindowMs } from "@familydent/contracts/applications";

const origin = "http://localhost:3000";
const booking = {
  name: "Test patient",
  phone: "+992 000 000000",
  service: "Consultation",
};
const tourism = { ...booking, email: "patient@example.org", country: "TJ", telegram: "@example" };
const browserKey = (now: Date) => `fd1_${now.getTime()}_${randomBytes(16).toString("hex")}`;
let mongo: MongoMemoryReplSet,
  connection: Connection,
  config: AppConfig,
  models: Models;
const botConfig = () => ({
  ...config,
  BOT_ENABLED: true,
  BOT_API_URL: "https://bot.example/applications",
  BOT_SIGNING_SECRET: "s".repeat(48),
  BOT_WEBHOOK_SECRET: "w".repeat(48),
});

describe(
  "backend with a real isolated MongoDB replica set",
  { timeout: 240_000 },
  () => {
    before(async () => {
      mongo = await MongoMemoryReplSet.create({
        binary: { version: "8.0.17" },
        instanceOpts: [{ args: ["--setParameter", "ttlMonitorSleepSecs=1"] }],
        replSet: { count: 1, storageEngine: "wiredTiger" },
      });
      config = readConfig({
        NODE_ENV: "test",
        MONGODB_URI: mongo.getUri(),
        MONGODB_DATABASE: "familydent_web_test",
        SESSION_SECRET: "test-secret-".repeat(5),
        LOG_LEVEL: "silent",
      });
      connection = await connectDatabase(config);
      await setupDatabase(connection.db!);
      await connection
        .db!.collection<{ _id: string; completedAt: Date }>("schema_migrations")
        .insertOne({ _id: "003_bootstrap_content", completedAt: new Date() });
      await verifyReadiness(connection);
      models = createModels(connection);
    });
    after(async () => {
      await connection?.close();
      await mongo?.stop();
    });
    beforeEach(async () => {
      for (const definition of collectionDefinitions()) {
        if (definition.name !== "schema_migrations")
          await models[definition.name].deleteMany({});
      }
    });

    async function createUser(role: "customer" | "staff" | "admin") {
      return models.users.create({
        name: "Fixture user",
        email: `${randomUUID()}@example.org`,
        ...await hashPassword("a strong password 123"),
        role,
        status: "active",
      });
    }

    async function login(role: "staff" | "admin" = "staff", settings = config) {
      const app = createApp({ config: settings, connection }).app;
      const agent = request.agent(app);
      const user = await createUser(role);
      const response = await agent
        .post("/api/auth/login")
        .set("Origin", settings.origins[0])
        .send({ email: user.email, password: "a strong password 123" })
        .expect(200);
      return {
        app,
        agent,
        csrf: response.body.csrfToken as string,
        userId: response.body.user.id as string,
        cookie: response.headers["set-cookie"],
      };
    }

    test("private API rejects plaintext before processing forms, but allows the TLS proxy and local health probe", async () => {
      const configForProxy = (trusted: string) => ({
        ...config, TRUST_PROXY: trusted, REQUIRE_HTTPS_FOR_PRIVATE_API: true,
      });
      const untrustedPeer = createApp({ config: configForProxy("192.0.2.10/32"), connection }).app;
      const trustedPeer = createApp({ config: configForProxy("127.0.0.1/32,::1/128"), connection }).app;
      const denied = await request(untrustedPeer).post("/api/bookings").set("Origin", origin).send(booking).expect(403);
      assert.equal(denied.body.code, "HTTPS_REQUIRED");
      assert.equal(denied.headers["cache-control"], "no-store");
      await request(trustedPeer).get("/api/health/live").expect(200);
      await request(trustedPeer).post("/api/bookings").set("Origin", origin).set("X-Forwarded-Proto", "https").send(booking).expect(201);
    });

    test("staff booking reads use a public-to-staff allowlist and audit the actor", async () => {
      const created = await createApplicationRecord(connection, models, "booking", booking, config.SESSION_SECRET);
      await models.bookings.updateOne({ _id: created.id }, { $set: { botLastOccurredAt: new Date() } });
      const { agent, userId } = await login("staff");
      const result = await agent.get("/api/admin/applications").expect(200);
      assert.equal(result.body.data[0].phone, booking.phone);
      assert.equal("botLastOccurredAt" in result.body.data[0], false);
      const audit = await models.audit_logs.findOne({ action: "applications.list" }).lean();
      assert.equal(String(audit?.actorId), userId);
      assert.equal(audit?.entity, "bookings");
    });

    test("media dry-run, atomic apply and rollback preserve IDs and reject concurrent edits", async () => {
      const db = connection.db!;
      const now = new Date();
      const original = { localPath: "/images/existing.jpg", cloudUrl: null, status: "pending_upload", createdAt: now, updatedAt: now, references: [] };
      const inserted = await db.collection("media_assets").insertOne(original);
      const probe = async (url: string) => ({ url, ok: true, status: 200, contentType: "image/webp", bytes: 42, sha256: "b".repeat(64), rangeSupported: false, checkedAt: new Date().toISOString() });
      const plan = await prepareMediaPlan(db, { "/images/existing.jpg": "clinics/existing.webp", "/images/new.jpg": "clinics/new.webp" }, "https://cdn.example", probe);
      assert.equal(plan.changes.length, 2);
      assert.equal(await db.collection("media_assets").countDocuments(), 1, "dry-run never writes");
      const appliedAt = new Date();
      await applyMediaPlan(db, plan, config.MONGODB_DATABASE, plan.hash, appliedAt, probe);
      assert.equal(await db.collection("media_assets").countDocuments(), 2);
      const mapped = await db.collection("media_assets").findOne({ _id: inserted.insertedId });
      assert.equal(mapped?.cloudUrl, "https://cdn.example/clinics/existing.webp");
      const receipt = { planHash: plan.hash, database: config.MONGODB_DATABASE, appliedAt };
      await db.collection("media_assets").updateOne({ _id: inserted.insertedId }, { $set: { cloudUrl: "https://cdn.example/editor.webp" } });
      await assert.rejects(rollbackMediaPlan(db, plan, receipt, config.MONGODB_DATABASE, plan.hash), /post-migration/);
      assert.equal(await db.collection("media_assets").countDocuments(), 2, "failed rollback is atomic");
      await db.collection("media_assets").updateOne({ _id: inserted.insertedId }, { $set: { cloudUrl: "https://cdn.example/clinics/existing.webp" } });
      await rollbackMediaPlan(db, plan, receipt, config.MONGODB_DATABASE, plan.hash);
      assert.equal(await db.collection("media_assets").countDocuments(), 1);
      const restored = await db.collection("media_assets").findOne({ _id: inserted.insertedId });
      assert.deepEqual(restored, { _id: inserted.insertedId, ...original });
      await db.collection("media_assets").updateOne({ _id: inserted.insertedId }, { $set: { updatedAt: new Date(now.getTime() + 10_000) } });
      await assert.rejects(applyMediaPlan(db, plan, config.MONGODB_DATABASE, plan.hash, new Date(), probe), /changed since dry-run/);
      assert.equal(await db.collection("media_assets").countDocuments(), 1);
    });

    for (const existingReady of [false, true]) {
    test(`media relink splits shared diagnostics and restores ${existingReady ? "ready" : "pending"} mappings`, async () => {
      const source = "/images/services/DSC08274.webp", destination = "/images/services/comprehensive-diagnostics.webp";
      const service = await models.services.create({ ...servicesData.find(s => s.slug === "comprehensive-diagnostics")!, image: source, sortOrder: 1, publicationStatus: "published" });
      const reference = { collection: "services", documentId: service.id, field: "image" };
      const date = new Date();
      await connection.db!.collection("media_assets").insertOne({ localPath: source, cloudUrl: existingReady ? "https://cdn.example/services/diagnostics.webp" : null, status: existingReady ? "ready" : "pending_upload", references: [reference], createdAt: date, updatedAt: date });
      if (existingReady) await connection.db!.collection("media_assets").insertOne({ localPath: destination, cloudUrl: "https://cdn.example/services/complex.webp", status: "ready", references: [], createdAt: date, updatedAt: date });
      const probe = async (url: string) => ({ url, ok: true, status: 200, contentType: "image/webp", bytes: 42, sha256: "c".repeat(64), rangeSupported: false, checkedAt: new Date().toISOString() });
      const plan = await prepareMediaPlan(connection.db!, { [source]: "services/diagnostics.webp", [destination]: "services/complex.webp" }, "https://cdn.example", probe);
      assert.equal(plan.contentChanges?.length, 1);
      const appliedAt = new Date();
      await applyMediaPlan(connection.db!, plan, config.MONGODB_DATABASE, plan.hash, appliedAt, probe);
      const updated = await models.services.findById(service._id).lean();
      assert.equal(updated!.image, destination); assert.equal(updated!.title, service.title); assert.equal(updated!.slug, service.slug);
      assert.deepEqual((await connection.db!.collection("media_assets").findOne({ localPath: source }))!.references, []);
      assert.deepEqual((await connection.db!.collection("media_assets").findOne({ localPath: destination }))!.references, [reference]);
      assert.equal((await prepareMediaPlan(connection.db!, { [source]: "services/diagnostics.webp", [destination]: "services/complex.webp" }, "https://cdn.example", probe)).changes.length, 0, "completed mappings are idempotent");
      const rebased = createApp({ connection, config: { ...config, MEDIA_BASE_URL: "https://next-cdn.example", mediaLegacyOrigins: ["https://cdn.example"] } }).app;
      const response = await request(rebased).get("/api/content/services").expect(200);
      assert.equal(response.body.data[0].image, "https://next-cdn.example/services/complex.webp");
      assert.equal(response.body.mediaFallbacks["https://next-cdn.example/services/complex.webp"], "/fallback/services/complex.webp");
      await rollbackMediaPlan(connection.db!, plan, { planHash: plan.hash, database: config.MONGODB_DATABASE, appliedAt }, config.MONGODB_DATABASE, plan.hash);
      assert.equal((await models.services.findById(service._id).lean())!.image, source);
      assert.deepEqual((await connection.db!.collection("media_assets").findOne({ localPath: source }))!.references, [reference]);
      assert.equal(await connection.db!.collection("media_assets").countDocuments(), existingReady ? 2 : 1);
    });
    }

    test("media rollback preserves an originally absent references field", async () => {
      const db = connection.db!, now = new Date();
      const original = { localPath: "/images/no-references.jpg", cloudUrl: null, status: "pending_upload", createdAt: now, updatedAt: now };
      const inserted = await db.collection("media_assets").insertOne(original);
      const probe = async (url: string) => ({ url, ok: true, status: 200, contentType: "image/webp", bytes: 42, sha256: "d".repeat(64), rangeSupported: false, checkedAt: now.toISOString() });
      const plan = await prepareMediaPlan(db, { [original.localPath]: "clinics/no-references.webp" }, "https://cdn.example", probe);
      const appliedAt = new Date();
      await applyMediaPlan(db, plan, config.MONGODB_DATABASE, plan.hash, appliedAt, probe);
      await rollbackMediaPlan(db, plan, { planHash: plan.hash, database: config.MONGODB_DATABASE, appliedAt }, config.MONGODB_DATABASE, plan.hash);
      assert.deepEqual(await db.collection("media_assets").findOne({ _id: inserted.insertedId }), { _id: inserted.insertedId, ...original });
    });

    test("removed patient and AI routes return 404 and legacy customer sessions cannot authenticate", async () => {
      const app = createApp({ config, connection }).app;
      const customer = await createUser("customer");
      const token = randomBytes(32).toString("base64url");
      await models.sessions.create({
        tokenHash: sha256(token), userId: customer._id, version: 0,
        createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000),
      });
      const cookie = `fd_session=${token}`;
      const credentials = { email: customer.email, password: "a strong password 123" };
      await request(app).post("/api/auth/register").send({ name: "Patient", ...credentials }).expect(404);
      await request(app).post("/api/auth/login").set("Cookie", cookie).send(credentials)
        .expect(401).expect(({ body }) => assert.equal(body.code, "INVALID_CREDENTIALS"));
      const me = await request(app).get("/api/auth/me").set("Cookie", cookie).expect(200);
      assert.equal(me.body.user, null);
      await request(app).get("/api/admin/applications").set("Cookie", cookie).expect(401);
      await request(app).post("/api/auth/logout").set("Cookie", cookie).send({}).expect(401);
      await request(app).get("/api/bookings/mine").set("Cookie", cookie).expect(404);
      await request(app).post("/api/ai/chat").send({ message: "Fixture" }).expect(404);
      assert.equal(await models.users.countDocuments(), 1);
      assert.equal(await models.sessions.countDocuments(), 1);
    });

    test("operator CSRF and role checks remain in force while public bookings ignore session cookies", async () => {
      const { app, agent, csrf } = await login("staff");
      const me = await agent.get("/api/auth/me").expect(200);
      assert.equal(me.body.user.role, "staff");
      assert.ok(!JSON.stringify(me.body).includes("password"));
      await request(app).get("/api/admin/applications").expect(401);
      await agent.get("/api/admin/applications").expect(200);
      await agent.get("/api/admin/content/faq").expect(403);
      await agent.post("/api/auth/logout").set("Origin", origin).send({}).expect(403);
      await agent.post("/api/bookings").set("Origin", "https://evil.example").send(booking).expect(403);
      const key = randomUUID();
      const first = await agent.post("/api/bookings").set("Origin", origin)
        .set("Idempotency-Key", key).send(booking).expect(201);
      const retry = await request(app).post("/api/bookings").set("Origin", origin)
        .set("Idempotency-Key", key).send(booking).expect(201);
      assert.equal(first.body.id, retry.body.id);
      assert.equal((await models.bookings.findOne().lean())!.userId, undefined);
      assert.equal(await models.outbox_events.countDocuments(), 1);
      await agent.post("/api/auth/logout").set("Origin", origin)
        .set("X-CSRF-Token", csrf).send({}).expect(200);
      assert.equal((await agent.get("/api/auth/me")).body.user, null);
    });

    test("login rotates sessions, rejects bad passwords and disabled accounts", async () => {
      const { app, agent, csrf, userId } = await login();
      const user = await models.users.findById(userId).lean();
      await request(app)
        .post("/api/auth/login")
        .set("Origin", origin)
        .send({ email: user!.email, password: "wrong" })
        .expect(401);
      const response = await agent
        .post("/api/auth/login")
        .set("Origin", origin)
        .set("X-CSRF-Token", csrf)
        .send({ email: user!.email, password: "a strong password 123" })
        .expect(200);
      assert.notEqual(response.body.csrfToken, csrf);
      assert.equal(await models.sessions.countDocuments(), 1);
      await models.users.updateOne(
        { _id: userId },
        { $set: { status: "disabled" } },
      );
      assert.equal((await agent.get("/api/auth/me")).body.user, null);
      await request(app)
        .post("/api/auth/login")
        .set("Origin", origin)
        .send({ email: user!.email, password: "a strong password 123" })
        .expect(401);
    });

    test("legacy operator passwords are upgraded after a successful login", async () => {
      const salt = randomBytes(16).toString("hex");
      const hash = (await promisify(scrypt)(
        "legacy password",
        salt,
        64,
      )) as Buffer;
      await models.users.collection.insertOne({
        name: "Legacy",
        role: "staff",
        email: "legacy@example.org",
        passwordSalt: salt,
        passwordHash: hash.toString("hex"),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const app = createApp({ config, connection }).app;
      await request(app)
        .post("/api/auth/login")
        .send({ email: "legacy@example.org", password: "legacy password" })
        .expect(200);
      const upgraded = await models.users
        .findOne({ email: "legacy@example.org" })
        .select("+passwordHash")
        .lean();
      assert.equal(upgraded!.passwordVersion, 2);
      assert.notEqual(upgraded!.passwordHash, hash.toString("hex"));
    });

    test("password changes revoke previous sessions and require the current password", async () => {
      const { app, agent, csrf, userId } = await login();
      const user = await models.users.findById(userId).lean();
      const another = request.agent(app);
      await another
        .post("/api/auth/login")
        .send({ email: user!.email, password: "a strong password 123" })
        .expect(200);
      const change = (currentPassword: string) =>
        agent
          .post("/api/auth/password")
          .set("X-CSRF-Token", csrf)
          .send({ currentPassword, newPassword: "new strong password 456" });
      await change("wrong password").expect(401);
      const response = await change("a strong password 123").expect(200);
      assert.notEqual(response.body.csrfToken, csrf);
      assert.ok((await agent.get("/api/auth/me")).body.user);
      assert.equal((await another.get("/api/auth/me")).body.user, null);
      await request(app)
        .post("/api/auth/login")
        .send({ email: user!.email, password: "a strong password 123" })
        .expect(401);
      await request(app)
        .post("/api/auth/login")
        .send({ email: user!.email, password: "new strong password 456" })
        .expect(200);
    });

    test("logout-all invalidates even an in-flight login with an older session version", async () => {
      const { app, agent, csrf, userId } = await login();
      await agent
        .post("/api/auth/logout-all")
        .set("X-CSRF-Token", csrf)
        .send({})
        .expect(200);
      const token = randomBytes(32).toString("base64url");
      await models.sessions.create({
        tokenHash: sha256(token),
        userId,
        version: 0,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      });
      assert.equal(
        (
          await request(app)
            .get("/api/auth/me")
            .set("Cookie", `fd_session=${token}`)
        ).body.user,
        null,
      );
    });

    test("production uses secure host cookies and requires an allowed Origin", async () => {
      const production = {
        ...config,
        NODE_ENV: "production" as const,
        origins: ["https://clinic.example"],
      };
      const { app, cookie } = await login("staff", production);
      const value = String(cookie);
      for (const flag of [
        "__Host-fd_session=",
        "HttpOnly",
        "Secure",
        "SameSite=Lax",
        "Path=/",
      ])
        assert.ok(value.includes(flag));
      await request(app).post("/api/bookings").send(booking).expect(403);
    });

    test("cross-site Secure cookies retain exact Origin, role and CSRF enforcement", async () => {
      const production = { ...config, NODE_ENV: "production" as const, origins: ["https://frontend.example"], SESSION_SAME_SITE: "none" as const };
      const { app, cookie, csrf } = await login("staff", production);
      const value = String(cookie);
      for (const flag of ["__Host-fd_session=", "HttpOnly", "Secure", "SameSite=None", "Path=/"]) assert.ok(value.includes(flag));
      const sessionCookie = value.split(";")[0];
      await request(app).post("/api/auth/logout").set("Origin", production.origins[0]).set("Cookie", sessionCookie).send({}).expect(403);
      await request(app).post("/api/auth/logout").set("Origin", "https://evil.example").set("Cookie", sessionCookie).set("X-CSRF-Token", csrf).send({}).expect(403);
      await request(app).get("/api/admin/applications").set("Cookie", sessionCookie).expect(200);
      await request(app).get("/api/admin/content/faq").set("Cookie", sessionCookie).expect(403);
      const loggedOut = await request(app).post("/api/auth/logout").set("Origin", production.origins[0]).set("Cookie", sessionCookie).set("X-CSRF-Token", csrf).send({}).expect(200);
      assert.match(String(loggedOut.headers["set-cookie"]), /SameSite=None/);
    });

    test("expired sessions are rejected before TTL cleanup and clear the unusable cookie", async () => {
      const { app, agent, userId, cookie } = await login();
      await models.sessions.updateMany({ userId }, { $set: { expiresAt: new Date(0) } });
      const content = await request(app).get("/api/content/faq")
        .set("Cookie", String(cookie).split(";")[0]).expect(200);
      assert.match(content.headers["cache-control"], /^public/);
      assert.equal(content.headers["set-cookie"], undefined);
      const me = await agent.get("/api/auth/me").expect(200);
      assert.equal(me.body.user, null);
      assert.match(String(me.headers["set-cookie"]), /fd_session=;/);
      await agent.get("/api/admin/applications").expect(401);
    });

    test("public content cache varies by origin for both CORS variants", async () => {
      const app = createApp({ config, connection }).app;
      for (const originHeader of [undefined, "https://untrusted.example", origin]) {
        const get = request(app).get("/api/content/faq");
        if (originHeader) get.set("Origin", originHeader);
        const result = await get.expect(200);
        assert.match(result.headers.vary, /(?:^|,\s*)Origin(?:,|$)/i);
        assert.match(result.headers["cache-control"], /^public/);
        assert.equal(result.headers["access-control-allow-origin"], originHeader === origin ? origin : undefined);
      }
    });

    test("CORS permits exact frontend origins and all mutation headers without wildcard credentials", async () => {
      const app = createApp({ config, connection }).app;
      const preflight = await request(app).options("/api/bookings")
        .set("Origin", origin).set("Access-Control-Request-Method", "POST")
        .set("Access-Control-Request-Headers", "content-type,x-csrf-token,idempotency-key").expect(204);
      assert.equal(preflight.headers["access-control-allow-origin"], origin);
      assert.equal(preflight.headers["access-control-allow-credentials"], "true");
      for (const header of ["content-type", "x-csrf-token", "idempotency-key"])
        assert.ok(preflight.headers["access-control-allow-headers"].toLowerCase().includes(header));
      const rejected = await request(app).options("/api/bookings")
        .set("Origin", "https://evil.example").set("Access-Control-Request-Method", "POST");
      assert.equal(rejected.headers["access-control-allow-origin"], undefined);
      await request(app).post("/api/bookings").set("Origin", "https://evil.example").send(booking).expect(403);
    });

    test("logout-all clears cookies using the configured SameSite policy", async () => {
      const production = { ...config, NODE_ENV: "production" as const, origins: ["https://frontend.example"], SESSION_SAME_SITE: "none" as const };
      const { app, cookie, csrf } = await login("staff", production);
      const response = await request(app).post("/api/auth/logout-all")
        .set("Origin", production.origins[0]).set("Cookie", String(cookie).split(";")[0])
        .set("X-CSRF-Token", csrf).send({}).expect(200);
      assert.match(String(response.headers["set-cookie"]), /SameSite=None/);
      assert.equal(await models.sessions.countDocuments(), 0);
    });

    test("logs contain route templates rather than attacker-controlled paths", async () => {
      const lines: string[] = [];
      const logger = pino({ level: "info" }, { write: (line: string) => { lines.push(line); } });
      const app = createApp({ config, connection, logger }).app;
      await request(app).get("/api/content/private-secret-marker").expect(404);
      await request(app).get("/unknown/patient-secret-marker").expect(404);
      const text = lines.join("");
      assert.ok(!text.includes("private-secret-marker") && !text.includes("patient-secret-marker"));
      assert.ok(text.includes("/api/content/:type") && text.includes("unmatched"));
    });

    test("MongoDB outage leaves liveness available and returns safe 503 without bypassing limits", async () => {
      const closed = await connectDatabase(config);
      await closed.close();
      const app = createApp({ config, connection: closed }).app;
      await request(app).get("/api/health/live").expect(200);
      await request(app).get("/api/health/ready").expect(503);
      const response = await request(app).get("/api/content/doctors").expect(503);
      assert.equal(response.body.code, "DEPENDENCY_UNAVAILABLE");
      assert.ok(!JSON.stringify(response.body).includes("mongodb://"));
      await request(app).post("/api/bookings").send(booking).expect(503);
    });

    test("booking is durable and idempotent, with a single delivery event", async () => {
      const app = createApp({ config, connection }).app,
        key = randomUUID();
      const send = (body = booking) =>
        request(app)
          .post("/api/bookings")
          .set("Origin", origin)
          .set("Idempotency-Key", key)
          .send(body);
      const [first, second] = await Promise.all([send().expect(201), send().expect(201)]);
      assert.equal(first.body.id, second.body.id);
      assert.equal(first.body.delivery, "pending_configuration");
      assert.equal(await models.bookings.countDocuments(), 1);
      assert.equal(await models.outbox_events.countDocuments(), 1);
      await send({ ...booking, name: "Other" }).expect(409);
      const record = await models.bookings.findOne().lean();
      assert.equal(record!.status, "new");
      assert.equal(record!.source, "website");
    });

    for (const [collection, path, payload, eventKind] of [
      ["bookings", "/api/bookings", booking, "booking.created"],
      ["tourism_consultations", "/api/tourism-consultations", tourism, "tourism_consultation.created"],
    ] as const) {
      test(`${collection} replays a browser key concurrently and after reconnect and session secret rotation`, async () => {
        const now = new Date();
        const key = browserKey(now);
        const firstConnection = await connectDatabase(config);
        const send = (app: ReturnType<typeof createApp>["app"], body = payload) =>
          request(app).post(path).set("Origin", origin).set("Idempotency-Key", key).send(body);
        let id: string;
        try {
          const firstApp = createApp({ config, connection: firstConnection }).app;
          const [first, parallel] = await Promise.all([send(firstApp).expect(201), send(firstApp).expect(201)]);
          id = first.body.id;
          assert.equal(parallel.body.id, id);
        } finally {
          await firstConnection.close();
        }
        const nextConfig = {
          ...config,
          APPLICATION_IDEMPOTENCY_SECRET: config.SESSION_SECRET,
          SESSION_SECRET: randomBytes(32).toString("hex"),
        };
        const restarted = await connectDatabase(nextConfig);
        try {
          const secondApp = createApp({ config: nextConfig, connection: restarted }).app;
          const receipt = await send(secondApp).expect(201);
          assert.equal(receipt.body.id, id);
          const conflict = await send(secondApp, { ...payload, name: "Changed fixture" }).expect(409);
          assert.equal(conflict.body.code, "IDEMPOTENCY_CONFLICT");
          assert.equal(await models[collection].countDocuments(), 1);
          assert.equal(await models.idempotency_keys.countDocuments(), 1);
          assert.equal(await models.outbox_events.countDocuments(), 1);
          const event = await models.outbox_events.findOne().lean();
          assert.equal(event!.kind, eventKind);
          assert.equal(String(event!.resourceId), id);
          // A legacy writer can only use SESSION_SECRET. Restore its original
          // effective key before routing active attempts back to it.
          const rollback = createApp({ config, connection }).app;
          assert.equal((await send(rollback).expect(201)).body.id, id);
          assert.equal(await models[collection].countDocuments(), 1);
          assert.equal(await models.outbox_events.countDocuments(), 1);
        } finally {
          await restarted.close();
        }
      });
    }

    test("browser expiry precedes TTL cleanup and survives a lagging API clock", async () => {
      const start = new Date();
      let now = start;
      const app = createApp({ config, connection, applicationClock: () => now }).app;
      const key = browserKey(start);
      const send = (attempt: string) => request(app).post("/api/bookings")
        .set("Origin", origin).set("Idempotency-Key", attempt).send(booking);
      const first = await send(key).expect(201);
      const deadline = start.getTime() + applicationAttemptWindowMs;
      const marker = await models.idempotency_keys.findOne().lean();
      assert.equal(marker!.expiresAt.getTime(), deadline + 60 * 60_000);
      now = new Date(deadline);
      assert.equal((await send(key).expect(409)).body.code, "IDEMPOTENCY_EXPIRED");
      now = new Date(deadline - 500);
      assert.equal((await send(key).expect(201)).body.id, first.body.id);

      // Advance the physical TTL in this isolated collection and wait for MongoDB
      // to remove the marker. At that point even a slow API is past the deadline.
      now = new Date(marker!.expiresAt.getTime() - 500);
      await models.idempotency_keys.updateOne({ _id: marker!._id }, { $set: { expiresAt: new Date(0) } });
      const stopAt = Date.now() + 10_000;
      while (await models.idempotency_keys.exists({ _id: marker!._id }) && Date.now() < stopAt)
        await delay(100);
      assert.equal(await models.idempotency_keys.countDocuments(), 0);
      assert.equal((await send(key).expect(409)).body.code, "IDEMPOTENCY_EXPIRED");
      assert.equal(await models.bookings.countDocuments(), 1);
      assert.equal(await models.outbox_events.countDocuments(), 1);
      await send(browserKey(now)).expect(201);
      assert.equal(await models.bookings.countDocuments(), 2);
      assert.equal(await models.outbox_events.countDocuments(), 2);
    });

    test("clockless keys start on the API and cannot recreate an application after TTL cleanup", async () => {
      const start = new Date();
      let now = start;
      const app = createApp({ config, connection, applicationClock: () => now }).app;
      const key = `fd0_${randomBytes(16).toString("hex")}`;
      const send = (body = booking) => request(app).post("/api/bookings")
        .set("Origin", origin).set("Idempotency-Key", key).send(body);
      const [first, parallel] = await Promise.all([send().expect(201), send().expect(201)]);
      assert.equal(parallel.body.id, first.body.id);
      const deadline = start.getTime() + applicationAttemptWindowMs;
      now = new Date(deadline - 1);
      assert.equal((await send().expect(201)).body.id, first.body.id);
      assert.equal((await send({ ...booking, name: "Changed" }).expect(409)).body.code, "IDEMPOTENCY_CONFLICT");
      now = new Date(deadline);
      assert.equal((await send().expect(409)).body.code, "IDEMPOTENCY_EXPIRED");

      const marker = await models.idempotency_keys.findOne().lean();
      assert.equal(marker!.expiresAt.getTime(), deadline + 60 * 60_000);
      now = marker!.expiresAt;
      await models.idempotency_keys.deleteOne({ _id: marker!._id });
      assert.equal((await send().expect(409)).body.code, "IDEMPOTENCY_EXPIRED");
      assert.equal(await models.idempotency_keys.countDocuments(), 0);
      assert.equal(await models.bookings.countDocuments(), 1);
      assert.equal(await models.outbox_events.countDocuments(), 1);
    });

    test("the API rejects future browser keys and keeps the original UUID replay window", async () => {
      let now = new Date();
      const app = createApp({ config, connection, applicationClock: () => now }).app;
      const send = (key: string) => request(app).post("/api/bookings")
        .set("Origin", origin).set("Idempotency-Key", key).send(booking);
      const future = browserKey(new Date(now.getTime() + 5 * 60_000 + 1));
      assert.equal((await send(future).expect(400)).body.code, "IDEMPOTENCY_CLOCK");
      assert.equal(await models.idempotency_keys.countDocuments(), 0);
      const key = randomUUID();
      const first = await send(key).expect(201);
      assert.equal((await send(key).expect(201)).body.id, first.body.id);
      now = new Date(now.getTime() + applicationAttemptWindowMs);
      assert.notEqual((await send(key).expect(201)).body.id, first.body.id);
    });

    test("transaction rollback prevents an application without a delivery event", async () => {
      await connection.db!.command({
        collMod: "outbox_events",
        validator: { $jsonSchema: { required: ["force_failure"] } },
      });
      try {
        for (const [kind, data, key] of [
          ["booking", booking, randomUUID()],
          ["booking", booking, browserKey(new Date())],
          ["tourism_consultation", tourism, browserKey(new Date())],
        ] as const) {
          await assert.rejects(createApplicationRecord(
            connection, models, kind, data, config.SESSION_SECRET, key,
          ));
        }
        assert.equal(await models.bookings.countDocuments(), 0);
        assert.equal(await models.tourism_consultations.countDocuments(), 0);
        assert.equal(await models.idempotency_keys.countDocuments(), 0);
        assert.equal(await models.outbox_events.countDocuments(), 0);
      } finally {
        const definition = collectionDefinitions().find(
          (value) => value.name === "outbox_events",
        )!;
        await connection.db!.command({
          collMod: "outbox_events",
          validator: definition.validator,
        });
      }
    });

    test("strict input validation rejects injected fields, impossible dates and oversized bodies", async () => {
      const app = createApp({ config, connection }).app;
      for (const payload of [
        { ...booking, status: "confirmed" },
        { ...booking, preferredDate: "2026-02-30" },
        { ...booking, phone: { $ne: null } },
        { ...booking, phone: "+ (---)" },
        { ...booking, phone: "+992+000000000" },
        { ...booking, phone: "+992\n000000000" },
        { ...booking, name: "   " },
      ]) {
        await request(app)
          .post("/api/bookings")
          .set("Origin", origin)
          .send(payload)
          .expect(400);
      }
      const privateKey = "fixture-contact@example.org";
      const invalid = await request(app).post("/api/bookings").set("Origin", origin)
        .send({ ...booking, [privateKey]: "fixture-private-value" }).expect(400);
      assert.ok(!invalid.text.includes(privateKey));
      assert.ok(!invalid.text.includes("fixture-private-value"));
      await request(app)
        .post("/api/bookings")
        .send({ message: "a".repeat(70_000) })
        .expect(413);
      await request(app).get("/api/content/users").expect(404);
      assert.equal(await models.bookings.countDocuments(), 0);
    });

    test("booking preserves the preferred calendar day in UTC and accepts omitted selections", async () => {
      const app = createApp({ config, connection, applicationClock: () => new Date("2028-02-28T19:00:00Z") }).app;
      const payload = { name: "  Fixture patient ", phone: "+992 (00) 000-00-00", preferredDate: "2028-02-29" };
      await request(app).post("/api/bookings").set("Origin", origin).send(payload).expect(201);
      const record = await models.bookings.findOne().lean();
      assert.equal(record!.name, "Fixture patient");
      assert.equal(record!.preferredDate.toISOString(), "2028-02-29T00:00:00.000Z");
      assert.equal(record!.doctor, undefined);
      assert.equal(record!.service, undefined);
      assert.equal(record!.requestIp, undefined);
    });

    test("Dushanbe midnight rejects a new visit date but preserves an exact replay", async () => {
      let now = new Date("2096-02-29T18:59:59.999Z");
      const app = createApp({ config, connection, applicationClock: () => now }).app;
      const key = browserKey(now);
      const requestLostBeforeWrite = browserKey(now);
      const send = (preferredDate?: string, attempt?: string, name = booking.name) => {
        const submission = request(app).post("/api/bookings").set("Origin", origin);
        if (attempt) submission.set("Idempotency-Key", attempt);
        return submission.send({ ...booking, name, preferredDate });
      };
      const today = "2096-02-29";
      const past = await send("2096-02-28", key).expect(400);
      assert.equal(past.body.code, "VISIT_DATE_IN_PAST");
      assert.equal(await models.bookings.countDocuments(), 0);
      assert.equal(await models.idempotency_keys.countDocuments(), 0);
      assert.equal(await models.outbox_events.countDocuments(), 0);
      const accepted = await send(today, key).expect(201);
      now = new Date("2096-02-29T19:00:00.000Z");
      assert.equal((await send(today, key).expect(201)).body.id, accepted.body.id);
      assert.equal((await send(today, key, "Changed").expect(409)).body.code, "IDEMPOTENCY_CONFLICT");
      await send(today, requestLostBeforeWrite).expect(400);
      await send(today).expect(400);
      assert.equal(await models.bookings.countDocuments(), 1);
      assert.equal(await models.outbox_events.countDocuments(), 1);
      await send("2096-03-01").expect(201);
      await send("2096-03-02").expect(201);
      await send().expect(201);
    });

    test("tourism requests use the same atomic delivery pipeline", async () => {
      const app = createApp({ config, connection }).app;
      await request(app)
        .post("/api/tourism-consultations")
        .set("Origin", origin)
        .send({
          ...booking,
          email: "patient@example.org",
          country: "TJ",
          telegram: "@example",
        })
        .expect(201);
      const job = await models.outbox_events.findOne().lean();
      assert.equal(job!.kind, "tourism_consultation.created");
      assert.equal(await models.tourism_consultations.countDocuments(), 1);
    });

    test("concurrent workers claim a single job and transmit only the bot contract", async () => {
      await createApplicationRecord(
        connection,
        models,
        "booking",
        { ...booking, requestIp: "192.0.2.1" },
        config.SESSION_SECRET,
      );
      let calls = 0;
      const fake: typeof fetch = async (_url, init) => {
        calls++;
        const body = String(init?.body),
          headers = new Headers(init?.headers);
        assert.equal(
          headers.get("X-Bot-Signature"),
          signBotBody(
            botConfig().BOT_SIGNING_SECRET,
            headers.get("X-Bot-Timestamp")!,
            body,
          ),
        );
        assert.equal(JSON.parse(body).type, "booking.created");
        assert.ok(!body.includes("requestIp"));
        assert.ok(!body.includes("userId"));
        return Response.json({ accepted: true });
      };
      await Promise.all([
        deliverNext(models, botConfig(), fake),
        deliverNext(models, botConfig(), fake),
      ]);
      assert.equal(calls, 1);
      assert.equal(
        (await models.outbox_events.findOne().lean())!.status,
        "sent",
      );
    });

    test("bot delivery retries transient failures, recovers expired leases and stops permanent failures", async () => {
      await createApplicationRecord(
        connection,
        models,
        "booking",
        booking,
        config.SESSION_SECRET,
      );
      await deliverNext(
        models,
        botConfig(),
        async () => new Response(null, { status: 503 }),
      );
      let job = (await models.outbox_events.findOne().lean())!;
      assert.equal(job.status, "pending");
      assert.equal(job.attempts, 1);
      assert.equal(job.lastErrorCode, "HTTP_503");
      assert.ok(job.nextAttemptAt > new Date());
      await models.outbox_events.updateOne(
        { _id: job._id },
        {
          $set: {
            status: "delivering",
            lockedUntil: new Date(0),
            lockToken: "stale",
          },
        },
      );
      await deliverNext(
        models,
        botConfig(),
        async () => new Response(null, { status: 400 }),
      );
      job = (await models.outbox_events.findOne().lean())!;
      assert.equal(job.status, "dead");
      assert.equal(job.attempts, 2);
      assert.equal(job.lockToken, undefined);
    });

    test("a lost bot ACK retries the same event with the persisted service and doctor", async () => {
      const service = servicesData[1].title;
      const doctor = "Fixture doctor";
      await models.doctors.create({
        id: "fixture-bot-doctor", slug: "fixture-bot-doctor",
        name: doctor, specialty: "Fixture specialty",
        bio: [], education: [], specialties: [], sortOrder: 0,
        publicationStatus: "published",
      });
      const app = createApp({ config, connection }).app;
      const receipt = await request(app).post("/api/bookings").set("Origin", origin)
        .send({ ...booking, service, doctor }).expect(201);
      const saved = await models.bookings.findById(receipt.body.id).lean();
      assert.equal(saved!.service, service);
      assert.equal(saved!.doctor, doctor);
      const delivered: string[] = [];
      const bot: typeof fetch = async (_url, init) => {
        const body = String(init!.body);
        const event = JSON.parse(body);
        assert.equal(event.data.service, service);
        assert.equal(event.data.doctor, doctor);
        assert.equal(event.data.id, receipt.body.id);
        assert.equal(new Headers(init!.headers).get("Idempotency-Key"), event.eventId);
        delivered.push(body);
        if (delivered.length === 1) throw new TypeError("receipt lost after bot accepted the event");
        return Response.json({ accepted: true });
      };
      await deliverNext(models, botConfig(), bot);
      await models.outbox_events.updateOne({}, { $set: { nextAttemptAt: new Date(0) } });
      await deliverNext(models, botConfig(), bot);
      assert.equal(delivered.length, 2);
      assert.equal(delivered[0], delivered[1]);
      assert.equal(await models.outbox_events.countDocuments({ status: "sent" }), 1);
    });

    test("an exhausted expired bot lease is atomically marked dead without another send", async () => {
      await createApplicationRecord(connection, models, "booking", booking, config.SESSION_SECRET);
      await models.outbox_events.updateOne({}, {
        $set: { status: "delivering", attempts: 2, lockedUntil: new Date(0), lockToken: "expired-lease" },
      });
      const fetcher: typeof fetch = async () => { throw new Error("Over-budget delivery was attempted"); };
      const settings = { ...botConfig(), BOT_MAX_ATTEMPTS: 2 };
      assert.deepEqual((await Promise.all([
        deliverNext(models, settings, fetcher),
        deliverNext(models, settings, fetcher),
      ])).sort(), [false, true]);
      const job = await models.outbox_events.findOne().lean();
      assert.equal(job!.status, "dead");
      assert.equal(job!.attempts, 2);
      assert.equal(job!.lastErrorCode, "ATTEMPTS_EXHAUSTED");
      assert.equal(job!.lockToken, undefined);
      assert.equal(job!.lockedUntil, undefined);
    });

    test("signed bot events are authenticated, deduplicated and cannot regress a completed booking", async () => {
      const { id } = await createApplicationRecord(
        connection,
        models,
        "booking",
        booking,
        config.SESSION_SECRET,
      );
      const app = createApp({ config: botConfig(), connection }).app;
      const event = {
        eventId: randomUUID(),
        type: "booking.status_changed",
        applicationId: id,
        status: "completed",
        occurredAt: new Date().toISOString(),
      };
      const send = (body: typeof event, signature?: string) => {
        const raw = JSON.stringify(body),
          timestamp = String(Math.floor(Date.now() / 1000));
        return request(app)
          .post("/api/integrations/bot/events")
          .set("Content-Type", "application/json")
          .set("X-Bot-Timestamp", timestamp)
          .set(
            "X-Bot-Signature",
            signature ??
              signBotBody(botConfig().BOT_WEBHOOK_SECRET, timestamp, raw),
          )
          .send(raw);
      };
      await send(event, "0".repeat(64)).expect(401);
      await send(event).expect(200);
      assert.equal((await send(event).expect(200)).body.duplicate, true);
      await send({ ...event, status: "cancelled" }).expect(409);
      await send({
        ...event,
        eventId: randomUUID(),
        status: "confirmed",
        occurredAt: new Date(Date.now() - 1000).toISOString(),
      }).expect(200);
      assert.equal(
        (await models.bookings.findById(id).lean())!.status,
        "completed",
      );
    });

    test("administrators edit content with revision checks and a private audit trail", async () => {
      const { app, agent, csrf } = await login("admin");
      const create = await agent
        .post("/api/admin/content/faq")
        .set("Origin", origin)
        .set("X-CSRF-Token", csrf)
        .send({ id: "faq-test", question: "Question", answer: "Answer" })
        .expect(201);
      assert.equal(create.body.data.publicationStatus, "draft");
      assert.equal(
        (await request(app).get("/api/content/faq")).body.data.length,
        0,
      );
      const update = () =>
        agent
          .patch("/api/admin/content/faq/faq-test")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrf)
          .send({ expectedRevision: 0, publicationStatus: "published" });
      await update().expect(200);
      await update().expect(409);
      const publicContent = (await request(app).get("/api/content/faq")).body
        .data;
      assert.equal(publicContent.length, 1);
      assert.equal(publicContent[0].revision, undefined);
      assert.equal(publicContent[0]._id, undefined);
      const audit = (await agent.get("/api/admin/audit").expect(200)).body.data;
      assert.equal(audit.length, 2);
      assert.ok(!JSON.stringify(audit).includes('"answer":"Answer"'));
    });

    test("only SEO-valid content can be created or saved as published", async () => {
      const { app, agent, csrf } = await login("admin");
      const fixture = {
        id: "fixture-doctor",
        slug: "fixture_doctor",
        name: "Fixture doctor",
        specialty: "Fixture specialty",
        bio: [],
        education: [],
        specialties: [],
      };
      const create = (data: object) => agent.post("/api/admin/content/doctors")
        .set("X-CSRF-Token", csrf).send(data);
      const patch = (data: object) => agent.patch("/api/admin/content/doctors/fixture-doctor")
        .set("X-CSRF-Token", csrf).send(data);
      await create({ ...fixture, publicationStatus: "published" }).expect(400);
      await create({ ...fixture, slug: "fixture-doctor", name: " ", publicationStatus: "published" }).expect(400);
      await create(fixture).expect(201);
      await patch({ expectedRevision: 0, publicationStatus: "published" }).expect(400);
      await patch({ expectedRevision: 0, publicationStatus: "published", slug: "fixture-doctor" }).expect(200);
      await patch({ expectedRevision: 1, specialty: " " }).expect(400);
      const { body } = await request(app).get("/api/content/doctors").expect(200);
      assert.deepEqual(body.data, [{ ...fixture, slug: "fixture-doctor" }]);
    });

    test("retired doctors are not served or selectable; accepted retries still work", async () => {
      const fixture = {
        id: "fixture-active-doctor", slug: "fixture-active-doctor",
        name: "Fixture active doctor", specialty: "Fixture specialty",
        bio: [], education: [], specialties: [], sortOrder: 0,
        publicationStatus: "published",
      };
      await models.doctors.create(fixture);
      await models.doctors.create({
        ...fixture, id: "doc-ismoilov", slug: "fixture-retired-doctor", name: "Fixture retired doctor",
      });
      await models.team_members.create({
        id: "fixture-old-team", slug: "kosimi-husrav", name: "Fixture retired team member",
        category: "doctors", position: "Dentist", shortBio: "", image: "/images/test.webp",
        sortOrder: 0, publicationStatus: "published",
      });
      const { app } = createApp({ config, connection });
      const get = (kind: string) => request(app).get("/api/content/" + kind).expect(200);
      assert.deepEqual((await get("doctors")).body.data.map((row: { id: string }) => row.id), [fixture.id]);
      assert.deepEqual((await get("team")).body.data, []);
      const submit = (doctor: string, key: string) => request(app).post("/api/bookings")
        .set("Origin", origin).set("Idempotency-Key", key).send({ ...booking, doctor });
      await submit("Fixture retired doctor", browserKey(new Date())).expect(409);
      const key = browserKey(new Date());
      const accepted = await submit(fixture.name, key).expect(201);
      await models.doctors.updateOne({ id: fixture.id }, { publicationStatus: "archived" });
      const replay = await submit(fixture.name, key).expect(201);
      assert.equal(replay.body.id, accepted.body.id);
      await submit(fixture.name, browserKey(new Date())).expect(409);
      assert.equal(await models.bookings.countDocuments(), 1);
      assert.equal(await models.outbox_events.countDocuments(), 1);
    });

    test("editing migrated content preserves valid empty strings", async () => {
      const { agent, csrf } = await login("admin");
      await models.team_members.collection.insertOne({
        id: "legacy-team",
        slug: "legacy-team",
        name: "Legacy",
        category: "doctors",
        position: "Dentist",
        shortBio: "",
        image: "/images/test.webp",
        sortOrder: 0,
        publicationStatus: "published",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const response = await agent
        .patch("/api/admin/content/team/legacy-team")
        .set("X-CSRF-Token", csrf)
        .send({ expectedRevision: 0, position: "Doctor" })
        .expect(200);
      assert.equal(response.body.data.shortBio, "");
      assert.equal(response.body.data.revision, 1);
    });

    test("staff can retry failed delivery with audit but cannot edit content", async () => {
      await createApplicationRecord(
        connection,
        models,
        "booking",
        booking,
        config.SESSION_SECRET,
      );
      const job = await models.outbox_events.findOne().lean();
      await models.outbox_events.updateOne(
        { _id: job!._id },
        { $set: { status: "dead", lastErrorCode: "HTTP_400" } },
      );
      const { agent, csrf } = await login("staff");
      await agent.get("/api/admin/applications").expect(200);
      await agent.get("/api/admin/content/faq").expect(403);
      await agent.get("/api/admin/audit").expect(403);
      await agent
        .post(`/api/admin/outbox/${job!._id}/retry`)
        .set("X-CSRF-Token", csrf)
        .send({})
        .expect(200);
      assert.equal(
        (await models.outbox_events.findById(job!._id).lean())!.status,
        "pending",
      );
      assert.equal(
        await models.audit_logs.countDocuments({ action: "outbox.retry" }),
        1,
      );
      await agent
        .post(`/api/admin/outbox/${job!._id}/retry`)
        .set("X-CSRF-Token", csrf)
        .send({})
        .expect(409);
    });

    test("production frontend serves SPA routes and rejects private dotfiles", async () => {
      const directory = await mkdtemp(
        path.join(tmpdir(), "familydent-static-test-"),
      );
      try {
        await writeFile(
          path.join(directory, "index.html"),
          "<!doctype html><title>FamilyDent</title>",
        );
        await mkdir(path.join(directory, "doctors"));
        await writeFile(path.join(directory, "doctors/index.html"), "<title>Врачи FamilyDent</title>");
        await writeFile(path.join(directory, "services-detail.html"), "<title>Услуги</title>");
        await writeFile(path.join(directory, "404.html"), "<title>Страница не найдена</title>");
        const app = createApp({
          config: { ...config, SERVE_FRONTEND: true, FRONTEND_DIST: directory },
          connection,
        }).app;
        await request(app).get("/").expect(200);
        await request(app).get("/doctors").expect(200).expect(/Врачи FamilyDent/);
        await request(app).get("/services/therapy").expect(200).expect(/Услуги/);
        await request(app).get("/people").expect(301).expect("Location", "/doctors");
        await request(app).get("/doctors/example").expect(404).expect("X-Robots-Tag", "noindex, follow");
        await request(app).get("/api/content/doctors").expect(200).expect("X-Robots-Tag", "noindex, follow");
        for (const url of [
          "/.env",
          "/backend/.env",
          "/.git/config",
          "/%2eenv",
          "/missing.js",
        ]) {
          await request(app).get(url).expect(404);
        }
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    });

    test("startup fails cleanly on an occupied port without claiming readiness", async () => {
      const blocker = createServer();
      blocker.listen(0, "127.0.0.1");
      await once(blocker, "listening");
      const address = blocker.address();
      assert.ok(address && typeof address !== "string");
      const child = spawn(
        process.execPath,
        [
          "--import",
          "tsx",
          fileURLToPath(new URL("../src/index.ts", import.meta.url)),
        ],
        {
          env: {
            ...process.env,
            NODE_ENV: "test",
            HOST: "127.0.0.1",
            PORT: String(address.port),
            MONGODB_URI: config.MONGODB_URI,
            MONGODB_DATABASE: config.MONGODB_DATABASE,
            SESSION_SECRET: config.SESSION_SECRET,
            LOG_LEVEL: "info",
            BOT_ENABLED: "false",
            WORKER_ENABLED: "false",
          },
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      let logs = "";
      child.stdout.on("data", (data) => {
        logs += data;
      });
      child.stderr.on("data", (data) => {
        logs += data;
      });
      const timeout = setTimeout(() => child.kill("SIGKILL"), 15_000);
      try {
        const [code] = await once(child, "exit");
        assert.equal(code, 1);
        assert.match(logs, /LISTEN_FAILED/);
        assert.ok(!logs.includes("Backend is ready"));
      } finally {
        clearTimeout(timeout);
        child.kill("SIGKILL");
        await new Promise<void>((resolve) => blocker.close(() => resolve()));
      }
    });

    test("persistent rate limits cannot be bypassed with spoofed forwarding headers", async () => {
      const app = createApp({ config, connection }).app;
      for (let i = 0; i < 15; i++)
        await request(app)
          .post("/api/auth/login")
          .set("X-Forwarded-For", `192.0.2.${i}`)
          .send({ email: "invalid", password: "x" })
          .expect(400);
      await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", "192.0.2.200")
        .send({ email: "invalid", password: "x" })
        .expect(429);
      const buckets = await models.rate_limits.find().lean();
      assert.ok(!JSON.stringify(buckets).includes("192.0.2."));
    });

    test("malformed addresses from a trusted proxy share the socket rate limit", async () => {
      const app = createApp({ config: { ...config, TRUST_PROXY: "127.0.0.1/32,::1/128" }, connection }).app;
      const send = (address: string) => request(app).post("/api/auth/login")
        .set("X-Forwarded-For", address)
        .set("Forwarded", "for=198.51.100.1")
        .send({ email: "invalid", password: "x" });
      for (let i = 0; i < 15; i++) await send("invalid-address-" + i).expect(400);
      await send("invalid-address-extra").expect(429);
      const buckets = await models.rate_limits.countDocuments({ _id: /^auth:/ });
      assert.equal(buckets, 1);
    });

    test("published content uses its own rate limit and keeps request quotas out of the cache", async () => {
      const app = createApp({ config, connection }).app;
      const content = await request(app).get("/api/content/doctors").expect(200);
      assert.match(content.headers["cache-control"], /^public/);
      assert.equal(content.headers["ratelimit"], undefined);
      assert.equal(content.headers["ratelimit-policy"], undefined);
      await request(app).get("/api/admin/applications").expect(401);
      const buckets = await models.rate_limits.find().lean();
      assert.equal(buckets.length, 2);
      assert.ok(buckets.some(bucket => bucket._id.startsWith("content:")));
      assert.ok(buckets.some(bucket => bucket._id.startsWith("global:")));
    });

    test("trusted proxy chain separates real clients and stops at the first untrusted hop", async () => {
      const app = createApp({ config: { ...config, TRUST_PROXY: "127.0.0.1/32,::1/128,192.0.2.10/32" }, connection }).app;
      const send = (forwarded: string) => request(app).post("/api/auth/login")
        .set("X-Forwarded-For", forwarded).send({ email: "invalid", password: "x" });
      const first = await send("203.0.113.0, 198.51.100.1, 192.0.2.10").expect(400);
      const plainHash = Buffer.from(sha256("198.51.100.1").slice(0, 12)).toString("base64");
      assert.ok(first.headers["ratelimit-policy"]);
      assert.ok(!first.headers["ratelimit-policy"].includes(plainHash));
      for (let i = 1; i < 15; i++) await send(`203.0.113.${i}, 198.51.100.1, 192.0.2.10`).expect(400);
      await send("203.0.113.200, 198.51.100.1, 192.0.2.10").expect(429);
      await send("198.51.100.2, 192.0.2.10").expect(400);
      // IPv6 privacy addresses in the same /56 cannot rotate out of the limit.
      for (let i = 0; i < 15; i++) await send(`2001:db8:1234:5600::${i + 1}, 192.0.2.10`).expect(400);
      await send("2001:db8:1234:56ff::ff, 192.0.2.10").expect(429);
      await send("2001:db8:1234:5700::1, 192.0.2.10").expect(400);
    });
  },
);
