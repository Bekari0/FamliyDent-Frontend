import { retiredDoctorIds, retiredDoctorSlugs } from "@familydent/contracts/retired-doctors";
import { randomUUID } from "node:crypto";
import { Types, type Connection } from "mongoose";
import type { Models } from "../../models/index.js";
import { hmac, sha256 } from "../../lib/crypto.js";
import { HttpError, mongoCode } from "../../lib/errors.js";
import {
  applicationAttemptStartedAt,
  applicationAttemptWindowMs,
  isClocklessApplicationKey,
  visitDateError,
} from "@familydent/contracts/applications";

export type ApplicationKind = "booking" | "tourism_consultation";
export const applicationCollection = (kind: ApplicationKind) =>
  kind === "booking" ? "bookings" : "tourism_consultations";

// Keep the unique key past its logical deadline so an API clock behind MongoDB
// cannot see an empty slot while the attempt is still valid on that instance.
const ttlGraceMs = 60 * 60_000;

function expiredAttempt() {
  return new HttpError(409, "IDEMPOTENCY_EXPIRED", "Срок безопасного повтора истёк. Уточните статус у клиники.");
}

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
  const clockless = key !== undefined && isClocklessApplicationKey(key);
  const dedupeId = key ? hmac(secret, `${kind}:${key}`) : undefined;
  const deadline = startedAt === undefined ? undefined : startedAt + applicationAttemptWindowMs;
  function checkDeadline(now: Date) {
    if (deadline !== undefined && deadline <= now.getTime())
      throw expiredAttempt();
  }
  const replay = async () => {
    if (!dedupeId) return null;
    const existing = await models.idempotency_keys.findById(dedupeId).lean();
    const now = clock();
    checkDeadline(now);
    if (!existing) return null;
    if (clockless && existing.expiresAt.getTime() - ttlGraceMs <= now.getTime()) throw expiredAttempt();
    if (deadline === undefined && existing.expiresAt <= now) return null;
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
  // Without a timestamp the key cannot prove expiry after TTL cleanup. A stable
  // _id keeps a late retry from inserting another application or outbox event.
  const resourceId = clockless
    ? new Types.ObjectId(sha256(`application:${kind}:${key}`).slice(0, 24))
    : new Types.ObjectId();
  try {
    await connection.transaction(async (session) => {
      const now = clock();
      checkDeadline(now);
      if (startedAt !== undefined && startedAt > now.getTime() + 5 * 60_000)
        throw new HttpError(400, "IDEMPOTENCY_CLOCK", "Проверьте дату и время устройства перед отправкой.");
      if (dedupeId) {
        const legacy = deadline === undefined && !clockless;
        if (legacy) {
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
              expiresAt: new Date((deadline ?? now.getTime() + applicationAttemptWindowMs) + (legacy ? 0 : ttlGraceMs)),
            },
          ],
          { session },
        );
      }
      if (kind === "booking" && applicationData.preferredDate instanceof Date) {
        const error = visitDateError(applicationData.preferredDate, now);
        if (error) throw new HttpError(400, "VISIT_DATE_IN_PAST", error);
      }
      if (kind === "booking" && typeof applicationData.doctor === "string") {
        const exists = await models.doctors.exists({
          name: applicationData.doctor,
          publicationStatus: "published",
          id: { $nin: [...retiredDoctorIds] },
          slug: { $nin: [...retiredDoctorSlugs] },
        }).session(session);
        if (!exists)
          throw new HttpError(409, "DOCTOR_UNAVAILABLE", "Этот врач больше недоступен. Выберите другого врача.");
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
      if (clockless && await models[applicationCollection(kind)].exists({ _id: resourceId }))
        throw expiredAttempt();
    }
    throw error;
  }
  return { id: String(resourceId), replayed: false };
}
