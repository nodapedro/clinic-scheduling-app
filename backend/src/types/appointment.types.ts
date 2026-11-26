import type {
  AppointmentStatus,
} from "../enums/appointment-status.enum.js";

export interface AppointmentResponse {
  id: string;
  customerId: string;
  serviceId: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  priceSnapshot: string;
  durationSnapshot: number;
  createdAt: Date;
  updatedAt: Date;
}