import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { FALLBACK_PUBLIC_PATHS } from "@familydent/contracts/media-fallback-manifest";

// Local dev/preview only. Production serves the same allowlisted bundle through Caddy.
export function mediaFallbackPlugin(directory: string): Plugin {
  const serve = async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const pathname = (request.url ?? "").split("?")[0];
    if (!pathname.startsWith("/fallback/")) return next();
    const fail = (status: number) => { response.statusCode = status; response.end(); };
    if (!["GET", "HEAD"].includes(request.method ?? "")) return fail(405);
    if (!directory || !FALLBACK_PUBLIC_PATHS.has(pathname)) return fail(404);
    try {
      const root = await realpath(directory);
      const file = await realpath(path.join(root, pathname.slice("/fallback/".length)));
      if (!file.startsWith(root + path.sep)) return fail(404);
      const metadata = await stat(file);
      if (!metadata.isFile()) return fail(404);
      response.setHeader("Content-Type", file.endsWith(".mp4") ? "video/mp4" : "image/webp");
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cache-Control", "public, max-age=3600");
      response.setHeader("Accept-Ranges", "bytes");
      let start = 0, end = metadata.size - 1;
      if (request.headers.range) {
        const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
        if (!range || (!range[1] && !range[2])) {
          response.setHeader("Content-Range", `bytes */${metadata.size}`); return fail(416);
        }
        if (!range[1]) start = Math.max(0, metadata.size - Number(range[2]));
        else { start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); }
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end) {
          response.setHeader("Content-Range", `bytes */${metadata.size}`); return fail(416);
        }
        response.statusCode = 206;
        response.setHeader("Content-Range", `bytes ${start}-${end}/${metadata.size}`);
      }
      response.setHeader("Content-Length", end - start + 1);
      if (request.method === "HEAD") return response.end();
      const stream = createReadStream(file, { start, end });
      stream.on("error", () => response.destroy());
      response.on("close", () => stream.destroy());
      stream.pipe(response);
    } catch { fail(404); }
  };
  return {
    name: "external-media-fallback",
    configureServer(server) { server.middlewares.use((req, res, next) => { void serve(req, res, next); }); },
    configurePreviewServer(server) { server.middlewares.use((req, res, next) => { void serve(req, res, next); }); },
  };
}
