import type { RequestHandler } from "express";

import { appointmentService } from "../services/appointment.service.js";

import type { CreateAppointmentInput } from "../validators/appointment.schema.js";

import type { PublicUser } from "../types/auth.types.js";

export const createAppointment: RequestHandler = async (_request, response) => {
  const user = response.locals.user as PublicUser;

  const input = response.locals.body as CreateAppointmentInput;

  const appointment = await appointmentService.create(user.id, input);

  response.setHeader("Cache-Control", "no-store");

  response.status(201).json({
    appointment,
  });
};
