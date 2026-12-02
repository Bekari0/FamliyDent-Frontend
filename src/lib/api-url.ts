/** API endpoints live at /api on the configured origin; never a relative hostname. */
export function normalizeApiBaseUrl(value: string): string {
  const input = value.trim().replace(/\/+$/, "");
  if (!input) return "";
  // Hosting dashboards sometimes supply only the public hostname.
  const candidate = /^[a-z\d.-]+(?::\d+)?$/i.test(input) ? `https://${input}` : input;
  let url: URL;
  try { url = new URL(candidate); }
  catch { throw new Error("VITE_API_URL must be an absolute API origin or public hostname"); }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/")
    throw new Error("VITE_API_URL must be an HTTPS origin without credentials, path, query or fragment (HTTP is allowed for loopback development)");
  return url.origin;
}
