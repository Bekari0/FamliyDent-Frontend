/** Read-only verification of the external FML-005 bundle against the runtime contract. */
import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { MEDIA_FALLBACK_PATHS, MEDIA_VIDEO_POSTERS } from "@familydent/contracts/media-fallback-manifest";

const input = process.env.MEDIA_FALLBACK_DIR;
if (!input || !path.isAbsolute(input)) throw new Error("Set absolute MEDIA_FALLBACK_DIR");
const root = await realpath(input);
const manifest = JSON.parse(await readFile(path.join(root, "fallback-manifest.json"), "utf8"));
if (manifest.version !== 1) throw new Error("Unsupported manifest");
for (const [actual, expected] of [[manifest.mappings, MEDIA_FALLBACK_PATHS], [manifest.videoPosters, MEDIA_VIDEO_POSTERS]] as const) {
  if (!actual || Object.keys(actual).length !== Object.keys(expected).length) throw new Error("Mapping count mismatch");
  for (const [key, url] of Object.entries(expected)) {
    if (actual[key] !== url.slice("/fallback/".length)) throw new Error(`Mapping mismatch: ${key}`);
    const file = await realpath(path.join(root, actual[key]));
    if (!file.startsWith(root + path.sep) || !(await stat(file)).isFile()) throw new Error(`Unsafe or missing fallback: ${key}`);
  }
}
const sums = (await readFile(path.join(root, "SHA256SUMS"), "utf8")).trim().split("\n");
for (const line of sums) {
  const match = /^([a-f0-9]{64})  ([A-Za-z0-9._/-]+)$/.exec(line);
  if (!match || match[2].split("/").some(part => !part || part === "." || part === "..") || path.isAbsolute(match[2])) throw new Error("Unsafe checksum entry");
  const file = await realpath(path.join(root, match[2]));
  if (!file.startsWith(root + path.sep)) throw new Error("Checksum path escapes bundle");
  const digest = createHash("sha256").update(await readFile(file)).digest("hex");
  if (digest !== match[1]) throw new Error(`Checksum mismatch: ${match[2]}`);
}
for (const relative of [...Object.values(manifest.mappings), ...Object.values(manifest.videoPosters)] as string[]) {
  if (!sums.some(line => line.endsWith(`  ${relative}`))) throw new Error(`Missing checksum: ${relative}`);
}
console.log(`Verified ${Object.keys(manifest.mappings).length} R2 mappings, ${Object.keys(manifest.videoPosters).length} posters and ${sums.length} checksums`);
