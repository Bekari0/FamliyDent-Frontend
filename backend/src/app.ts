import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Connection } from "mongoose";
import { $ZodError } from "zod/v4/core";
import type { Logger } from "pino";
import type { AppConfig } from "./config/env.js";
import { backendRoot } from "./config/env.js";
import { createModels } from "./models/index.js";
import { authService } from "./modules/auth/service.js";
import { authRoutes } from "./modules/auth/routes.js";
import { applicationRoutes } from "./modules/applications/routes.js";
import { botRoutes } from "./modules/bot/routes.js";
import { adminRoutes } from "./modules/admin/routes.js";
import { contentRoutes } from "./modules/content/routes.js";
import { persistentLimiter } from "./middleware/rate-limit.js";
import { readinessProbe } from "./lib/readiness.js";
import { createLogger } from "./lib/logger.js";
import { HttpError, mongoCode, isDatabaseUnavailable } from "./lib/errors.js";

export function createApp({
  config,
  connection,
  logger = createLogger(config.LOG_LEVEL),
  applicationClock,
}: {
  config: AppConfig;
  connection: Connection;
  logger?: Logger;
  applicationClock?: () => Date;
}) {
  const app = express();
  const models = createModels(connection);
  const auth = authService(models, config);
  app.disable("x-powered-by");
  app.set("query parser", "simple");
  app.set(
    "trust proxy",
    config.TRUST_PROXY
      ? config.TRUST_PROXY.split(",").map((v) => v.trim())
      : false,
  );
  app.use(
    helmet({
      contentSecurityPolicy:
        config.NODE_ENV !== "production"
          ? false
          : {
              directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: [
                  "'self'",
                  "'unsafe-inline'",
                  "https://fonts.googleapis.com",
                ],
                fontSrc: ["'self'", "https://fonts.gstatic.com"],
                imgSrc: ["'self'", "data:", ...(config.MEDIA_BASE_URL ? [config.MEDIA_BASE_URL, ...config.mediaLegacyOrigins, "https://images.pexels.com", "https://cdn.jsdelivr.net", "https://static.2gis.com"] : ["https:"])],
                mediaSrc: ["'self'", ...(config.MEDIA_BASE_URL ? [config.MEDIA_BASE_URL, ...config.mediaLegacyOrigins] : ["https:"])],
                frameSrc: ["https://yandex.ru", "https://www.instagram.com"],
                connectSrc: ["'self'", ...config.origins],
                objectSrc: ["'none'"],
                frameAncestors: ["'none'"],
              },
            },
      strictTransportSecurity:
        config.NODE_ENV === "production"
          ? { maxAge: 31536000, includeSubDomains: true }
          : false,
    }),
  );
  app.use((request, response, next) => {
    const requestId = randomUUID();
    response.locals.requestId = requestId;
    response.setHeader("X-Request-Id", requestId);
    response.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    const start = Date.now();
    response.once("finish", () =>
      logger.info(
        {
          requestId,
          method: request.method,
          path: typeof request.route?.path === "string" ? request.route.path : "unmatched",
          status: response.statusCode,
          durationMs: Date.now() - start,
        },
        "request",
      ),
    );
    next();
  });
  if (config.REQUIRE_HTTPS_FOR_PRIVATE_API) {
    // Express derives secure from the direct connection or an explicitly trusted
    // reverse proxy. Do not treat arbitrary forwarded headers as HTTPS.
    app.use(
      ["/api/auth", "/api/admin", "/api/bookings", "/api/tourism-consultations"],
      (request, response, next) => {
        if (!request.secure) {
          response.set("Cache-Control", "no-store");
          throw new HttpError(403, "HTTPS_REQUIRED", "Для этого запроса требуется HTTPS");
        }
        next();
      },
    );
  }
  app.use("/api/content", (_request, response, next) => {
    // Shared caches must vary even when CORS declines an Origin or none is sent.
    response.vary("Origin");
    next();
  });
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, !origin || config.origins.includes(origin)),
      credentials: true,
      methods: ["GET", "POST", "PATCH", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token", "Idempotency-Key"],
      exposedHeaders: ["Date"],
      maxAge: 600,
    }),
  );
  app.use("/api", (_request, response, next) => {
    response.set("X-Robots-Tag", "noindex, follow");
    next();
  });
  app.get("/api/health/live", (_request, response) =>
    response.set("Cache-Control", "no-store").json({ ok: true }),
  );
  const databaseReady = readinessProbe(() => connection.db!.command({ ping: 1 }, { timeoutMS: 1500 }));
  app.get(["/api/health", "/api/health/ready"], async (_request, response) => {
    response.set("Cache-Control", "no-store");
    if (await databaseReady()) {
      response.json({
        ok: true,
        service: "familydent-backend",
        database: config.MONGODB_DATABASE,
      });
    } else {
      response.status(503).json({ ok: false });
    }
  });
  app.use("/api", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    if (connection.readyState !== 1)
      throw new HttpError(503, "DEPENDENCY_UNAVAILABLE", "Сервис временно недоступен");
    next();
  });
  app.use(contentRoutes(models, config));
  app.use(
    "/api",
    persistentLimiter(models, config.SESSION_SECRET, "global", 300, 60_000),
  );
  app.use(
    "/api/integrations/bot",
    express.raw({ type: "application/json", limit: "64kb" }),
    botRoutes(connection, models, config),
  );
  app.use(express.json({ limit: "64kb", strict: true }));
  app.use("/api", (request, _response, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const origin = request.get("Origin");
      if (
        (origin && !config.origins.includes(origin)) ||
        (!origin && config.NODE_ENV === "production")
      )
        throw new HttpError(
          403,
          "ORIGIN_FORBIDDEN",
          "Недопустимый источник запроса",
        );
      if (
        !request.is("application/json") ||
        !request.body ||
        typeof request.body !== "object" ||
        Array.isArray(request.body)
      )
        throw new HttpError(400, "JSON_REQUIRED", "Ожидается JSON-объект");
    }
    next();
  });
  const operatorCookies = cookieParser();
  app.use("/api/auth", operatorCookies, auth.optional, auth.csrf, authRoutes(models, config, auth));
  app.use("/api", applicationRoutes(connection, models, config, applicationClock));
  app.use("/api/admin", operatorCookies, auth.optional, auth.csrf, adminRoutes(connection, models, auth));
  app.use("/api", (_request, _response) => {
    throw new HttpError(404, "NOT_FOUND", "API endpoint не найден");
  });
  if (config.SERVE_FRONTEND) {
    const directory = path.resolve(backendRoot, config.FRONTEND_DIST);
    app.use((request, _response, next) => {
      let decoded: string;
      try {
        decoded = decodeURIComponent(request.path);
      } catch {
        throw new HttpError(400, "INVALID_PATH", "Некорректный путь");
      }
      if (decoded.split("/").some((segment) => segment.startsWith("."))) {
        throw new HttpError(404, "NOT_FOUND", "Ресурс не найден");
      }
      next();
    });
    app.use(
      express.static(directory, {
        index: false,
        redirect: false,
        maxAge: "1h",
        dotfiles: "deny",
        setHeaders(response, file) {
          if (path.dirname(file) === path.join(directory, "assets"))
            response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        },
      }),
    );
    app.get("/{*path}", (request, response, next) => {
      if (!request.accepts("html") || path.extname(request.path)) {
        next();
        return;
      }
      response.set("Cache-Control", "no-cache");
      const route = request.path.replace(/\/+$/, "").slice(1);
      const safe = /^(?:[a-z\d-]+(?:\/[a-z\d-]+)*)?$/i.test(route);
      const options = { root: directory, cacheControl: false };
      const sendNotFound = () => {
        response.status(404).set("X-Robots-Tag", "noindex, follow")
          .sendFile("404.html", options, error => { if (error) next(error); });
      };
      if (!safe) return sendNotFound();
      const aliases = new Map([
        ["people", "/doctors"], ["about/clinic-tour", "/about"], ["about/equipment", "/about"],
        ["academy", "/"], ["faq", "/#faq"],
      ]);
      const alias = aliases.get(route);
      if (alias) return response.redirect(301, alias);
      response.sendFile(route ? `${route}/index.html` : "index.html", options, error => {
        if (!error) return;
        if (!("status" in error) || error.status !== 404) return next(error);
        const category = /^(services|blog|doctors)\/[^/]+$/.exec(route)?.[1];
        if (!category) return sendNotFound();
        response.sendFile(`${category}-detail.html`, options,
          shellError => {
            if (!shellError) return;
            if ("status" in shellError && shellError.status === 404) return sendNotFound();
            next(shellError);
          });
      });
    });
  }
  app.use((_request, response) =>
    response.status(404).json({ error: "Ресурс не найден", code: "NOT_FOUND" }),
  );
  app.use(
    (
      error: unknown,
      _request: express.Request,
      response: express.Response,
      _next: express.NextFunction,
    ) => {
      let status = 500,
        code = "INTERNAL_ERROR",
        message = "Внутренняя ошибка сервера";
      if (error instanceof HttpError) {
        status = error.status;
        code = error.code;
        message = error.message;
      } else if (isDatabaseUnavailable(error)) {
        status = 503;
        code = "DEPENDENCY_UNAVAILABLE";
        message = "Сервис временно недоступен";
      } else if (error instanceof $ZodError) {
        status = 400;
        code = "VALIDATION_ERROR";
        message = "Проверьте заполненные поля";
      } else if (mongoCode(error) === 11000) {
        status = 409;
        code = "DUPLICATE";
        message = "Такая запись уже существует";
      } else if (
        mongoCode(error) === 121 ||
        (error instanceof Error &&
          ["ValidationError", "StrictModeError", "CastError"].includes(
            error.name,
          ))
      ) {
        status = 400;
        code = "VALIDATION_ERROR";
        message = "Некорректные данные";
      } else if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        [400, 413].includes(Number(error.status))
      ) {
        status = Number(error.status);
        code = status === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON";
        message = "Некорректный запрос";
      }
      if (status >= 500)
        logger.error(
          {
            requestId: response.locals.requestId,
            code,
            errorType: error instanceof Error ? error.name : "UnknownError",
          },
          "Request failed",
        );
      response
        .set("Cache-Control", "no-store")
        .status(status)
        .json({
          error: message,
          code,
          requestId: response.locals.requestId,
          ...(error instanceof $ZodError
            ? {
                fields: error.issues.map((issue) => ({
                  path: issue.path.join("."),
                  message: issue.code === "unrecognized_keys" ? "Неизвестные поля" : issue.message,
                })),
              }
            : {}),
        });
    },
  );
  return { app, models };
}
