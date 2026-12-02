import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export const mediaExtension = /\.(?:avif|webp|jpe?g|png|gif|svg|ico|mp4|webm|mov|m4v|ogg)(?:$|[?#])/i;
export const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
export type Reference = { source: string; line?: number; pointer?: string };
export type Asset = { localPath: string; bytes: number | null; sha256?: string; references: Reference[] };
export type Probe = { url: string; ok: boolean; status: number; contentType: string; bytes: number; sha256?: string; rangeSupported: boolean; error?: string; checkedAt: string };

export async function filesBelow(root: string): Promise<string[]> {
  const result: string[] = [];
  for (const entry of await readdir(root, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  })) {
    if (["node_modules", ".git", ".aws", ".codex", ".agents", "secrets", "backups", "exports", "data", "dist", "coverage", "test-results", "playwright-report"].includes(entry.name) || entry.isSymbolicLink()) continue;
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) result.push(...await filesBelow(target));
    else if (entry.isFile()) result.push(target);
  }
  return result.sort();
}

export function validKey(key: string): boolean {
  return !!key && !key.startsWith("/") && !/[\\?#\u0000-\u001f]/.test(key)
    && !key.split("/").some(part => !part || part === "." || part === "..")
    && !/^[a-z][a-z\d+.-]*:/i.test(key);
}

export function publicUrl(base: string, key: string): string {
  if (!validKey(key)) throw new Error("Invalid object key");
  const url = new URL(base);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) throw new Error("base-url must be HTTPS without credentials/query/fragment");
  return `${url.href.replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

export function candidateKeys(localPath: string): string[] {
  const full = localPath.replace(/^\//, "");
  const name = path.posix.basename(full);
  return [...new Set([full, name, full.replace(/\.(jpe?g|png)$/i, ".webp"), name.replace(/\.(jpe?g|png)$/i, ".webp")])];
}

export async function mapFour<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const output: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, async () => {
    while (next < items.length) { const i = next++; output[i] = await work(items[i]); }
  }));
  return output;
}

/** Read public assets and source text only. Env files and generated directories are excluded. */
export async function inventory(root: string, snapshot?: unknown) {
  const assets = new Map<string, Asset>();
  const external = new Map<string, Reference[]>();
  const add = (value: string, ref: Reference) => {
    if (!mediaExtension.test(value)) return;
    if (/^\/(images|videos|icons)\//.test(value)) {
      const localPath = value.split(/[?#]/)[0];
      if (!assets.has(localPath)) assets.set(localPath, { localPath, bytes: null, references: [] });
      assets.get(localPath)!.references.push(ref);
    } else if (/^https:\/\//.test(value)) {
      try {
        const url = new URL(value);
        if (url.username || url.password) return;
        url.search = ""; url.hash = "";
        const key = url.href;
        external.set(key, [...external.get(key) ?? [], ref]);
      } catch { /* Invalid source literals are not URLs. */ }
    }
  };
  for (const file of await filesBelow(path.join(root, "public"))) {
    if (!mediaExtension.test(file)) continue;
    const localPath = `/${path.relative(path.join(root, "public"), file).split(path.sep).join("/")}`;
    const bytes = await readFile(file);
    assets.set(localPath, { localPath, bytes: bytes.length, sha256: sha256(bytes), references: [] });
  }
  const scannedFiles: string[] = [];
  for (const file of await filesBelow(root)) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    if (/\.(?:test|spec)\.[jt]sx?$/.test(relative) || /(^|\/)tests\//.test(relative)) continue;
    if ((!/\.(?:tsx?|jsx?|mjs|cjs|css|scss|json|html|ya?ml|toml)$/i.test(file) && !/(?:^|\/)(?:Caddyfile|Dockerfile|\.env\.example)$/.test(relative))
      || /(?:^|\/)(?:package-lock\.json|\.env[^/]*)(?:$|\/)/.test(relative)
      || relative.startsWith("public/") || relative.startsWith("backend/scripts/lib/media-inventory")
      || relative === "backend/scripts/media-inventory.ts") continue;
    const statText = await readFile(file, "utf8");
    scannedFiles.push(relative);
    statText.split("\n").forEach((line, i) => {
      for (const match of line.matchAll(/(?:https:\/\/[^\s"'`<>)}]+|\/(?:images|videos|icons)\/[^\s"'`<>)}]+)/g)) add(match[0], { source: relative, line: i + 1 });
    });
  }
  const walk = (value: unknown, pointer: string) => {
    if (typeof value === "string") add(value, { source: "snapshot", pointer });
    else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${pointer}/${i}`));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, `${pointer}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`);
  };
  if (snapshot) walk(snapshot, "");
  return { assets: [...assets.values()].sort((a, b) => a.localPath.localeCompare(b.localPath)), external: [...external].map(([url, references]) => ({ url, references })), scannedFiles };
}
