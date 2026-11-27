import type { Provider } from '@angular/core';
import { of } from 'rxjs';
import { ClinicApi } from './clinic-api';
import { AdminApi } from './admin-api';
import { SchedulingApi } from './scheduling-api';
import type { AppointmentListResponse } from './api-contracts';

// Router/auth/layout suites test navigation, not the catalogue and booking lists.
// Feature suites exercise the real endpoint services with HttpTestingController.
export const featureTestProviders: Provider[] = [
  { provide: AdminApi, useValue: {
    appointments: () => of<AppointmentListResponse>({ appointments: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } }),
    calendar: (range: {from: string; to: string}) => of({ ...range, timezone: "America/Sao_Paulo", days: [] }),
    services: () => of({ services: [] }), businessHours: () => of({ businessHours: [] }), blockedPeriods: () => of({ blockedPeriods: [] }),
  } },
  { provide: ClinicApi, useValue: { services: () => of({ services: [] }) } },
  { provide: SchedulingApi, useValue: { appointments: () => of<AppointmentListResponse>({ appointments: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } }) } },
];
