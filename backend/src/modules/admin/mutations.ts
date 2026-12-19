import { isRetiredDoctorRecord } from "@familydent/contracts/retired-doctors";
import { randomUUID } from "node:crypto";
import type { Connection } from "mongoose";
import { projectPublishedRecord } from "@familydent/contracts/published-record";
import { contentDefinitions, type ContentType } from "../../database/schema.js";
import { HttpError } from "../../lib/errors.js";
import type { Models } from "../../models/index.js";

type AuditContext = { userId: string; requestId: string };

function validatePublication(type: ContentType, record: Record<string, unknown>) {
  if (record.publicationStatus === "published" && isRetiredDoctorRecord(type, record))
    throw new HttpError(409, "DOCTOR_UNAVAILABLE", "Профиль больше не публикуется");
  if (record.publicationStatus === "published" && !projectPublishedRecord(type, record))
    throw new HttpError(400, "VALIDATION_ERROR", "Проверьте slug и поля публикуемого документа");
}

export async function retryOutboxDelivery(
  connection: Connection,
  models: Models,
  actor: AuditContext,
  id: string,
) {
  await connection.transaction(async (session) => {
    const job = await models.outbox_events.findOneAndUpdate(
      { _id: id, status: "dead" },
      {
        $set: { status: "pending", attempts: 0, nextAttemptAt: new Date() },
        $unset: { lockToken: 1, lockedUntil: 1, lastErrorCode: 1 },
      },
      { session, returnDocument: "after", runValidators: true },
    );
    if (!job)
      throw new HttpError(
        409,
        "DELIVERY_NOT_RETRYABLE",
        "Повторить можно только неудачную доставку",
      );
    await models.audit_logs.create(
      [
        {
          actorId: actor.userId,
          action: "outbox.retry",
          entity: "outbox_events",
          entityId: id,
          requestId: actor.requestId,
        },
      ],
      { session },
    );
  });
}

export async function createContent(
  connection: Connection,
  models: Models,
  actor: AuditContext,
  type: ContentType,
  data: Record<string, unknown>,
) {
  const definition = contentDefinitions[type];
  const allowed = new Set([
    "id",
    "sortOrder",
    "publicationStatus",
    ...Object.keys(definition.fields),
  ]);
  if (Object.keys(data).some((key) => !allowed.has(key)))
    throw new HttpError(400, "UNKNOWN_FIELD", "Неизвестное поле документа");
  const entry = {
    ...data,
    id: data.id ?? randomUUID(),
    sortOrder: data.sortOrder ?? 0,
    publicationStatus: data.publicationStatus ?? "draft",
    revision: 0,
  };
  validatePublication(type, entry);
  return connection.transaction(async (session) => {
    const [record] = await models[definition.collection].create([entry], { session });
    await models.audit_logs.create(
      [
        {
          actorId: actor.userId,
          action: "content.create",
          entity: definition.collection,
          entityId: record.id,
          requestId: actor.requestId,
          changedFields: Object.keys(data),
        },
      ],
      { session },
    );
    return record.toObject();
  });
}

export async function updateContent(
  connection: Connection,
  models: Models,
  actor: AuditContext,
  type: ContentType,
  id: string,
  revision: number,
  changes: Record<string, unknown>,
) {
  const definition = contentDefinitions[type];
  const allowed = new Set([
    "sortOrder",
    "publicationStatus",
    ...Object.keys(definition.fields),
  ]);
  if (Object.keys(changes).some((key) => !allowed.has(key)))
    throw new HttpError(400, "UNKNOWN_FIELD", "Неизвестное поле документа");
  return connection.transaction(async (session) => {
    const record = await models[definition.collection]
      .findOne({ id })
      .session(session);
    if (!record)
      throw new HttpError(404, "CONTENT_NOT_FOUND", "Документ не найден");
    if ((record.revision ?? 0) !== revision)
      throw new HttpError(
        409,
        "REVISION_CONFLICT",
        "Документ уже изменён. Загрузите актуальную версию",
      );
    validatePublication(type, { ...record.toObject(), ...changes });
    record.set({ ...changes, revision: revision + 1 });
    await record.save({ session });
    await models.audit_logs.create(
      [
        {
          actorId: actor.userId,
          action: "content.update",
          entity: definition.collection,
          entityId: record.id,
          requestId: actor.requestId,
          changedFields: Object.keys(changes),
        },
      ],
      { session },
    );
    return record.toObject();
  });
}
