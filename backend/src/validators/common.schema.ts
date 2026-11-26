import { z } from "zod";

export const uuidSchema = z.uuid({
  error: "INVALID_UUID",
});

export const idParamsSchema = z.strictObject({
  id: uuidSchema,
});

export const emailSchema = z
  .string({
    error: (issue) =>
      issue.input === undefined
        ? "REQUIRED_FIELD"
        : "INVALID_TYPE",
  })
  .trim()
  .toLowerCase()
  .min(1, {
    error: "REQUIRED_FIELD",
  })
  .max(255, {
    error: "EMAIL_TOO_LONG",
  })
  .pipe(
    z.email({
      error: "INVALID_EMAIL",
    }),
  );

export const fullNameSchema = z
  .string({
    error: (issue) =>
      issue.input === undefined
        ? "REQUIRED_FIELD"
        : "INVALID_TYPE",
  })
  .trim()
  .min(2, {
    error: "NAME_TOO_SHORT",
  })
  .max(120, {
    error: "NAME_TOO_LONG",
  });

export const phoneSchema = z
  .string({
    error: (issue) =>
      issue.input === undefined
        ? "REQUIRED_FIELD"
        : "INVALID_TYPE",
  })
  .trim()
  .regex(/^\+?[\d\s().-]+$/, {
    error: "INVALID_PHONE",
  })
  .transform((value) => value.replace(/[\s().-]/g, ""))
  .pipe(
    z.string().regex(/^\+?\d{10,15}$/, {
      error: "INVALID_PHONE",
    }),
  );