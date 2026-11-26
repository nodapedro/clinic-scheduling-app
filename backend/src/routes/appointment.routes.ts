import { Router } from "express";

import {
  createAppointment,
} from "../controllers/appointment.controller.js";

import { UserRole } from "../enums/user-role.enum.js";

import {
  requireAuth,
} from "../middlewares/auth.middleware.js";

import {
  requireRole,
} from "../middlewares/role.middleware.js";

import {
  validateRequest,
} from "../middlewares/validate-request.middleware.js";

import {
  createAppointmentSchema,
} from "../validators/appointment.schema.js";

export const appointmentRouter = Router();

appointmentRouter.post(
  "/",
  requireAuth,
  requireRole(UserRole.CUSTOMER),
  validateRequest(createAppointmentSchema),
  createAppointment,
);