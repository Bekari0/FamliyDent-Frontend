import { createHash } from "node:crypto";
import { mediaBaseUrl, safeObjectKey } from "@familydent/contracts/media-policy";

export type MediaProbe = {
  url: string; ok: boolean; status: number; contentType: string; bytes: number;
  sha256?: string; rangeSupported: boolean; error?: string; checkedAt: string;
};
const browserAgent = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

export async function probePublicMedia(
  value: string,
  { baseUrl, video = false, fetcher = fetch }: { baseUrl: string; video?: boolean; fetcher?: typeof fetch },
): Promise<MediaProbe> {
  const report: MediaProbe = { url: value, ok: false, status: 0, contentType: "", bytes: 0, rangeSupported: false, checkedAt: new Date().toISOString() };
  try {
    const base = mediaBaseUrl(baseUrl);
    const url = new URL(value);
    if (url.origin !== base || url.username || url.password || url.search || url.hash || !safeObjectKey(url.pathname.slice(1)))
      throw new Error("URL is outside the configured public media origin");
    const options = { redirect: "error" as const, headers: { "User-Agent": browserAgent }, signal: AbortSignal.timeout(30_000) };
    const head = await fetcher(url, { ...options, method: "HEAD" });
    report.status = head.status;
    if (!head.ok) throw new Error(`HEAD_${head.status}`);
    const expectedType = head.headers.get("content-type")?.split(";")[0].toLowerCase() ?? "";
    if (!(video ? expectedType.startsWith("video/") : expectedType.startsWith("image/"))) throw new Error("Unexpected Content-Type");
    const maximum = video ? 100 * 1024 * 1024 : 20 * 1024 * 1024;
    const declared = Number(head.headers.get("content-length"));
    if (!Number.isSafeInteger(declared) || declared <= 0 || declared > maximum) throw new Error("Missing or excessive Content-Length");
    const response = await fetcher(url, { ...options, signal: AbortSignal.timeout(60_000) });
    report.status = response.status;
    report.contentType = response.headers.get("content-type")?.split(";")[0].toLowerCase() ?? "";
    if (response.status !== 200 || report.contentType !== expectedType) {
      await response.body?.cancel(); throw new Error("GET response differs from HEAD");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Missing media body");
    const hash = createHash("sha256"); let prefix = Buffer.alloc(0);
    try {
      while (true) {
        const { done, value: chunk } = await reader.read(); if (done) break;
        report.bytes += chunk.byteLength;
        if (report.bytes > maximum) throw new Error("Media exceeds size limit");
        hash.update(chunk);
        if (prefix.length < 512) prefix = Buffer.concat([prefix, chunk]).subarray(0, 512);
      }
    } finally { await reader.cancel().catch(() => {}); }
    if (report.bytes !== declared) throw new Error("Media length mismatch");
    const signature = prefix.toString("ascii");
    const validSignature = video
      ? (report.contentType === "video/mp4" && signature.slice(4, 8) === "ftyp") || (report.contentType === "video/webm" && prefix.subarray(0, 4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])))
      : (report.contentType === "image/webp" && signature.startsWith("RIFF") && signature.slice(8, 12) === "WEBP") ||
        (report.contentType === "image/jpeg" && prefix[0] === 0xff && prefix[1] === 0xd8) ||
        (report.contentType === "image/png" && prefix.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
        (report.contentType === "image/avif" && signature.slice(4,8) === "ftyp" && /avif|avis/.test(signature.slice(8,40))) ||
        (report.contentType === "image/gif" && /^GIF8[79]a/.test(signature));
    if (!validSignature) throw new Error("Content-Type does not match media signature");
    report.sha256 = hash.digest("hex");
    if (video) {
      const range = await fetcher(url, { ...options, signal: AbortSignal.timeout(15_000), headers: { ...options.headers, Range: "bytes=0-31" } });
      try {
        report.rangeSupported = range.status === 206 && range.headers.get("content-range") === `bytes 0-31/${declared}`;
        if (!report.rangeSupported) throw new Error("Video byte range is not supported");
        const reader = range.body?.getReader();
        if (!reader) throw new Error("Missing range body");
        let body = Buffer.alloc(0);
        try {
          while (true) {
            const chunk = await reader.read(); if (chunk.done) break;
            if (body.length + chunk.value.byteLength > 32) throw new Error("Excessive range body");
            body = Buffer.concat([body, chunk.value]);
          }
        } finally { await reader.cancel().catch(() => {}); }
        if (body.length !== 32 || !body.equals(prefix.subarray(0, 32))) throw new Error("Range bytes differ from complete object");
      } finally { await range.body?.cancel().catch(() => {}); }
    }
    report.ok = true;
  } catch (error) {
    report.error = error instanceof Error ? error.message.replace(/https?:\/\/\S+/g, "[URL]") : "Media verification failed";
  }
  return report;
}
