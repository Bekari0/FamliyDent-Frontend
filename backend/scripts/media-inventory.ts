/** Read-only FML004 inventory. No dotenv, database connections or cloud writes. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { candidateKeys, inventory, mapFour, publicUrl, validKey, type Probe } from "./lib/media-inventory.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const options: Record<string, string> = {};
let probe = false;
for (let i = 0; i < args.length; i++) {
  const flag = args[i];
  if (flag === "--probe") { probe = true; continue; }
  if (!["--base-url", "--objects", "--mapping", "--output", "--snapshot"].includes(flag) || !args[i + 1] || args[i + 1].startsWith("--")) throw new Error("Usage: media-inventory.ts [--snapshot JSON] [--objects JSON] [--mapping JSON] [--probe --base-url HTTPS] --output DIR");
  options[flag.slice(2)] = args[++i];
}
const readJson = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, "utf8"));
const baseUrl = options["base-url"];
if (probe && !baseUrl) throw new Error("--probe requires --base-url");
if (baseUrl) publicUrl(baseUrl, "validation");
const snapshot = options.snapshot ? await readJson(options.snapshot) : undefined;
if (snapshot) {
  const db = (snapshot as Record<string, unknown>).database;
  if (typeof db !== "string" || !/^familydent_web(?:_[a-z0-9_-]+)?$/.test(db)) throw new Error("Snapshot must declare website-only database familydent_web or familydent_web_*");
  if (!(snapshot as Record<string, unknown>).content || typeof (snapshot as Record<string, unknown>).content !== "object") throw new Error("Snapshot must contain content object; do not supply user/application data");
}
const objectsInput = options.objects ? await readJson(options.objects) : undefined;
if (objectsInput !== undefined && (!Array.isArray(objectsInput) || objectsInput.some(k => typeof k !== "string" || !validKey(k)))) throw new Error("--objects must be JSON string[] of exact bucket keys");
const objectKeys = objectsInput as string[] | undefined;
const mappingInput = options.mapping ? await readJson(options.mapping) : {};
if (!mappingInput || typeof mappingInput !== "object" || Array.isArray(mappingInput)
  || Object.entries(mappingInput).some(([old, key]) => !/^\/(images|videos|icons)\//.test(old) || typeof key !== "string" || !validKey(key))) throw new Error("--mapping must be JSON object { '/images/old.jpg': 'exact/key.webp' }; entries assert reviewed identity");
const explicit = mappingInput as Record<string, string>;
const result = await inventory(root, snapshot ? { content: (snapshot as Record<string, unknown>).content, media: (snapshot as Record<string, unknown>).media } : undefined);
const rows = result.assets.map(asset => {
  const keys = explicit[asset.localPath] ? [explicit[asset.localPath]] : candidateKeys(asset.localPath).filter(key => validKey(key) && !/[${}]/.test(key) && (!objectKeys || objectKeys.includes(key)));
  return { ...asset, explicit: !!explicit[asset.localPath], candidates: keys.map(key => ({ key, url: baseUrl ? publicUrl(baseUrl, key) : null })) };
});
for (const old of Object.keys(explicit)) if (!result.assets.some(a => a.localPath === old)) throw new Error(`Mapping local path not inventoried: ${old}`);
const urls = [...new Set([
  ...rows.flatMap(row => row.candidates.flatMap(c => c.url ? [c.url] : [])),
  // A complete key list also allows byte-identical renamed objects to be found.
  ...(baseUrl ? (objectKeys ?? []).filter(key => /\.(?:avif|webp|jpe?g|png|gif|svg|ico|mp4|webm|mov|m4v|ogg)$/i.test(key)).map(key => publicUrl(baseUrl, key)) : []),
])];
let probes: Probe[] = [];
if (probe) {
  // Shared production safety implementation supplied by the parent integration.
  const modulePath = "../src/lib/media-probe.js";
  const { probePublicMedia } = await import(modulePath) as { probePublicMedia: (url: string, options: { baseUrl: string; video?: boolean }) => Promise<Probe> };
  probes = await mapFour(urls, url => probePublicMedia(url, { baseUrl: baseUrl!, video: /\.(mp4|webm|mov|m4v|ogg)$/i.test(new URL(url).pathname) }));
}
const byUrl = new Map(probes.map(p => [p.url, p]));
const candidates = rows.map(row => {
  const extra = !row.explicit && row.sha256 ? (objectKeys ?? []).filter(key => !row.candidates.some(c => c.key === key)
    && baseUrl && byUrl.get(publicUrl(baseUrl, key))?.sha256 === row.sha256).map(key => ({ key, url: publicUrl(baseUrl!, key) })) : [];
  const matches = [...row.candidates, ...extra].map(candidate => {
    const checked = candidate.url ? byUrl.get(candidate.url) : undefined;
    const identical = !!checked?.sha256 && !!row.sha256 && checked.sha256 === row.sha256;
    const validVideo = !/\.(mp4|webm|mov|m4v|ogg)$/i.test(candidate.key) || checked?.rangeSupported;
    const verified = !!checked?.ok && !!validVideo && (row.explicit || identical);
    return { ...candidate, status: verified ? "verified" : checked && !checked.ok ? "unavailable" : checked?.ok ? "needs-review" : "unverified", identity: row.explicit ? "explicit-reviewed-mapping" : identical ? "sha256-identical" : "name-candidate-only", probe: checked ?? null };
  });
  const verified = matches.filter(m => m.status === "verified");
  const selected = verified.length === 1 ? verified[0] : undefined;
  return { localPath: row.localPath, localExists: row.bytes !== null, status: selected ? "verified" : verified.length > 1 ? "ambiguous" : matches.length ? "unresolved" : "no-candidate", selectedKey: selected?.key ?? null, candidates: matches };
});
const media = snapshot && Array.isArray((snapshot as Record<string, unknown>).media) ? (snapshot as { media: Record<string, unknown>[] }).media : [];
const updates = candidates.filter(row => row.status === "verified").map(row => {
  const existing = media.filter(m => m.localPath === row.localPath);
  const chosen = row.candidates.find(c => c.key === row.selectedKey)!;
  return { localPath: row.localPath, objectKey: row.selectedKey, cloudUrl: chosen.url, verification: chosen.identity, sha256: chosen.probe?.sha256 ?? null, existingMappings: existing.map(m => ({ _id: m._id, cloudUrl: m.cloudUrl ?? null, status: m.status ?? null })), action: existing.length === 1 ? existing[0].cloudUrl === chosen.url && existing[0].status === "ready" ? "unchanged" : "update-existing" : existing.length > 1 ? "blocked-duplicate" : "no-existing-mapping" };
});
const output = path.resolve(options.output ?? "/tmp/familydent-media-inventory");
await mkdir(output, { recursive: true, mode: 0o700 });
const write = (name: string, data: unknown) => writeFile(path.join(output, name), JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
await write("inventory.json", { version: 1, createdAt: new Date().toISOString(), database: snapshot ? (snapshot as Record<string, unknown>).database : null, ...result });
await write("candidates.json", { version: 1, baseUrl: baseUrl ?? null, probed: probe, objectListProvided: !!objectKeys, note: "Public r2.dev cannot list objects. Candidates are proposals; converted bytes require reviewed explicit mapping. Probe validates signatures, not full image/video decoding.", candidates, probes });
await write("mapping-dryrun.json", { version: 1, dryRun: true, database: snapshot ? (snapshot as Record<string, unknown>).database : null, baseUrl: baseUrl ?? null, updates, unresolved: candidates.filter(c => c.status !== "verified").map(c => ({ localPath: c.localPath, status: c.status })), rollback: "existingMappings records previous URL/status only; parent must capture full mapping documents immediately before any approved update. No database changes performed." });
console.log(JSON.stringify({ output, localFiles: result.assets.filter(a => a.bytes !== null).length, referencedMissing: result.assets.filter(a => a.bytes === null).length, candidateUrls: urls.length, verified: candidates.filter(c => c.status === "verified").length, dryRunUpdates: updates.filter(u => u.action === "update-existing").length }));
