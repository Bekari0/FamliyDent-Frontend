/** Test-only stack: URI is created here, never read from the developer's environment. */
import { once } from "node:events";
import express from "express";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { preview } from "vite";
import { readConfig } from "../../backend/src/config/env";
import { connectDatabase } from "../../backend/src/database/connection";
import { setupDatabase } from "../../backend/src/database/schema";
import { createApp } from "../../backend/src/app";

const mongo = await MongoMemoryReplSet.create({
  binary: { version: "8.0.17" },
  replSet: { count: 1, storageEngine: "wiredTiger" },
});
const config = readConfig({
  NODE_ENV: "test",
  MONGODB_URI: mongo.getUri(),
  MONGODB_DATABASE: "familydent_web_browser_test",
  SESSION_SECRET: "isolated-browser-test-".repeat(3),
  APP_ORIGINS: "http://127.0.0.1:4173",
  TRUST_PROXY: "127.0.0.1/32,::1/128",
  LOG_LEVEL: "silent",
  BOT_ENABLED: "false",
  WORKER_ENABLED: "false",
});
const connection = await connectDatabase(config);
await setupDatabase(connection.db!);
const { app, models } = createApp({ config, connection });
const harness = express();
// The loopback harness exposes counts for the isolated fixture, outside the application API.
harness.get("/__test/applications/:collection/:id", async (request, response) => {
  const { collection, id } = request.params;
  if ((collection !== "bookings" && collection !== "tourism_consultations") || !/^[a-f0-9]{24}$/.test(id)) {
    response.sendStatus(400);
    return;
  }
  const model = models[collection];
  const application = await model.findById(id).lean();
  if (!application) {
    response.sendStatus(404);
    return;
  }
  const matching = await model.find({ name: application.name }).select("_id").lean();
  const outbox = await models.outbox_events.countDocuments({ resourceId: { $in: matching.map(row => row._id) } });
  response.set("Cache-Control", "no-store").json({
    applications: matching.length, outbox,
    service: application.service, doctor: application.doctor,
  });
});
harness.use(app);
const api = harness.listen(0, "127.0.0.1");
await once(api, "listening");
const address = api.address();
if (!address || typeof address === "string") throw new Error("Missing isolated API address");
const web = await preview({ preview: {
  host: "127.0.0.1", port: 4173, strictPort: true,
  proxy: { "^/(api|__test)/": { target: `http://127.0.0.1:${address.port}`, changeOrigin: false } },
} });
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await new Promise<void>(resolve => web.httpServer.close(() => resolve()));
  await new Promise<void>(resolve => api.close(() => resolve()));
  await connection.close();
  await mongo.stop();
  process.exit(0);
}
process.on("SIGINT", () => { void stop(); });
process.on("SIGTERM", () => { void stop(); });
