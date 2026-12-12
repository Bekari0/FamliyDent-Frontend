import { Router } from "express";
import { z } from "zod";
import type { Connection } from "mongoose";
import type { AppConfig } from "../../config/env.js";
import type { Models } from "../../models/index.js";
import { persistentLimiter } from "../../middleware/rate-limit.js";
import { createApplicationRecord } from "./service.js";
import { bookingInput, tourismInput } from "@familydent/contracts/applications";

export function applicationRoutes(
  connection: Connection,
  models: Models,
  config: AppConfig,
  clock?: () => Date,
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
      const result = await createApplicationRecord(
        connection,
        models,
        kind,
        data,
        config.APPLICATION_IDEMPOTENCY_SECRET ?? config.SESSION_SECRET,
        key,
        clock,
      );
      response.status(201).json({
        ok: true,
        id: result.id,
        status: "new",
        delivery: config.BOT_ENABLED ? "queued" : "pending_configuration",
      });
    });
  }
  return router;
}
