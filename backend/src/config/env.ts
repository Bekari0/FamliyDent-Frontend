import { config as dotenv } from "dotenv";
import { MongoClient } from "mongodb";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { isIP } from "node:net";
import { ConfigurationError } from "../lib/errors.js";
import { assertWebsiteDatabase, DEFAULT_DATABASE } from "../database/schema.js";
import { mediaBaseUrl } from "@familydent/contracts/media-policy";

export const backendRoot = fileURLToPath(new URL("../../", import.meta.url));
dotenv({ path: `${backendRoot}/.env`, quiet: true });

const boolean = z.enum(["true", "false"]).transform((v) => v === "true");
const settings = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.string().default("0.0.0.0"),
  MONGODB_URI: z.string().min(1),
  MONGODB_DATABASE: z
    .string()
    .default(DEFAULT_DATABASE)
    .transform(assertWebsiteDatabase),
  APP_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://127.0.0.1:3000"),
  TRUST_PROXY: z.string().default(""),
  SESSION_SECRET: z.string().min(32),
  APPLICATION_IDEMPOTENCY_SECRET: z.string().min(32).optional(),
  SESSION_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  SESSION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  LOG_LEVEL: z
    .enum(["silent", "fatal", "error", "warn", "info", "debug"])
    .default("info"),
  SERVE_FRONTEND: boolean.default(false),
  FRONTEND_DIST: z.string().default("../dist"),
  MEDIA_BASE_URL: z.string().default("").transform(mediaBaseUrl),
  MEDIA_LEGACY_ORIGINS: z.string().default(""),
  WORKER_ENABLED: boolean.default(true),
  BOT_ENABLED: boolean.default(false),
  BOT_API_URL: z.string().default(""),
  BOT_API_TOKEN: z.string().default(""),
  BOT_DELIVERY_NOT_BEFORE: z.string().default(""),
  BOT_SIGNING_SECRET: z.string().default(""),
  BOT_WEBHOOK_SECRET: z.string().default(""),
  BOT_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(10_000),
  BOT_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(8),
  INTEGRATIONS_ALLOW_HTTP: boolean.default(false),
});

export function integrationUrl(value: string, allowHttp: boolean): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigurationError("Invalid integration URL");
  }
  if (
    url.username ||
    url.password ||
    url.hash ||
    url.search ||
    !["https:", ...(allowHttp ? ["http:"] : [])].includes(url.protocol)
  ) {
    throw new ConfigurationError(
      "Integration URLs must use HTTPS, contain no credentials, query parameters, or fragments",
    );
  }
  return url;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = settings.safeParse(env);
  if (!parsed.success)
    throw new ConfigurationError(
      `Invalid backend configuration: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    );
  const value = parsed.data;
  const origins = value.APP_ORIGINS.split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  if (
    !origins.length ||
    origins.some((v) => {
      try {
        const u = new URL(v);
        return u.origin !== v || !["https:", "http:"].includes(u.protocol);
      } catch {
        return true;
      }
    })
  )
    throw new ConfigurationError("APP_ORIGINS must list exact HTTP(S) origins");
  if (
    value.NODE_ENV === "production" &&
    (origins.some((origin) => !origin.startsWith("https://")) ||
      [value.SESSION_SECRET, value.APPLICATION_IDEMPOTENCY_SECRET].some(
        secret => secret && /^(change|example|development)/i.test(secret),
      ))
  ) {
    throw new ConfigurationError(
      "Production requires HTTPS origins and non-example server secrets",
    );
  }
  if (value.NODE_ENV === "production") {
    let options: MongoClient["options"];
    try {
      options = new MongoClient(value.MONGODB_URI).options;
    } catch {
      throw new ConfigurationError("Invalid production MongoDB connection configuration");
    }
    if (options.tls === false || options.rejectUnauthorized === false || options.checkServerIdentity)
      throw new ConfigurationError("Production MongoDB connections must not disable TLS or certificate validation");
  }
  if (value.SESSION_SAME_SITE === "none" && value.NODE_ENV !== "production")
    throw new ConfigurationError("SESSION_SAME_SITE=none requires production HTTPS and Secure cookies");
  if (/^(true|\d+)$/.test(value.TRUST_PROXY))
    throw new ConfigurationError(
      "TRUST_PROXY must specify trusted IPs/CIDRs, not a hop count or true",
    );
  if (
    value.TRUST_PROXY &&
    value.TRUST_PROXY.split(",").some((entry) => {
      const [address, mask, ...extra] = entry.trim().split("/");
      const family = isIP(address);
      return (
        !family ||
        extra.length > 0 ||
        (mask !== undefined &&
          (!/^\d+$/.test(mask) || Number(mask) === 0 || Number(mask) > (family === 4 ? 32 : 128)))
      );
    })
  )
    throw new ConfigurationError("TRUST_PROXY must contain valid IPs or CIDRs");
  let botDeliveryNotBefore: Date | undefined;
  if (value.BOT_ENABLED) {
    const production = value.NODE_ENV === "production";
    integrationUrl(value.BOT_API_URL, !production && value.INTEGRATIONS_ALLOW_HTTP);
    if (production || value.BOT_DELIVERY_NOT_BEFORE) {
      const cutoff = z.iso.datetime().safeParse(value.BOT_DELIVERY_NOT_BEFORE);
      if (!cutoff.success || Date.parse(cutoff.data) > Date.now())
        throw new ConfigurationError("Enabled bot requires BOT_DELIVERY_NOT_BEFORE as a UTC timestamp not in the future");
      botDeliveryNotBefore = new Date(cutoff.data);
    }
    if (
      value.BOT_SIGNING_SECRET.length < 32 ||
      value.BOT_WEBHOOK_SECRET.length < 32
    )
      throw new ConfigurationError(
        "Enabled bot integration requires distinct signing and webhook secrets of at least 32 characters",
      );
    if (value.BOT_SIGNING_SECRET === value.BOT_WEBHOOK_SECRET)
      throw new ConfigurationError(
        "Use different secrets for outgoing bot requests and incoming webhooks",
      );
  }
  const mediaLegacyOrigins = value.MEDIA_LEGACY_ORIGINS.split(",")
    .map((origin) => origin.trim()).filter(Boolean).map(mediaBaseUrl);
  return { ...value, origins, mediaLegacyOrigins, botDeliveryNotBefore };
}

export type AppConfig = ReturnType<typeof readConfig>;

// Provisioning commands use these getters without requiring unrelated integration settings.
export const config = {
  get mongoUri() {
    if (!process.env.MONGODB_URI)
      throw new ConfigurationError("MONGODB_URI is required");
    return process.env.MONGODB_URI;
  },
  get databaseName() {
    return assertWebsiteDatabase(
      process.env.MONGODB_DATABASE || DEFAULT_DATABASE,
    );
  },
  get port() {
    return Number(process.env.PORT || 8787);
  },
};
