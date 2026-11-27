import { PublicCatalogueState } from '../../core/api/public-catalogue-state';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ClinicApi } from '../../core/api/clinic-api';
import type { Service } from '../../core/api/api-contracts';
import { normalizeApiError } from '../../core/api/api-error';
import { SessionStore } from '../../core/session/session-store';
import { Button } from '../../shared/components/button/button';
import { LoadingIndicator } from '../../shared/components/loading-indicator/loading-indicator';
import { CLINIC_INFORMATION } from '../../shared/clinic/clinic-information';
import { formatPrice } from '../../shared/utils/clinic-format';

@Component({ selector: 'app-home', imports: [RouterLink, Button, LoadingIndicator], templateUrl: './home.html', styleUrl: './home.scss' })
export class Home {
  private readonly api = inject(ClinicApi);
  private readonly destroy = inject(DestroyRef);
  private readonly session = inject(SessionStore);
  private readonly catalogueState = inject(PublicCatalogueState);
  readonly clinic = CLINIC_INFORMATION;
  readonly services = signal<Service[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly showServices = computed(() => this.loading() || !!this.error() || this.services().length > 0);
  readonly formatPrice = formatPrice;
  readonly role = computed(() => this.session.user()?.role);
  readonly destination = computed(() => this.role() === 'ADMIN' ? '/admin' : this.role() === 'CUSTOMER' ? '/customer/booking' : '/login');
  readonly returnParams = computed(() => this.role() ? null : { returnUrl: '/customer/booking' });
  constructor() { this.load(); }
  load(): void {
    if (this.loading()) return;
    this.loading.set(true); this.error.set(''); this.catalogueState.hasServices.set(null);
    this.api.services().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: response => { this.services.set(response.services); this.loading.set(false); this.catalogueState.hasServices.set(response.services.length > 0); },
      error: cause => { this.error.set(normalizeApiError(cause).message); this.loading.set(false); },
    });
  }
}
