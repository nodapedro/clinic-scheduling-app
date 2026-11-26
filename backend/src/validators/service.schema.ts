import { z } from "zod";

const serviceNameSchema = z
  .string()
  .trim()
  .min(2, {
    error: "NAME_TOO_SHORT",
  })
  .max(100, {
    error: "NAME_TOO_LONG",
  });

const serviceDescriptionSchema = z
  .string()
  .trim()
  .max(2000, {
    error: "DESCRIPTION_TOO_LONG",
  })
  .transform((value) => value || null)
  .nullable();

const serviceDurationSchema = z
  .number()
  .int({
    error: "INVALID_DURATION",
  })
  .min(1, {
    error: "INVALID_DURATION",
  })
  .max(1440, {
    error: "INVALID_DURATION",
  });

const servicePriceSchema = z
  .string()
  .regex(/^\d{1,8}(?:\.\d{1,2})?$/, {
    error: "INVALID_PRICE",
  })
  .transform((value) => {
    const [integer, decimal = ""] = value.split(".");

    return `${Number(integer)}.${decimal.padEnd(2, "0")}`;
  });

export const createServiceSchema = z.strictObject({
  name: serviceNameSchema,
  description: serviceDescriptionSchema.optional(),
  durationMinutes: serviceDurationSchema,
  price: servicePriceSchema,
});

export const updateServiceSchema = z
  .strictObject({
    name: serviceNameSchema,
    description: serviceDescriptionSchema,
    durationMinutes: serviceDurationSchema,
    price: servicePriceSchema,
    isActive: z.boolean(),
  })
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    {
      error: "EMPTY_UPDATE",
    },
  );

export type CreateServiceInput = z.infer<
  typeof createServiceSchema
>;

export type UpdateServiceInput = z.infer<
  typeof updateServiceSchema
>;