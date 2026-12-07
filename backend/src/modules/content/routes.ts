import { Router } from "express";
import { isContentType } from "@familydent/contracts/content-fields";
import type { AppConfig } from "../../config/env.js";
import type { Models } from "../../models/index.js";
import { HttpError } from "../../lib/errors.js";
import { persistentLimiter } from "../../middleware/rate-limit.js";
import { readPublicContent } from "./service.js";

export function contentRoutes(models: Models, config: AppConfig) {
  const router = Router();
  const limit = persistentLimiter(models, config.SESSION_SECRET, "content", 300, 60_000);

  router.get("/api/content/:type", limit, async (request, response) => {
    const type = String(request.params.type);
    if (!isContentType(type))
      throw new HttpError(404, "CONTENT_NOT_FOUND", "Неизвестный тип контента");
    const fallbacks = new Map<string, string>();
    const data = await readPublicContent(models, type, {
      baseUrl: config.MEDIA_BASE_URL,
      legacyOrigins: config.mediaLegacyOrigins,
      fallbacks,
    });
    response.removeHeader("RateLimit");
    response.removeHeader("RateLimit-Policy");
    response
      .set("Cache-Control", "public, max-age=30, stale-while-revalidate=60")
      .json({ data, mediaFallbacks: Object.fromEntries(fallbacks) });
  });
  return router;
}
