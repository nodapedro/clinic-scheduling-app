import { z } from "zod";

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