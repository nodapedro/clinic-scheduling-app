import type { AppointmentStatus } from "../enums/appointment-status.enum.js";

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

export interface AppointmentDetailsResponse extends AppointmentResponse {
  serviceName: string;
  customerName: string;
  customerPhone: string;
}

export interface AppointmentListResponse {
  appointments: AppointmentDetailsResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AppointmentCalendarResponse {
  from: string;
  to: string;
  timezone: string;
  days: { date: string; count: number }[];
}
