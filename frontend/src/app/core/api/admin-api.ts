import { Injectable, inject } from '@angular/core';
import { ApiClient } from './api-client';
import type {
  AdministrativeStatus, AppointmentDetails, AppointmentListResponse, AdminAppointmentQuery, DateRange, AppointmentCalendarResponse,
  BlockedPeriod, BusinessHours, CreateBlockedPeriodRequest, CreateBusinessHoursRequest,
  CreateServiceRequest, Service, UpdateBlockedPeriodRequest, UpdateBusinessHoursRequest, UpdateServiceRequest,
} from './api-contracts';

@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly api = inject(ApiClient);
  services() { return this.api.get<{ services: Service[] }>('/api/admin/services'); }
  service(id: string) { return this.api.get<{ service: Service }>(`/api/admin/services/${encodeURIComponent(id)}`); }
  createService(body: CreateServiceRequest) { return this.api.post<{ service: Service }>('/api/admin/services', body); }
  updateService(id: string, body: UpdateServiceRequest) { return this.api.patch<{ service: Service }>(`/api/admin/services/${encodeURIComponent(id)}`, body); }
  businessHours() { return this.api.get<{ businessHours: BusinessHours[] }>('/api/admin/business-hours'); }
  businessHour(id: string) { return this.api.get<{ businessHours: BusinessHours }>(`/api/admin/business-hours/${encodeURIComponent(id)}`); }
  createBusinessHours(body: CreateBusinessHoursRequest) { return this.api.post<{ businessHours: BusinessHours }>('/api/admin/business-hours', body); }
  updateBusinessHours(id: string, body: UpdateBusinessHoursRequest) { return this.api.patch<{ businessHours: BusinessHours }>(`/api/admin/business-hours/${encodeURIComponent(id)}`, body); }
  blockedPeriods() { return this.api.get<{ blockedPeriods: BlockedPeriod[] }>('/api/admin/blocked-periods'); }
  blockedPeriod(id: string) { return this.api.get<{ blockedPeriod: BlockedPeriod }>(`/api/admin/blocked-periods/${encodeURIComponent(id)}`); }
  createBlockedPeriod(body: CreateBlockedPeriodRequest) { return this.api.post<{ blockedPeriod: BlockedPeriod }>('/api/admin/blocked-periods', body); }
  updateBlockedPeriod(id: string, body: UpdateBlockedPeriodRequest) { return this.api.patch<{ blockedPeriod: BlockedPeriod }>(`/api/admin/blocked-periods/${encodeURIComponent(id)}`, body); }
  appointments(query: AdminAppointmentQuery = {}) { return this.api.get<AppointmentListResponse>('/api/admin/appointments', { ...query }); }
  calendar(query: DateRange) { return this.api.get<AppointmentCalendarResponse>('/api/admin/appointments/calendar', { ...query }); }
  appointment(id: string) { return this.api.get<{ appointment: AppointmentDetails }>(`/api/admin/appointments/${encodeURIComponent(id)}`); }
  updateAppointmentStatus(id: string, status: AdministrativeStatus) { return this.api.patch<{ appointment: AppointmentDetails }>(`/api/admin/appointments/${encodeURIComponent(id)}/status`, { status }); }
}
