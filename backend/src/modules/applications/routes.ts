import { Router } from "express";
import { z } from "zod";
import type { Connection } from "mongoose";
import type { AppConfig } from "../../config/env.js";
import type { Models } from "../../models/index.js";
import type { AuthService } from "../auth/service.js";
import { persistentLimiter } from "../../middleware/rate-limit.js";
import { createApplicationRecord } from "./service.js";
import { bookingInput, tourismInput } from "../../lib/form-input.js";

export function applicationRoutes(
  connection: Connection,
  models: Models,
  config: AppConfig,
  auth: AuthService,
) {
  const router = Router();
  const limit = persistentLimiter(
    models,
    config.SESSION_SECRET,
    "applications",
    10,
    15 * 60_000,
  );
  for (const [path, kind, input] of [
    ["/bookings", "booking", bookingInput],
    ["/tourism-consultations", "tourism_consultation", tourismInput],
  ] as const) {
    router.post(path, limit, async (request, response) => {
      const data = input.parse(request.body);
      const key = request.get("Idempotency-Key");
      if (key)
        z.string()
          .min(16)
          .max(128)
          .regex(/^[\w-]+$/)
          .parse(key);
      const userId = response.locals.auth?.userId;
      const result = await createApplicationRecord(
        connection,
        models,
        kind,
        { ...data, ...(userId ? { userId } : {}), requestIp: request.ip },
        config.SESSION_SECRET,
        key,
      );
      response.status(201).json({
        ok: true,
        id: result.id,
        status: "new",
        delivery: config.BOT_ENABLED ? "queued" : "pending_configuration",
      });
    });
  }
  router.get("/bookings/mine", auth.requireUser, async (_request, response) => {
    const data = await models.bookings
      .find({ userId: response.locals.auth.userId })
      .select("service doctor preferredDate status createdAt")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    response.set("Cache-Control", "no-store").json({ data });
  });
  return router;
}
