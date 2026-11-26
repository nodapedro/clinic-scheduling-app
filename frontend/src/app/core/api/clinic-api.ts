import { Injectable, inject } from '@angular/core';
import { ApiClient } from './api-client';
import type { HealthResponse, ReadinessResponse, Service } from './api-contracts';

@Injectable({ providedIn: 'root' })
export class ClinicApi {
  private readonly api = inject(ApiClient);
  health() { return this.api.get<HealthResponse>('/api/health'); }
  ready() { return this.api.get<ReadinessResponse>('/api/ready'); }
  services() { return this.api.get<{ services: Service[] }>('/api/services'); }
  service(id: string) { return this.api.get<{ service: Service }>(`/api/services/${encodeURIComponent(id)}`); }
}
