/** Single-flight short cache protects MongoDB from public readiness polling. */
export function readinessProbe(ping: () => Promise<unknown>, ttlMs = 1000) {
  let cached: { ok: boolean; expiresAt: number } | undefined;
  let pending: Promise<boolean> | undefined;
  return async (): Promise<boolean> => {
    if (cached && Date.now() < cached.expiresAt) return cached.ok;
    if (!pending) pending = Promise.resolve().then(ping).then(() => true, () => false).then(ok => {
      cached = { ok, expiresAt: Date.now() + ttlMs };
      pending = undefined;
      return ok;
    });
    return pending;
  };
}
