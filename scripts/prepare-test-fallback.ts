/** Synthetic browser fixtures only: never deploy this directory as real fallback media. */
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { FALLBACK_PUBLIC_PATHS } from "@familydent/contracts/media-fallback-manifest";

const target = process.env.MEDIA_FALLBACK_DIR;
if (!target || !path.isAbsolute(target)) throw new Error("Set absolute MEDIA_FALLBACK_DIR outside this repository");
await mkdir(target, { recursive: true });
const root = await realpath(target), repository = await realpath(process.cwd());
if (root === repository || root.startsWith(repository + path.sep)) throw new Error("Test fixtures must stay outside the repository");
const marker = path.join(root, "SYNTHETIC-TEST-FIXTURES.txt");
// Require a new empty directory; never overwrite a real fallback bundle.
const { readdir } = await import("node:fs/promises");
if ((await readdir(root)).length) throw new Error("Use an empty external directory for synthetic test fixtures");
const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const image = path.join(root, "test-image.webp"), video = path.join(root, "test-video.mp4");
execFileSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", "color=c=gray:s=320x180", "-frames:v", "1", image]);
execFileSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", "color=c=gray:s=320x180:r=15", "-t", "12", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", video]);
for (const url of FALLBACK_PUBLIC_PATHS) {
  const destination = path.join(root, url.slice("/fallback/".length));
  await mkdir(path.dirname(destination), { recursive: true });
  await copyFile(url.endsWith(".mp4") ? video : image, destination);
}
await rm(image); await rm(video);
await writeFile(marker, "Synthetic gray media for isolated CI only. NOT production fallback assets.\n");
console.log(`Prepared ${FALLBACK_PUBLIC_PATHS.size} synthetic fixtures outside the repository`);
