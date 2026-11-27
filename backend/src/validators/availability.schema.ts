import { z } from "zod";
import { calendarRangeFields, validCalendarRange } from "./calendar-range.schema.js";

import { uuidSchema } from "./common.schema.js";

export const availabilityQuerySchema = z.strictObject({
  serviceId: uuidSchema,
  date: z.iso.date({
    error: "INVALID_DATE",
  }),
});

export type AvailabilityQuery = z.infer<
  typeof availabilityQuerySchema
>;
export const availabilityDatesQuerySchema = z.strictObject({ serviceId: uuidSchema, ...calendarRangeFields }).refine(value => validCalendarRange(value, 61), { path: ["to"], error: "INVALID_DATE_RANGE" });
export type AvailabilityDatesQuery = z.infer<typeof availabilityDatesQuerySchema>;
