import { MongoClient } from "mongodb";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { config } from "../src/config/env.js";
import { MEDIA_MANIFEST } from "@familydent/contracts/media-manifest";
import { isLocalMediaPath, mediaBaseUrl } from "@familydent/contracts/media-policy";
import { prepareMediaPlan, applyMediaPlan, rollbackMediaPlan, serialize, deserialize, validatePlan, type MigrationPlan } from "./lib/media-migration.js";

// Read-only by default. A reviewed plan, target and explicit hash are required to write.
const args = process.argv.slice(2);
function option(name: string) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }
const applying = args.includes("--apply"), rollingBack = args.includes("--rollback");
if (applying && rollingBack) throw new Error("Choose apply or rollback, not both");
const output = path.resolve(option("--output") ?? "backups/media/dry-run.json");
const manifestPath = option("--manifest");
const baseUrl = option("--base-url") ?? process.env.MEDIA_BASE_URL ?? "";
const target = config.databaseName;
const expected = option("--expect-database"), approval = option("--approve"), planPath = option("--plan");
if ((applying || rollingBack) && (!expected || !approval || !planPath || expected !== target))
  throw new Error("Writes require --plan PATH --expect-database NAME --approve PLAN_HASH; first review a dry-run");
const client = new MongoClient(config.mongoUri, { appName: "familydent-media-mapping", serverSelectionTimeoutMS: 10_000 });
try {
  await client.connect(); const database = client.db(target);
  if (applying || rollingBack) {
    const plan = deserialize<MigrationPlan>(await readFile(path.resolve(planPath!), "utf8"));
    validatePlan(plan, expected!, approval!);
    const backupPath = path.resolve(option("--backup") ?? `backups/media/${plan.hash}.backup.json`);
    const receiptPath = `${backupPath}.receipt.json`;
    if (rollingBack) {
      const backup = deserialize<MigrationPlan>(await readFile(backupPath, "utf8"));
      if (backup.hash !== plan.hash) throw new Error("Backup does not match plan");
      const receipt = deserialize<{ planHash: string; database: string; appliedAt: Date }>(await readFile(receiptPath, "utf8"));
      await rollbackMediaPlan(database, backup, receipt, expected!, approval!);
      console.log(JSON.stringify({ operation: "rollback", database: target, count: plan.changes.length }));
    } else {
      await mkdir(path.dirname(backupPath), { recursive: true, mode: 0o700 });
      await writeFile(backupPath, serialize(plan), { mode: 0o600, flag: "wx", flush: true });
      const receipt = { planHash: plan.hash, database: target, appliedAt: new Date(), state: "prepared" };
      // Persist the exact write timestamp before committing, including for crash recovery.
      await writeFile(receiptPath, serialize(receipt), { mode: 0o600, flag: "wx", flush: true });
      await applyMediaPlan(database, plan, expected!, approval!, receipt.appliedAt);
      await writeFile(`${backupPath}.committed.json`, serialize({ ...receipt, state: "committed" }), { mode: 0o600, flag: "wx", flush: true });
      console.log(JSON.stringify({ operation: "apply", database: target, count: plan.changes.length, backupPath, receiptPath }));
    }
  } else {
    let manifest = MEDIA_MANIFEST;
    if (manifestPath) {
      const parsed = JSON.parse(await readFile(path.resolve(manifestPath), "utf8")) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.entries(parsed).some(([local, key]) => !isLocalMediaPath(local) || typeof key !== "string"))
        throw new Error("Manifest must be an explicitly reviewed localPath -> objectKey JSON object");
      manifest = parsed as Record<string, string>;
    }
    if (args[0]?.startsWith("/")) {
      const [localPath, urlValue] = args;
      if (!isLocalMediaPath(localPath)) throw new Error("Unsupported local media path");
      const url = new URL(urlValue), base = mediaBaseUrl(baseUrl);
      if (!base || url.origin !== base || url.search || url.hash || url.username || url.password) throw new Error("Single mapping requires a URL on MEDIA_BASE_URL");
      manifest = { [localPath]: url.pathname.slice(1) };
    }
    const plan = await prepareMediaPlan(database, manifest, baseUrl);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    await writeFile(output, serialize(plan), { mode: 0o600, flush: true });
    console.table(plan.changes.map((row) => ({ operation: row.operation, oldPath: row.localPath, cloudUrl: row.cloudUrl, http: row.verification.status, type: row.verification.contentType })));
    console.table(plan.contentChanges ?? []);
    console.log(JSON.stringify({ operation: "dry-run", database: target, changes: plan.changes.length, contentImageChanges: plan.contentChanges?.length ?? 0, unresolved: plan.unresolved.length, planHash: plan.hash, output, databaseWrites: 0 }));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, "[REDACTED]") : "Media operation failed"); process.exitCode = 1;
} finally { await client.close(); }
