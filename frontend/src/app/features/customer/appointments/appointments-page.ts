import { appointmentColumns, appointmentPageSize } from '../../../shared/utils/appointment-page-size';
import { CLINIC_INFORMATION } from '../../../shared/clinic/clinic-information';
import { UiIcon } from '../../../shared/components/ui-icon/ui-icon';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { SchedulingApi } from '../../../core/api/scheduling-api';
import type { AppointmentDetails, AppointmentStatus, Pagination } from '../../../core/api/api-contracts';
import { normalizeApiError } from '../../../core/api/api-error';
import { Button } from '../../../shared/components/button/button';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { StatusBadge } from '../../../shared/components/status-badge/status-badge';
import { ToastService } from '../../../shared/components/toast/toast';
import { formatClinicDate, formatClinicTime, formatPrice } from '../../../shared/utils/clinic-format';

@Component({
  selector: 'app-appointments-page',
  imports: [UiIcon, RouterLink, Button, LoadingIndicator, EmptyState, StatusBadge],
  templateUrl: './appointments-page.html', styleUrl: './appointments-page.scss',
  host: {
    '(window:resize)': 'onViewportResize()',
    '(document:click)': 'onFilterOutsideClick($event)',
  },
})
export class AppointmentsPage {
  private readonly api = inject(SchedulingApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private request?: Subscription;
  private pageLimit = 0;
  private readonly resultsHeading = viewChild<ElementRef<HTMLElement>>('resultsHeading');
  readonly appointments = signal<AppointmentDetails[]>([]);
  readonly activeItems = computed(() => this.appointments().filter(item => !this.isHistory(item)));
  readonly historyItems = computed(() => this.appointments().filter(item => this.isHistory(item)));
  isHistory(item: AppointmentDetails): boolean { return item.status === 'CANCELLED' || item.status === 'COMPLETED'; }
  readonly pagination = signal<Pagination | null>(null);
  readonly status = signal<AppointmentStatus | ''>('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly cancellation = signal<string | null>(null);
  readonly cancelling = signal(false);
  readonly cancelError = signal('');
  readonly clinic = CLINIC_INFORMATION;
  readonly formatDate = formatClinicDate;
  readonly formatTime = formatClinicTime;
  readonly formatPrice = formatPrice;
  readonly filters = [ { value: '', label: 'Todos' }, { value: 'PENDING', label: 'Pendentes' }, { value: 'CONFIRMED', label: 'Confirmados' }, { value: 'COMPLETED', label: 'Concluídos' }, { value: 'CANCELLED', label: 'Cancelados' } ] as const;

  readonly filterOpen = signal(false);
  readonly filterLabel = computed(() => this.filters.find(item => item.value === this.status())?.label ?? 'Todos');
  private readonly filterTrigger = viewChild<ElementRef<HTMLButtonElement>>('filterTrigger');
  private readonly filterContainer = viewChild<ElementRef<HTMLElement>>('filterContainer');

  constructor() { this.load(); }

  toggleFilter(): void {
    if (!this.cancelling()) this.filterOpen.update(open => !open);
  }

  closeFilter(restoreFocus = false): void {
    if (!this.filterOpen()) return;
    this.filterOpen.set(false);
    if (restoreFocus) this.filterTrigger()?.nativeElement.focus();
  }

  onFilterEscape(event: Event): void {
    if (!this.filterOpen()) return;
    event.preventDefault();
    event.stopPropagation();
    this.closeFilter(true);
  }

  onFilterOutsideClick(event: MouseEvent): void {
    if (this.filterOpen() && event.target instanceof Node && !this.filterContainer()?.nativeElement.contains(event.target)) {
      this.closeFilter();
    }
  }

  onFilterFocusOut(event: FocusEvent): void {
    if (event.relatedTarget instanceof Node && !this.filterContainer()?.nativeElement.contains(event.relatedTarget)) {
      this.closeFilter();
    }
  }

  setStatus(value: string): void {
    if (this.cancelling()) return;
    const filter = this.filters.find(item => item.value === value);
    if (!filter) return;
    this.closeFilter(true);
    if (filter.value === this.status()) return;
    this.status.set(filter.value);
    this.load();
  }

  goToPage(page: number): void {
    this.load(page);
    const heading = this.resultsHeading()?.nativeElement;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView?.({ block: 'nearest' });
  }

  private viewportLimit(): number {
    return appointmentPageSize(window.innerWidth, window.innerHeight, 'customer');
  }

  onViewportResize(): void {
    if (!this.cancelling() && this.viewportLimit() !== this.pageLimit) this.load();
  }

  load(page = 1): void {
    if (this.cancelling()) return;
    const limit = this.viewportLimit();
    if (this.pageLimit && this.pageLimit !== limit) page = 1;
    this.pageLimit = limit;
    this.closeFilter();
    this.request?.unsubscribe();
    this.loading.set(true); this.error.set(''); this.cancellation.set(null); this.cancelError.set('');
    this.appointments.set([]); this.pagination.set(null);
    this.request = this.api.appointments({ status: this.status() || undefined, page, limit, groupedColumns: !this.status() ? appointmentColumns(window.innerWidth, 'customer') : undefined }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: response => {
        if (page > Math.max(1, response.pagination.totalPages) && !response.appointments.length) { this.load(Math.max(1, response.pagination.totalPages)); return; }
        this.appointments.set(response.appointments); this.pagination.set(response.pagination); this.loading.set(false);
      },
      error: cause => { this.error.set(normalizeApiError(cause).message); this.loading.set(false); },
    });
  }

  canCancel(appointment: AppointmentDetails): boolean {
    return (appointment.status === 'PENDING' || appointment.status === 'CONFIRMED') && Date.parse(appointment.startsAt) > Date.now();
  }

  requestCancel(appointment: AppointmentDetails): void {
    if (!this.cancelling() && this.canCancel(appointment)) { this.cancelError.set(''); this.cancellation.set(appointment.id); }
  }

  dismissCancel(): void { if (!this.cancelling()) { this.cancellation.set(null); this.cancelError.set(''); } }

  confirmCancel(appointment: AppointmentDetails): void {
    if (this.cancelling() || this.cancellation() !== appointment.id || !this.canCancel(appointment)) return;
    this.cancelling.set(true); this.cancelError.set('');
    const page = this.pagination()?.page ?? 1;
    this.api.cancelAppointment(appointment.id).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.cancelling.set(false); this.toast.show('Agendamento cancelado.', 'success'); this.load(page); },
      error: cause => {
        this.cancelling.set(false);
        const error = normalizeApiError(cause);
        if (error.status === 0 || error.status >= 500 || error.code === 'INVALID_RESPONSE' || error.status === 409 || error.status === 404) {
          this.toast.show(error.message + ' Consulte a situação atual do atendimento.', 'error');
          this.load(page);
        } else this.cancelError.set(error.message);
      },
    });
  }
}
