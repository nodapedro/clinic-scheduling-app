import { Injectable, inject } from '@angular/core';
import { ApiClient } from './api-client';
import type {
  Appointment, AppointmentDetails, AppointmentListResponse, AppointmentQuery,
  AvailabilityQuery, AvailabilityResponse, AvailabilityDatesQuery, AvailabilityDatesResponse, CreateAppointmentRequest,
} from './api-contracts';

@Injectable({ providedIn: 'root' })
export class SchedulingApi {
  private readonly api = inject(ApiClient);
  availability(query: AvailabilityQuery) { return this.api.get<AvailabilityResponse>('/api/availability', { ...query }); }
  availableDates(query: AvailabilityDatesQuery) { return this.api.get<AvailabilityDatesResponse>('/api/availability/dates', { ...query }); }
  appointments(query: AppointmentQuery = {}) { return this.api.get<AppointmentListResponse>('/api/appointments', { ...query }); }
  appointment(id: string) { return this.api.get<{ appointment: AppointmentDetails }>(`/api/appointments/${encodeURIComponent(id)}`); }
  createAppointment(body: CreateAppointmentRequest) { return this.api.post<{ appointment: Appointment }>('/api/appointments', body); }
  cancelAppointment(id: string) { return this.api.patch<{ appointment: AppointmentDetails }>(`/api/appointments/${encodeURIComponent(id)}/cancel`, {}); }
}
