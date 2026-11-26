import { z } from "zod";

const weekdaySchema = z
  .number()
  .int({
    error: "INVALID_WEEKDAY",
  })
  .min(0, {
    error: "INVALID_WEEKDAY",
  })
  .max(6, {
    error: "INVALID_WEEKDAY",
  });

const timeSchema = z
  .string()
  .regex(
    /^(?:[01]\d|2[0-3]):[0-5]\d$/,
    {
      error: "INVALID_TIME",
    },
  );

export const createBusinessHoursSchema = z
  .strictObject({
    weekday: weekdaySchema,
    opensAt: timeSchema,
    closesAt: timeSchema,
  })
  .refine(
    (value) => value.opensAt < value.closesAt,
    {
      path: ["closesAt"],
      error: "INVALID_BUSINESS_HOURS_INTERVAL",
    },
  );

export const updateBusinessHoursSchema = z
  .strictObject({
    weekday: weekdaySchema,
    opensAt: timeSchema,
    closesAt: timeSchema,
    isActive: z.boolean(),
  })
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    {
      error: "EMPTY_UPDATE",
    },
  );

export type CreateBusinessHoursInput = z.infer<
  typeof createBusinessHoursSchema
>;

export type UpdateBusinessHoursInput = z.infer<
  typeof updateBusinessHoursSchema
>;