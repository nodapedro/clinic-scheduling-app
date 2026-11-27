import { z } from "zod";
import { addCalendarDays } from "../utils/clinic-time.js";

export const calendarDateSchema = z.iso.date({ error: "INVALID_DATE" })
  .refine(value => value >= "1900-01-01" && value <= "9998-12-31", { error: "INVALID_DATE" });
export const calendarRangeFields = { from: calendarDateSchema, to: calendarDateSchema };
export function validCalendarRange(value: { from: string; to: string }, maxDays: number): boolean {
  return value.from <= value.to && value.to <= addCalendarDays(value.from, maxDays - 1);
}
