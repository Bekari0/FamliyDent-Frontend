import { createHash } from "node:crypto";
import { BSON, ObjectId, type Db, type Document } from "mongodb";
import { isDeepStrictEqual } from "node:util";
import { assertWebsiteDatabase } from "../../src/database/schema.js";
import { isLocalMediaPath, objectUrl, mediaBaseUrl, type MediaManifest } from "@familydent/contracts/media-policy";
import { probePublicMedia, type MediaProbe } from "../../src/lib/media-probe.js";

export type MappingState = { cloudUrl?: unknown; status?: unknown; updatedAt?: unknown; references?: unknown };
export type MappingChange = {
  localPath: string; objectKey: string; cloudUrl: string; operation: "update" | "insert";
  id: ObjectId; before: MappingState | null; verification: MediaProbe;
  referencesAfter?: Document[];
};
export type ContentMediaChange = { collection: "services"; id: ObjectId; documentId: string; slug: string; field: "image"; before: string; after: string; previousUpdatedAt?: Date };
export type MigrationPlan = {
  version: 1; database: string; baseUrl: string; createdAt: string;
  changes: MappingChange[]; unresolved: { localPath: string; reason: string }[]; hash: string;
  contentChanges?: ContentMediaChange[];
};
export const serialize = (value: unknown) => BSON.EJSON.stringify(value, { relaxed: false });
export const deserialize = <T>(value: string): T => BSON.EJSON.parse(value, { relaxed: true }) as T;
export function planHash(plan: Omit<MigrationPlan, "hash"> | MigrationPlan): string {
  const { hash: _hash, ...body } = plan as MigrationPlan;
  return createHash("sha256").update(serialize(body)).digest("hex");
}
const state = (document: Document): MappingState => Object.fromEntries(
  ["cloudUrl", "status", "updatedAt", "references"].filter((key) => Object.hasOwn(document, key)).map((key) => [key, document[key]]),
);

export async function prepareMediaPlan(database: Db, manifest: MediaManifest, baseUrl: string, probe = probePublicMedia): Promise<MigrationPlan> {
  assertWebsiteDatabase(database.databaseName);
  const base = mediaBaseUrl(baseUrl);
  if (!base) throw new Error("A public media base URL is required");
  const records = await database.collection("media_assets").find({}).toArray();
  const byPath = new Map<string, Document>();
  for (const record of records) {
    if (byPath.has(record.localPath)) throw new Error("Duplicate media_assets.localPath; stop before migration");
    byPath.set(record.localPath, record);
  }
  const paths = [...new Set([...byPath.keys(), ...Object.keys(manifest)])].sort();
  const changes: MappingChange[] = [];
  const unresolved: MigrationPlan["unresolved"] = [];
  const checked = new Map<string, MediaProbe>();
  const contentChanges: ContentMediaChange[] = [];
  const sharedImage = "/images/services/DSC08274.webp";
  const separateImage = "/images/services/comprehensive-diagnostics.webp";
  if (manifest[separateImage]) {
    const service = await database.collection("services").findOne({ slug: "comprehensive-diagnostics" });
    if (service?.image === sharedImage) contentChanges.push({ collection: "services", id: service._id, documentId: service.id, slug: service.slug, field: "image", before: sharedImage, after: separateImage, previousUpdatedAt: service.updatedAt });
    else if (service && service.image !== separateImage) throw new Error("Comprehensive diagnostics image changed; review its mapping before preparing a plan");
  }
  for (const localPath of paths) {
    if (!isLocalMediaPath(localPath)) {
      unresolved.push({ localPath, reason: "Not a supported local media path; content documents will not be rewritten" }); continue;
    }
    const objectKey = manifest[localPath];
    if (!objectKey) { unresolved.push({ localPath, reason: "No reviewed mapping" }); continue; }
    const cloudUrl = objectUrl(base, objectKey);
    let verification = checked.get(cloudUrl);
    if (!verification) {
      verification = await probe(cloudUrl, { baseUrl: base, video: /\.(mp4|webm)$/i.test(objectKey) });
      checked.set(cloudUrl, verification);
    }
    if (!verification.ok) { unresolved.push({ localPath, reason: verification.error ?? "HTTP verification failed" }); continue; }
    const record = byPath.get(localPath);
    let referencesAfter: Document[] | undefined;
    const relink = contentChanges[0];
    if (relink && localPath === sharedImage && record) referencesAfter = (record.references ?? []).filter((reference: Document) => !(reference.collection === "services" && reference.documentId === relink.documentId && reference.field === "image"));
    if (relink && localPath === separateImage) referencesAfter = [...(record?.references ?? []).filter((reference: Document) => !(reference.collection === "services" && reference.documentId === relink.documentId && reference.field === "image")), { collection: "services", documentId: relink.documentId, field: "image" }];
    if (record?.cloudUrl === cloudUrl && record.status === "ready" &&
        (referencesAfter === undefined || isDeepStrictEqual(record.references, referencesAfter)) &&
        !(relink && localPath === separateImage)) continue;
    changes.push({ localPath, objectKey, cloudUrl, operation: record ? "update" : "insert", id: record?._id ?? new ObjectId(), before: record ? state(record) : null, verification, ...(referencesAfter ? { referencesAfter } : {}) });
  }
  if (contentChanges.some(change => !changes.some(row => row.localPath === change.after))) throw new Error("Relink destination was not verified; no partial plan allowed");
  const plan: MigrationPlan = { version: 1, database: database.databaseName, baseUrl: base, createdAt: new Date().toISOString(), changes, contentChanges, unresolved, hash: "" };
  plan.hash = planHash(plan);
  return plan;
}

export function validatePlan(plan: MigrationPlan, expectedDatabase: string, approvedHash: string): void {
  assertWebsiteDatabase(expectedDatabase);
  if (plan.version !== 1 || plan.database !== expectedDatabase || plan.hash !== approvedHash || planHash(plan) !== approvedHash)
    throw new Error("Plan hash or target database does not match approval");
  if (!plan.baseUrl || mediaBaseUrl(plan.baseUrl) !== plan.baseUrl) throw new Error("Invalid plan base URL");
  const ids = new Set<string>(); const paths = new Set<string>();
  for (const row of plan.changes) {
    if (!isLocalMediaPath(row.localPath) || paths.has(row.localPath) || ids.has(String(row.id)) ||
        row.cloudUrl !== objectUrl(plan.baseUrl, row.objectKey) || !row.verification.ok || !row.verification.sha256 ||
        (row.verification.contentType.startsWith("video/") && !row.verification.rangeSupported) ||
        !["update", "insert"].includes(row.operation) || (row.operation === "insert") !== (row.before === null))
      throw new Error("Invalid or duplicated mapping change");
    if (row.before && Object.keys(row.before).some(key => !["cloudUrl", "status", "updatedAt", "references"].includes(key)))
      throw new Error("Backup contains fields outside mapping scope");
    ids.add(String(row.id)); paths.add(row.localPath);
  }
  for (const change of plan.contentChanges ?? []) {
    if (change.collection !== "services" || change.field !== "image" || change.slug !== "comprehensive-diagnostics" ||
        change.before !== "/images/services/DSC08274.webp" || change.after !== "/images/services/comprehensive-diagnostics.webp" || !paths.has(change.after))
      throw new Error("Unapproved content media relink");
  }
}

export async function applyMediaPlan(database: Db, plan: MigrationPlan, expectedDatabase: string, approvedHash: string, appliedAt: Date, probe = probePublicMedia) {
  validatePlan(plan, expectedDatabase, approvedHash);
  if (database.databaseName !== expectedDatabase) throw new Error("Connected to a different target database");
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, plan.changes.length) }, async () => {
    while (next < plan.changes.length) {
      const row = plan.changes[next++];
      const verification = await probe(row.cloudUrl, { baseUrl: plan.baseUrl, video: row.verification.contentType.startsWith("video/") });
      if (!verification.ok || verification.sha256 !== row.verification.sha256) throw new Error(`Object changed or unavailable: ${row.localPath}`);
    }
  }));
  const session = database.client.startSession();
  try {
    await session.withTransaction(async () => {
      const collection = database.collection("media_assets");
      for (const row of plan.changes) {
        const current = await collection.findOne({ localPath: row.localPath }, { session });
        if (row.operation === "insert") {
          if (current) throw new Error(`Mapping was concurrently created: ${row.localPath}`);
          await collection.insertOne({ _id: row.id, localPath: row.localPath, cloudUrl: row.cloudUrl, status: "ready", references: row.referencesAfter ?? [], createdAt: appliedAt, updatedAt: appliedAt }, { session });
        } else {
          if (!current || String(current._id) !== String(row.id) || !isDeepStrictEqual(state(current), row.before))
            throw new Error(`Mapping changed since dry-run: ${row.localPath}`);
          await collection.updateOne({ _id: row.id }, { $set: { cloudUrl: row.cloudUrl, status: "ready", updatedAt: appliedAt, ...(row.referencesAfter ? { references: row.referencesAfter } : {}) } }, { session });
        }
      }
      for (const change of plan.contentChanges ?? []) {
        const result = await database.collection(change.collection).updateOne({ _id: change.id, id: change.documentId, slug: change.slug, image: change.before, ...(change.previousUpdatedAt ? { updatedAt: change.previousUpdatedAt } : { updatedAt: { $exists: false } }) }, { $set: { image: change.after, updatedAt: appliedAt } }, { session });
        if (result.matchedCount !== 1) throw new Error("Service changed since media dry-run");
      }
    });
  } finally { await session.endSession(); }
}

export async function rollbackMediaPlan(database: Db, plan: MigrationPlan, receipt: { planHash: string; database: string; appliedAt: Date }, expectedDatabase: string, approvedHash: string) {
  validatePlan(plan, expectedDatabase, approvedHash);
  if (database.databaseName !== expectedDatabase || receipt.database !== expectedDatabase || receipt.planHash !== plan.hash)
    throw new Error("Rollback receipt does not match target and plan");
  const session = database.client.startSession();
  try {
    await session.withTransaction(async () => {
      const collection = database.collection("media_assets");
      for (const change of plan.contentChanges ?? []) {
        const result = await database.collection(change.collection).updateOne({ _id: change.id, id: change.documentId, slug: change.slug, image: change.after, updatedAt: receipt.appliedAt }, {
          $set: { image: change.before, ...(change.previousUpdatedAt ? { updatedAt: change.previousUpdatedAt } : {}) },
          ...(!change.previousUpdatedAt ? { $unset: { updatedAt: "" } } : {}),
        }, { session });
        if (result.matchedCount !== 1) throw new Error("Refusing rollback of a service edited after migration");
      }
      for (const row of plan.changes) {
        const current = await collection.findOne({ _id: row.id }, { session });
        if (!current || current.localPath !== row.localPath || current.cloudUrl !== row.cloudUrl || current.status !== "ready" || !isDeepStrictEqual(current.updatedAt, receipt.appliedAt))
          throw new Error(`Refusing to overwrite post-migration changes: ${row.localPath}`);
        const expectedReferences = row.referencesAfter ?? (row.operation === "insert" ? [] : row.before?.references);
        if (!isDeepStrictEqual(current.references, expectedReferences))
          throw new Error(`Mapping references changed after migration: ${row.localPath}`);
        if (row.operation === "insert") {
          if (!isDeepStrictEqual(current.references, row.referencesAfter ?? [])) throw new Error("New mapping gained references; manual rollback review required");
          await collection.deleteOne({ _id: row.id }, { session });
        } else {
          const previous = row.before!;
          const unset = Object.fromEntries(["cloudUrl", "status", "updatedAt", "references"].filter((key) => !Object.hasOwn(previous, key)).map((key) => [key, ""]));
          await collection.updateOne({ _id: row.id }, { $set: previous, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { session });
        }
      }
    });
  } finally { await session.endSession(); }
}
