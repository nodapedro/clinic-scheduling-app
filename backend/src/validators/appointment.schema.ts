import { z } from "zod";
import { calendarRangeFields, validCalendarRange } from "./calendar-range.schema.js";

import { AppointmentStatus } from "../enums/appointment-status.enum.js";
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

const positiveIntegerQuerySchema = z
  .string()
  .regex(/^[1-9]\d*$/, {
    error: "INVALID_POSITIVE_INTEGER",
  })
  .transform(Number)
  .pipe(z.number().int().positive());

export const createAppointmentSchema = z.strictObject({
  serviceId: uuidSchema,
  startsAt: startsAtSchema,
});

export const appointmentListQuerySchema = z.strictObject({
  status: z
    .enum(AppointmentStatus, {
      error: "INVALID_APPOINTMENT_STATUS",
    })
    .optional(),

  date: z.iso
    .date({
      error: "INVALID_DATE",
    })
    .refine((value) => !value.startsWith("0000-"), {
      error: "INVALID_DATE",
    })
    .optional(),

  page: positiveIntegerQuerySchema
    .pipe(
      z.number().max(1_000_000, {
        error: "INVALID_PAGE",
      }),
    )
    .default(1),

  groupedColumns: positiveIntegerQuerySchema.pipe(z.number().max(4)).optional(),

  limit: positiveIntegerQuerySchema
    .pipe(
      z.number().max(100, {
        error: "INVALID_LIMIT",
      }),
    )
    .default(20),
});

export const updateAppointmentStatusSchema = z.strictObject({
  status: z.enum(
    [
      AppointmentStatus.CONFIRMED,
      AppointmentStatus.CANCELLED,
      AppointmentStatus.COMPLETED,
    ],
    {
      error: "INVALID_APPOINTMENT_STATUS",
    },
  ),
});

export const cancelAppointmentSchema = z.strictObject({});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export type AppointmentListQuery = z.infer<typeof appointmentListQuerySchema>;

export type UpdateAppointmentStatusInput = z.infer<
  typeof updateAppointmentStatusSchema
>;

export const adminAppointmentListQuerySchema = appointmentListQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(["priority", "recent"]).default("priority"),
});
export type AdminAppointmentListQuery = z.infer<typeof adminAppointmentListQuerySchema>;
export const appointmentCalendarQuerySchema = z.strictObject(calendarRangeFields).refine(value => validCalendarRange(value, 366), { path: ["to"], error: "INVALID_DATE_RANGE" });
export type AppointmentCalendarQuery = z.infer<typeof appointmentCalendarQuerySchema>;
