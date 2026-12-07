import { Router } from "express";
import type { Connection } from "mongoose";
import type { AppConfig } from "../../config/env.js";
import type { Models } from "../../models/index.js";
import { HttpError } from "../../lib/errors.js";
import { sha256 } from "../../lib/crypto.js";
import { verifyBotSignature } from "./signature.js";

import { botEventInput, recordBotEvent } from "./events.js";

export function botRoutes(
  connection: Connection,
  models: Models,
  config: AppConfig,
) {
  const router = Router();
  router.post("/events", async (request, response) => {
    if (!config.BOT_ENABLED)
      throw new HttpError(
        503,
        "BOT_DISABLED",
        "Интеграция с ботом не настроена",
      );
    if (!Buffer.isBuffer(request.body))
      throw new HttpError(415, "JSON_REQUIRED", "Ожидается application/json");
    verifyBotSignature(
      config.BOT_WEBHOOK_SECRET,
      request.get("X-Bot-Timestamp"),
      request.get("X-Bot-Signature"),
      request.body,
    );
    let json: unknown;
    try {
      json = JSON.parse(request.body.toString("utf8"));
    } catch {
      throw new HttpError(400, "INVALID_JSON", "Некорректный JSON");
    }
    const input = botEventInput.parse(json);
    const result = await recordBotEvent(connection, models, input, sha256(request.body));
    response.json(result);
  });
  return router;
}
