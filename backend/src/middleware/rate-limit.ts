import { isIP } from "node:net";
import {
  ipKeyGenerator,
  rateLimit,
  type Store,
  type IncrementResponse,
} from "express-rate-limit";
import type { Models } from "../models/index.js";
import { hmac } from "../lib/crypto.js";
import { mongoCode } from "../lib/errors.js";

export function persistentLimiter(
  models: Models,
  secret: string,
  namespace: string,
  max: number,
  windowMs: number,
) {
  const store: Store = {
    localKeys: false,
    prefix: `${namespace}:`,
    async increment(key: string): Promise<IncrementResponse> {
      const window = Math.floor(Date.now() / windowMs);
      const _id = `${namespace}:${window}:${key}`;
      const resetAt = new Date((window + 1) * windowMs);
      let bucket;
      try {
        bucket = await models.rate_limits
          .findOneAndUpdate(
            { _id },
            {
              $inc: { count: 1 },
              $setOnInsert: {
                resetAt,
                expiresAt: new Date(resetAt.getTime() + windowMs),
              },
            },
            { upsert: true, returnDocument: "after", runValidators: true },
          )
          .lean();
      } catch (error) {
        if (mongoCode(error) !== 11000) throw error;
        bucket = await models.rate_limits
          .findOneAndUpdate(
            { _id },
            { $inc: { count: 1 } },
            { returnDocument: "after" },
          )
          .lean();
      }
      if (!bucket) throw new Error("Rate limit storage failed");
      return { totalHits: bucket.count, resetTime: resetAt };
    },
    async decrement() {},
    async resetKey() {},
  };
  return rateLimit({
    windowMs,
    limit: max,
    store,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator(request) {
      // Express resolves the trusted proxy chain. A malformed address uses the socket peer.
      const client = request.ip;
      const peer = request.socket.remoteAddress;
      const ip = client && isIP(client) ? client : peer;
      return hmac(secret, ip && isIP(ip) ? ipKeyGenerator(ip) : "unknown");
    },
    passOnStoreError: false,
    message: {
      error: "Слишком много запросов. Попробуйте позже",
      code: "RATE_LIMITED",
    },
  });
}
