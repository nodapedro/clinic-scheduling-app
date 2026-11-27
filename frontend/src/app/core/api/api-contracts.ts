// Wire contracts from docs/api.md. Dates and decimal amounts remain strings.
export type UserRole = 'CUSTOMER' | 'ADMIN';
export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
export type AdministrativeStatus = Exclude<AppointmentStatus, 'PENDING'>;
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
}
export interface LoginRequest { email: string; password: string; }
export interface RegisterRequest extends LoginRequest { fullName: string; phone: string; }
export interface UserResponse { user: PublicUser; }
export interface CsrfResponse { csrfToken: string; }
export interface LoginResponse extends UserResponse, CsrfResponse {}
export interface HealthResponse { status: 'ok'; service: string; timestamp: string; }
export interface ReadinessResponse { status: 'ready'; database: 'connected'; timestamp: string; }

interface Resource {
  id: string;
  createdAt: string;
  updatedAt: string;
}
interface ActiveResource extends Resource { isActive: boolean; }
export interface CreateServiceRequest {
  name: string;
  description?: string | null;
  durationMinutes: number;
  price: string;
}
export interface Service extends ActiveResource, CreateServiceRequest { description: string | null; }
export type UpdateServiceRequest = Partial<CreateServiceRequest & { isActive: boolean }>;
export interface CreateBusinessHoursRequest { weekday: Weekday; opensAt: string; closesAt: string; }
export interface BusinessHours extends ActiveResource, CreateBusinessHoursRequest {}
export type UpdateBusinessHoursRequest = Partial<CreateBusinessHoursRequest & { isActive: boolean }>;
export interface CreateBlockedPeriodRequest {
  title: string;
  description?: string | null;
  startsAt: string;
  endsAt: string;
}
export interface BlockedPeriod extends ActiveResource, CreateBlockedPeriodRequest { description: string | null; }
export type UpdateBlockedPeriodRequest = Partial<CreateBlockedPeriodRequest & { isActive: boolean }>;
export interface AvailabilityQuery { serviceId: string; date: string; }
export interface TimeSlot { startsAt: string; endsAt: string; }
export interface AvailabilityResponse extends AvailabilityQuery {
  timezone: string;
  durationMinutes: number;
  slotIntervalMinutes: number;
  slots: TimeSlot[];
}
export interface CreateAppointmentRequest { serviceId: string; startsAt: string; }
export interface Appointment extends Resource, TimeSlot, CreateAppointmentRequest {
  customerId: string;
  status: AppointmentStatus;
  priceSnapshot: string;
  durationSnapshot: number;
}
export interface AppointmentDetails extends Appointment {
  serviceName: string;
  customerName: string;
  customerPhone: string;
}
export interface AppointmentQuery { status?: AppointmentStatus; date?: string; page?: number; limit?: number; groupedColumns?: number; }
export interface Pagination { page: number; limit: number; total: number; totalPages: number; }
export interface AppointmentListResponse { appointments: AppointmentDetails[]; pagination: Pagination; }
export interface ValidationDetail { field: string; code: string; }
export interface ErrorResponse { error: { code: string; message: string; details?: ValidationDetail[] }; }

export interface DateRange { from: string; to: string; }
export interface AdminAppointmentQuery extends AppointmentQuery { search?: string; sort?: "priority" | "recent"; }
export interface AppointmentCalendarResponse extends DateRange { timezone: string; days: { date: string; count: number }[]; }
export interface AvailabilityDatesQuery extends DateRange { serviceId: string; }
export interface AvailabilityDatesResponse extends AvailabilityDatesQuery { timezone: string; availableDates: string[]; }
