import { Router } from "express";

import {
  createAppointment,
  listAppointments,
  getAppointment,
  cancelAppointment,
  updateAppointmentStatus,
} from "../controllers/appointment.controller.js";

import { UserRole } from "../enums/user-role.enum.js";

import { requireAuth } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/role.middleware.js";
import { validateRequest } from "../middlewares/validate-request.middleware.js";

import { idParamsSchema } from "../validators/common.schema.js";

import {
  createAppointmentSchema,
  appointmentListQuerySchema,
  updateAppointmentStatusSchema,
  cancelAppointmentSchema,
} from "../validators/appointment.schema.js";

export const appointmentRouter = Router();

appointmentRouter.use(requireAuth, requireRole(UserRole.CUSTOMER));

appointmentRouter.get(
  "/",
  validateRequest(appointmentListQuerySchema, "query"),
  listAppointments,
);

appointmentRouter.post(
  "/",
  validateRequest(createAppointmentSchema),
  createAppointment,
);

appointmentRouter.get(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  getAppointment,
);

appointmentRouter.patch(
  "/:id/cancel",
  validateRequest(idParamsSchema, "params"),
  validateRequest(cancelAppointmentSchema),
  cancelAppointment,
);

export const adminAppointmentRouter = Router();

adminAppointmentRouter.use(requireAuth, requireRole(UserRole.ADMIN));

adminAppointmentRouter.get(
  "/",
  validateRequest(appointmentListQuerySchema, "query"),
  listAppointments,
);

adminAppointmentRouter.get(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  getAppointment,
);

adminAppointmentRouter.patch(
  "/:id/status",
  validateRequest(idParamsSchema, "params"),
  validateRequest(updateAppointmentStatusSchema),
  updateAppointmentStatus,
);
