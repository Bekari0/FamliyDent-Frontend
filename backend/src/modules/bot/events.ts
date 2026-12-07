import { Types, type Connection } from "mongoose";
import { z } from "zod";
import type { Models } from "../../models/index.js";
import { HttpError, mongoCode } from "../../lib/errors.js";
import { applicationCollection } from "../applications/service.js";

export const botEventInput = z
  .object({
    eventId: z.string().uuid(),
    type: z.enum([
      "booking.status_changed",
      "tourism_consultation.status_changed",
    ]),
    applicationId: z.string().regex(/^[a-f\d]{24}$/i),
    status: z.enum(["confirmed", "completed", "cancelled"]),
    occurredAt: z.iso.datetime().transform((v) => new Date(v)),
  })
  .strict();

export async function recordBotEvent(
  connection: Connection,
  models: Models,
  input: z.output<typeof botEventInput>,
  bodyHash: string,
) {
  if (input.occurredAt.getTime() > Date.now() + 300_000)
    throw new HttpError(
      400,
      "EVENT_TIME_INVALID",
      "Некорректное время события",
    );
  const existing = await models.integration_events
    .findOne({ eventId: input.eventId })
    .lean();
  if (existing) {
    if (existing.bodyHash !== bodyHash)
      throw new HttpError(
        409,
        "EVENT_CONFLICT",
        "Идентификатор события уже использован",
      );
    return { ok: true, duplicate: true };
  }
  const collection = applicationCollection(
    input.type === "booking.status_changed" ? "booking" : "tourism_consultation",
  );
  try {
    await connection.transaction(async (session) => {
      const record = await models[collection]
        .findById(input.applicationId)
        .session(session)
        .lean();
      if (!record)
        throw new HttpError(
          404,
          "APPLICATION_NOT_FOUND",
          "Заявка не найдена",
        );
      await models.integration_events.create(
        [
          {
            eventId: input.eventId,
            bodyHash,
            processedAt: new Date(),
            expiresAt: new Date(Date.now() + 7 * 86_400_000),
          },
        ],
        { session },
      );
      const stale =
        record.botLastOccurredAt &&
        record.botLastOccurredAt >= input.occurredAt;
      const allowed =
        record.status === "new"
          ? ["confirmed", "completed", "cancelled"]
          : record.status === "confirmed"
            ? ["completed", "cancelled"]
            : [];
      if (!stale && allowed.includes(input.status)) {
        await models[collection].updateOne(
          {
            _id: new Types.ObjectId(input.applicationId),
            status: record.status,
          },
          {
            $set: {
              status: input.status,
              botLastOccurredAt: input.occurredAt,
            },
          },
          { session, runValidators: true },
        );
      }
    });
  } catch (error) {
    if (mongoCode(error) !== 11000) throw error;
    const duplicate = await models.integration_events
      .findOne({ eventId: input.eventId })
      .lean();
    if (!duplicate || duplicate.bodyHash !== bodyHash)
      throw new HttpError(
        409,
        "EVENT_CONFLICT",
        "Идентификатор события уже использован",
      );
  }
  return { ok: true };
}
