/** Test-only stack: URI is created here, never read from the developer's environment. */
import { once } from "node:events";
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
  AI_PROVIDER: "disabled",
});
const connection = await connectDatabase(config);
await setupDatabase(connection.db!);
const app = createApp({ config, connection, fetcher: async () => { throw new Error("External integrations forbidden in browser tests"); } }).app;
const api = app.listen(0, "127.0.0.1");
await once(api, "listening");
const address = api.address();
if (!address || typeof address === "string") throw new Error("Missing isolated API address");
const web = await preview({ preview: {
  host: "127.0.0.1", port: 4173, strictPort: true,
  proxy: { "/api": { target: `http://127.0.0.1:${address.port}`, changeOrigin: false } },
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
