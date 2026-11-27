import type { RequestHandler } from "express";
import { appointmentService } from "../services/appointment.service.js";
import type { PublicUser } from "../types/auth.types.js";
import type {
  CreateAppointmentInput,
  AppointmentListQuery,
  AdminAppointmentListQuery,
  AppointmentCalendarQuery,
  UpdateAppointmentStatusInput,
} from "../validators/appointment.schema.js";

export const createAppointment: RequestHandler = async (_request, response) => {
  const user = response.locals.user as PublicUser;
  const input = response.locals.body as CreateAppointmentInput;
  const appointment = await appointmentService.create(user, input);
  response.setHeader("Cache-Control", "no-store");
  response.status(201).json({ appointment });
};

export const listAppointments: RequestHandler = async (_request, response) => {
  const user = response.locals.user as PublicUser;
  const input = response.locals.query as
    | AppointmentListQuery
    | AdminAppointmentListQuery;
  const result = await appointmentService.list(user, input);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(result);
};

export const getAppointment: RequestHandler = async (_request, response) => {
  const user = response.locals.user as PublicUser;
  const { id } = response.locals.params as { id: string };
  const appointment = await appointmentService.findById(user, id);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ appointment });
};

export const cancelAppointment: RequestHandler = async (_request, response) => {
  const user = response.locals.user as PublicUser;
  const { id } = response.locals.params as { id: string };
  const appointment = await appointmentService.cancelOwn(user, id);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ appointment });
};

export const updateAppointmentStatus: RequestHandler = async (
  _request,
  response,
) => {
  const user = response.locals.user as PublicUser;
  const { id } = response.locals.params as { id: string };
  const input = response.locals.body as UpdateAppointmentStatusInput;
  const appointment = await appointmentService.updateStatus(user, id, input);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ appointment });
};

export const getAppointmentCalendar: RequestHandler = async (
  _request,
  response,
) => {
  const result = await appointmentService.calendar(
    response.locals.user as PublicUser,
    response.locals.query as AppointmentCalendarQuery,
  );
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(result);
};
