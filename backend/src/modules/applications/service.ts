import { randomUUID } from "node:crypto";
import { Types, type Connection } from "mongoose";
import type { Models } from "../../models/index.js";
import { hmac, sha256 } from "../../lib/crypto.js";
import { HttpError, mongoCode } from "../../lib/errors.js";
import {
  applicationAttemptStartedAt,
  applicationAttemptWindowMs,
  visitDateError,
} from "@familydent/contracts/applications";

export type ApplicationKind = "booking" | "tourism_consultation";
export const applicationCollection = (kind: ApplicationKind) =>
  kind === "booking" ? "bookings" : "tourism_consultations";

// Keep the unique key past its logical deadline so an API clock behind MongoDB
// cannot see an empty slot while the attempt is still valid on that instance.
const ttlGraceMs = 60 * 60_000;

export async function createApplicationRecord(
  connection: Connection,
  models: Models,
  kind: ApplicationKind,
  data: Record<string, unknown>,
  secret: string,
  key?: string,
  clock = () => new Date(),
) {
  const { requestIp: _requestIp, ...applicationData } = data;
  const bodyHash = sha256(JSON.stringify(applicationData));
  const startedAt = key === undefined ? undefined : applicationAttemptStartedAt(key);
  const dedupeId = key ? hmac(secret, `${kind}:${key}`) : undefined;
  const deadline = startedAt === undefined ? undefined : startedAt + applicationAttemptWindowMs;
  function checkDeadline(now: Date) {
    if (deadline !== undefined && deadline <= now.getTime())
      throw new HttpError(409, "IDEMPOTENCY_EXPIRED", "Срок безопасного повтора истёк. Уточните статус у клиники.");
  }
  const replay = async () => {
    if (!dedupeId) return null;
    const existing = await models.idempotency_keys.findById(dedupeId).lean();
    const now = clock();
    checkDeadline(now);
    if (!existing || (deadline === undefined && existing.expiresAt <= now)) return null;
    if (existing.bodyHash !== bodyHash)
      throw new HttpError(
        409,
        "IDEMPOTENCY_CONFLICT",
        "Ключ повторного запроса уже использован для других данных",
      );
    return { id: String(existing.resourceId), replayed: true };
  };
  const previous = await replay();
  if (previous) return previous;
  const resourceId = new Types.ObjectId();
  try {
    await connection.transaction(async (session) => {
      const now = clock();
      checkDeadline(now);
      if (startedAt !== undefined && startedAt > now.getTime() + 5 * 60_000)
        throw new HttpError(400, "IDEMPOTENCY_CLOCK", "Проверьте дату и время устройства перед отправкой.");
      if (dedupeId) {
        if (deadline === undefined) {
          await models.idempotency_keys
            .deleteOne({ _id: dedupeId, expiresAt: { $lte: now } })
            .session(session);
        }
        await models.idempotency_keys.create(
          [
            {
              _id: dedupeId,
              bodyHash,
              resourceId,
              expiresAt: new Date(deadline === undefined
                ? now.getTime() + applicationAttemptWindowMs
                : deadline + ttlGraceMs),
            },
          ],
          { session },
        );
      }
      if (kind === "booking" && applicationData.preferredDate instanceof Date) {
        const error = visitDateError(applicationData.preferredDate, now);
        if (error) throw new HttpError(400, "VISIT_DATE_IN_PAST", error);
      }
      await models[applicationCollection(kind)].create(
        [
          {
            _id: resourceId,
            ...applicationData,
            status: "new",
            source: kind === "booking" ? "website" : "website-tourism",
          },
        ],
        { session },
      );
      await models.outbox_events.create(
        [
          {
            eventId: randomUUID(),
            kind: `${kind}.created`,
            resourceId,
            status: "pending",
            attempts: 0,
            nextAttemptAt: new Date(),
          },
        ],
        { session },
      );
    });
  } catch (error) {
    if (mongoCode(error) === 11000) {
      const previous = await replay();
      if (previous) return previous;
    }
    throw error;
  }
  return { id: String(resourceId), replayed: false };
}
