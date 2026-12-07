import * as z from "zod/mini";

export const calendarDate = z.pipe(
  z.string().check(
    z.regex(/^\d{4}-\d{2}-\d{2}$/, "Укажите дату в формате ГГГГ-ММ-ДД."),
    z.refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }, "Некорректная дата"),
  ),
  z.transform((value: string) => new Date(`${value}T00:00:00Z`)),
);
