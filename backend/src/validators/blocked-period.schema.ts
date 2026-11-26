import { z } from "zod";

const titleSchema = z
  .string()
  .trim()
  .min(2, {
    error: "TITLE_TOO_SHORT",
  })
  .max(100, {
    error: "TITLE_TOO_LONG",
  });

const descriptionSchema = z
  .string()
  .trim()
  .max(2000, {
    error: "DESCRIPTION_TOO_LONG",
  })
  .transform((value) => value || null)
  .nullable();

const dateTimeSchema = z.iso
  .datetime({
    offset: true,
    error: "INVALID_DATETIME",
  })
  .refine(
    (value) =>
      Number.isFinite(Date.parse(value)) &&
      !/^\d{4}-\d{2}-\d{2}T.*\.\d{4,}/.test(value) &&
      !value.startsWith("0000-"),
    {
      error: "INVALID_DATETIME",
    },
  )
  .transform((value) => new Date(value));

export const createBlockedPeriodSchema = z
  .strictObject({
    title: titleSchema,
    description: descriptionSchema.optional(),
    startsAt: dateTimeSchema,
    endsAt: dateTimeSchema,
  })
  .refine(
    (value) => {
      if (
        !(value.startsAt instanceof Date) ||
        !(value.endsAt instanceof Date)
      ) {
        return true;
      }

      return value.startsAt.getTime() < value.endsAt.getTime();
    },
    {
      path: ["endsAt"],
      error: "INVALID_BLOCKED_PERIOD_INTERVAL",
    },
  );

export const updateBlockedPeriodSchema = z
  .strictObject({
    title: titleSchema,
    description: descriptionSchema,
    startsAt: dateTimeSchema,
    endsAt: dateTimeSchema,
    isActive: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    error: "EMPTY_UPDATE",
  });

export type CreateBlockedPeriodInput = z.infer<
  typeof createBlockedPeriodSchema
>;

export type UpdateBlockedPeriodInput = z.infer<
  typeof updateBlockedPeriodSchema
>;
