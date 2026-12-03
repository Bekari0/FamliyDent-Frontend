import * as z from "zod/mini";
import { calendarDate } from "./calendar-date.js";

const maxLength = (max: number) => z.maxLength(max, `Максимум ${max} символов.`);
const text = (max: number, required: string) =>
  z.string().check(z.trim(), z.minLength(1, required), maxLength(max));

const name = text(120, "Укажите имя.");
const phone = z.string().check(z.trim(), maxLength(40), z.refine(
  value => /^[+\d\s()\-]+$/.test(value) && value.replace(/\D/g, "").length >= 5,
  "Укажите номер телефона (не менее пяти цифр).",
));
const emailFormat = z.email("Проверьте формат email.");
const email = z.string().check(z.trim(), emailFormat, maxLength(200));

export const bookingInput = z.strictObject({
  name,
  phone,
  doctor: z.optional(text(160, "Выберите врача.")),
  service: z.optional(text(120, "Выберите направление.")),
  preferredDate: z.optional(calendarDate),
});

export const tourismInput = z.strictObject({
  name,
  phone,
  email,
  telegram: z.optional(z.string().check(z.trim(), maxLength(100))),
  country: text(120, "Укажите страну."),
  service: text(120, "Выберите направление."),
  message: z.optional(z.string().check(z.trim(), maxLength(2000))),
});

const accountEmail = z.string().check(z.trim(), emailFormat, maxLength(200), z.toLowerCase());
export const loginInput = z.strictObject({
  email: accountEmail,
  password: z.string().check(z.minLength(1, "Укажите пароль."), maxLength(200)),
});
export const registerInput = z.strictObject({
  name,
  email: accountEmail,
  password: z.string().check(z.minLength(12, "Минимум 12 символов."), maxLength(200)),
});
