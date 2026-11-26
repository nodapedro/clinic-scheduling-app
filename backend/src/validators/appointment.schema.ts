import { z } from "zod";

import { uuidSchema } from "./common.schema.js";

const startsAtSchema = z.iso
  .datetime({
    offset: true,
    error: "INVALID_DATETIME",
  })
  .refine(
    (value) =>
      Number.isFinite(Date.parse(value)) &&
      !/\.\d{4,}/.test(value) &&
      !value.startsWith("0000-"),
    {
      error: "INVALID_DATETIME",
    },
  )
  .transform((value) => new Date(value));

export const createAppointmentSchema = z.strictObject({
  serviceId: uuidSchema,
  startsAt: startsAtSchema,
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
