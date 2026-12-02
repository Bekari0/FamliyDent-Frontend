import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { homedir } from "node:os";
import { gzipSync, gunzipSync } from "node:zlib";
import { BSON, MongoClient } from "mongodb";
import { config } from "../src/config/env.js";
import { assertWebsiteDatabase } from "../src/database/schema.js";

const args = process.argv.slice(2);
const option = (flag: string) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const output = path.resolve(option("--output") ?? path.join(homedir(), "FamilyDent-Backups", "database", `website-${Date.now()}`));

async function verify(prefix: string) {
  const [encrypted, key, metadataText] = await Promise.all([
    readFile(`${prefix}.aes`), readFile(`${prefix}.key`), readFile(`${prefix}.json`, "utf8"),
  ]);
  const metadata = JSON.parse(metadataText);
  const decipher = createDecipheriv("aes-256-gcm", key, encrypted.subarray(0, 12));
  decipher.setAuthTag(encrypted.subarray(12, 28));
  const plain = gunzipSync(Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]));
  if (digest(plain) !== metadata.sha256) throw new Error("Backup checksum does not match");
  const backup = BSON.EJSON.parse(plain.toString("utf8"));
  assertWebsiteDatabase(backup.database);
  if (backup.database !== metadata.database) throw new Error("Backup database does not match");
  for (const [name, count] of Object.entries(metadata.counts)) {
    if (backup.collections[name].documents.length !== count) throw new Error("Backup count does not match");
  }
  console.log(JSON.stringify({ operation: "backup-verify", database: backup.database, collections: Object.keys(metadata.counts).length, documents: Object.values(metadata.counts).reduce((a: number, b) => a + Number(b), 0), sha256: metadata.sha256, verified: true, prefix }));
}

try {
  const prefix = option("--verify");
  if (prefix) {
    await verify(path.resolve(prefix));
  } else {
    const databaseName = assertWebsiteDatabase(config.databaseName);
    if (option("--expect-database") !== databaseName) throw new Error("Backup requires --expect-database with the website target");
    const client = new MongoClient(config.mongoUri, { appName: "familydent-website-backup-readonly", serverSelectionTimeoutMS: 20_000 });
    try {
      await client.connect();
      const database = client.db(databaseName);
      const definitions = (await database.listCollections({}, { nameOnly: false }).toArray()).filter(info => info.type === "collection" && !info.name.startsWith("system."));
      const collections: Record<string, { options: unknown; indexes: unknown[]; documents: unknown[] }> = {};
      for (const info of definitions) collections[info.name] = { options: info.options, indexes: await database.collection(info.name).listIndexes().toArray(), documents: [] };
      const session = client.startSession();
      try {
        await session.withTransaction(async () => {
          for (const info of definitions) collections[info.name].documents = await database.collection(info.name).find({}, { session, maxTimeMS: 15_000 }).toArray();
        }, { readConcern: { level: "snapshot" } });
      } finally { await session.endSession(); }
      const plain = Buffer.from(BSON.EJSON.stringify({ version: 1, database: databaseName, capturedAt: new Date(), collections }, { relaxed: false }));
      const key = randomBytes(32), iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const ciphertext = Buffer.concat([cipher.update(gzipSync(plain)), cipher.final()]);
      const encrypted = Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
      const metadata = { version: 1, database: databaseName, encryption: "AES-256-GCM", compression: "gzip", format: "MongoDB Extended JSON", sha256: digest(plain), counts: Object.fromEntries(Object.entries(collections).map(([name, value]) => [name, value.documents.length])) };
      await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
      await writeFile(`${output}.key`, key, { flag: "wx", mode: 0o600, flush: true });
      await writeFile(`${output}.aes`, encrypted, { flag: "wx", mode: 0o600, flush: true });
      await writeFile(`${output}.json`, JSON.stringify(metadata, null, 2), { flag: "wx", mode: 0o600, flush: true });
      await verify(output);
    } finally { await client.close(); }
  }
} catch (error) {
  // Connection and server errors can contain private topology/credentials.
  console.error(JSON.stringify({ operation: "website-backup", error: error instanceof Error ? error.name : "BackupFailure", success: false }));
  process.exitCode = 1;
}
