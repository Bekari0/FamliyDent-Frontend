import * as z from "zod/mini";
import type { Service } from "./content-types.ts";
import { calendarDate } from "./calendar-date.ts";

const maxLength = (max: number) => z.maxLength(max, `Максимум ${max} символов.`);
const text = (max: number, required: string) =>
  z.string().check(z.trim(), z.minLength(1, required), maxLength(max));

const name = text(120, "Укажите имя.");
const phone = z.string().check(z.trim(), maxLength(40), z.refine(
  value => /^\+?[\d\p{Zs}()-]+$/u.test(value) && value.replace(/\D/g, "").length >= 5,
  "Укажите номер телефона (не менее пяти цифр, знак + только в начале).",
));
const emailFormat = z.email("Проверьте формат email.");
const email = z.string().check(z.trim(), emailFormat, maxLength(200));

const serviceNameLimit = 120;

export function bookingServiceName(service: Pick<Service, "title" | "shortTitle" | "slug" | "id">): string | undefined {
  const names = [service.title, service.shortTitle, service.slug, service.id];
  for (const value of names) {
    const name = value?.trim();
    if (name && name.length <= serviceNameLimit) return name;
  }
}

export const bookingInput = z.strictObject({
  name,
  phone,
  doctor: z.optional(text(160, "Выберите врача.")),
  service: z.optional(text(serviceNameLimit, "Выберите направление.")),
  preferredDate: z.optional(calendarDate),
});

export const tourismInput = z.strictObject({
  name,
  phone,
  email,
  telegram: z.optional(z.string().check(z.trim(), maxLength(100))),
  country: text(120, "Укажите страну."),
  service: text(serviceNameLimit, "Выберите направление."),
  message: z.optional(z.string().check(z.trim(), maxLength(2000))),
});

export type BookingRequest = z.input<typeof bookingInput>;
export type TourismRequest = z.input<typeof tourismInput>;

const clinicCalendar = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Dushanbe", year: "numeric", month: "2-digit", day: "2-digit",
});

export function clinicDate(now = new Date()): string {
  const parts = clinicCalendar.formatToParts(now);
  return ["year", "month", "day"]
    .map(type => parts.find(part => part.type === type)!.value.padStart(type === "year" ? 4 : 2, "0"))
    .join("-");
}

export function visitDateError(date?: Date, now = new Date()): string | undefined {
  if (date && date.toISOString().slice(0, 10) < clinicDate(now))
    return "Выберите сегодняшнюю или будущую дату по времени Душанбе.";
}

export const applicationAttemptWindowMs = 24 * 60 * 60_000;

// Keep the start time in the key so the server can enforce the deadline even after TTL cleanup.
export function applicationAttemptStartedAt(key: string): number | undefined {
  const match = /^fd1_(\d{13})_[a-f0-9]{32}$/.exec(key);
  return match ? Number(match[1]) : undefined;
}

// Only this reserved format uses the first server write as the browser attempt's start.
export function isClocklessApplicationKey(key: string): boolean {
  return /^fd0_[a-f0-9]{32}$/.test(key);
}
