import { Router } from "express";
import type { Connection } from "mongoose";
import { z } from "zod";
import type { Models } from "../../models/index.js";
import type { AuthService } from "../auth/service.js";
import { applicationCollection } from "../applications/service.js";
import { contentDefinitions, isContentType, type ContentType } from "../../database/schema.js";
import { createContent, retryOutboxDelivery, updateContent } from "./mutations.js";
import { HttpError } from "../../lib/errors.js";

const pageInput = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
function contentType(value: string) {
  if (!isContentType(value))
    throw new HttpError(404, "CONTENT_NOT_FOUND", "Неизвестный тип контента");
  return value;
}

export function adminRoutes(
  connection: Connection,
  models: Models,
  auth: AuthService,
  botDeliveryNotBefore?: Date,
) {
  const router = Router();
  router.use(auth.requireRole("staff", "admin"));
  router.get("/applications", async (request, response) => {
    const input = pageInput
      .extend({
        kind: z.enum(["booking", "tourism_consultation"]).default("booking"),
        status: z
          .enum(["new", "confirmed", "completed", "cancelled"])
          .optional(),
      })
      .strict()
      .parse(request.query);
    const actor = response.locals.auth;
    if (input.kind === "tourism_consultation" && actor.role !== "admin")
      throw new HttpError(403, "FORBIDDEN", "Недостаточно прав");
    const collection = applicationCollection(input.kind);
    const model = models[collection];
    const fields = input.kind === "booking"
      ? "name phone service doctor preferredDate status source createdAt updatedAt"
      : "name phone email telegram country service message status source createdAt updatedAt";
    const query = input.status ? { status: input.status } : {};
    const data = await model
      .find(query)
      .select(fields)
      .sort({ createdAt: -1 })
      .skip((input.page - 1) * input.limit)
      .limit(input.limit)
      .lean();
    const total = await model.countDocuments(query);
    await models.audit_logs.create({
      actorId: actor.userId,
      action: "applications.list",
      entity: collection,
      entityId: "list",
      requestId: response.locals.requestId,
    });
    response.json({ data, page: input.page, total });
  });
  router.use(auth.requireRole("admin"));
  router.get("/outbox", async (request, response) => {
    const input = pageInput
      .extend({
        status: z.enum(["pending", "delivering", "sent", "dead"]).optional(),
      })
      .strict()
      .parse(request.query);
    const query = input.status ? { status: input.status } : {};
    const data = await models.outbox_events
      .find(query)
      .select("-lockToken")
      .sort({ createdAt: -1 })
      .skip((input.page - 1) * input.limit)
      .limit(input.limit)
      .lean();
    response.json({
      data,
      page: input.page,
      total: await models.outbox_events.countDocuments(query),
    });
  });
  router.post("/outbox/:id/retry", async (request, response) => {
    const id = z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .parse(request.params.id);
    await retryOutboxDelivery(
      connection, models,
      { userId: response.locals.auth.userId, requestId: response.locals.requestId },
      id,
      botDeliveryNotBefore,
    );
    response.json({ ok: true });
  });
  router.get("/audit", async (request, response) => {
    const { page, limit } = pageInput.strict().parse(request.query);
    response.json({
      data: await models.audit_logs
        .find({})
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      page,
    });
  });
  router.get("/content/:type", async (request, response) => {
    const type = contentType(String(request.params.type));
    const { page, limit } = pageInput.strict().parse(request.query);
    const model = models[contentDefinitions[type].collection];
    response.json({
      data: await model
        .find({})
        .sort({ sortOrder: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      page,
      total: await model.countDocuments(),
    });
  });
  router.post("/content/:type", async (request, response) => {
    const type = contentType(String(request.params.type));
    const data = z.record(z.string(), z.unknown()).parse(request.body);
    const created = await createContent(
      connection, models,
      { userId: response.locals.auth.userId, requestId: response.locals.requestId },
      type, data,
    );
    response.status(201).json({ data: created });
  });
  router.patch("/content/:type/:id", async (request, response) => {
    const type = contentType(String(request.params.type));
    const data = z.record(z.string(), z.unknown()).parse(request.body);
    const revision = z.number().int().min(0).parse(data.expectedRevision);
    const { expectedRevision: _revision, ...changes } = data;
    const updated = await updateContent(
      connection, models,
      { userId: response.locals.auth.userId, requestId: response.locals.requestId },
      type, String(request.params.id), revision, changes,
    );
    response.json({ data: updated });
  });
  return router;
}
