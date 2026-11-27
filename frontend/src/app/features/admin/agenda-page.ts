import { appointmentColumns, appointmentPageSize } from '../../shared/utils/appointment-page-size';
import { CalendarPicker } from '../../shared/components/calendar-picker/calendar-picker';
import { UiIcon } from '../../shared/components/ui-icon/ui-icon';
import { IconButton } from '../../shared/components/icon-button/icon-button';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, forkJoin, Subject, Subscription } from 'rxjs';
import { AdminApi } from '../../core/api/admin-api';
import type { AdministrativeStatus, AppointmentDetails, AppointmentStatus, BlockedPeriod, BusinessHours, Pagination, DateRange } from '../../core/api/api-contracts';
import { normalizeApiError } from '../../core/api/api-error';
import { Button } from '../../shared/components/button/button';
import { EmptyState } from '../../shared/components/empty-state/empty-state';
import { LoadingIndicator } from '../../shared/components/loading-indicator/loading-indicator';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';
import { ToastService } from '../../shared/components/toast/toast';
import { clinicDateKey, formatClinicDate, formatClinicTime, formatPrice } from '../../shared/utils/clinic-format';
import { brazilianWhatsAppHref, formatPhone } from '../../shared/utils/format-phone';
import { allowedActions } from './admin-format';
import { createAgendaDateRule } from './agenda-date-policy';
import { type CalendarDateRule, adjacentMonthRange, validDateKey } from '../../shared/utils/calendar-date';

@Component({ selector: 'app-admin-agenda', imports: [CalendarPicker, UiIcon, IconButton, Button, EmptyState, LoadingIndicator, StatusBadge], templateUrl: './agenda-page.html', styleUrl: './agenda-page.scss', host: { '(window:resize)': 'onViewportResize()',
    '(document:click)': 'onFilterOutsideClick($event)' } })
export class AgendaPage {
  private readonly api = inject(AdminApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private request?: Subscription;
  private pageLimit = 0;
  private readonly resultsHeading = viewChild<ElementRef<HTMLElement>>('resultsHeading');
  private markersRequest?: Subscription;
  private scheduleRequest?: Subscription;
  private readonly schedule = signal<{ hours: BusinessHours[]; blocks: BlockedPeriod[] } | null>(null);
  private readonly markerRange = signal<DateRange | null>(null);
  private pendingMarkerRange: DateRange | null = null;
  private visibleMonth = clinicDateKey().slice(0, 7);
  readonly search = signal('');
  private appliedSearch = '';
  private readonly searchChanges = new Subject<string>();
  readonly isHistory = (item: AppointmentDetails) => item.status === 'CANCELLED' || item.status === 'COMPLETED';
  readonly activeItems = computed(() => this.items().filter(item => !this.isHistory(item)));
  readonly historyItems = computed(() => this.items().filter(item => this.isHistory(item)));
  readonly scheduleNotice = signal('');
  readonly dateRule = computed<CalendarDateRule>(() => {
    const schedule = this.schedule();
    const range = this.markerRange();
    if (!schedule) return () => null;
    const known = createAgendaDateRule(schedule.hours, schedule.blocks, this.markedDates(), true);
    const unknown = createAgendaDateRule(schedule.hours, schedule.blocks, this.markedDates(), false);
    return day => range && day >= range.from && day <= range.to ? known(day) : unknown(day);
  });
  readonly markedDates = signal<ReadonlySet<string>>(new Set());
  readonly markerNotice = signal('');
  readonly today = clinicDateKey();
  readonly date = signal(this.today);
  readonly status = signal<AppointmentStatus | ''>('');
  readonly filters: readonly { value: AppointmentStatus | ''; label: string }[] = [
    { value: '', label: 'Todos' }, { value: 'PENDING', label: 'Pendentes' }, { value: 'CONFIRMED', label: 'Confirmados' }, { value: 'COMPLETED', label: 'Concluídos' }, { value: 'CANCELLED', label: 'Cancelados' },
  ];
  readonly filterOpen = signal(false);
  readonly filterLabel = computed(() => this.filters.find(item => item.value === this.status())?.label ?? 'Todos');
  private readonly filterTrigger = viewChild<ElementRef<HTMLButtonElement>>('filterTrigger');
  private readonly filterContainer = viewChild<ElementRef<HTMLElement>>('filterContainer');
  readonly items = signal<AppointmentDetails[]>([]);
  readonly pagination = signal<Pagination | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly selection = signal<{ id: string; status: AdministrativeStatus } | null>(null);
  readonly formatDate = formatClinicDate;
  readonly formatTime = formatClinicTime;
  readonly formatPrice = formatPrice;
  readonly formatPhone = formatPhone;
  readonly whatsappHref = brazilianWhatsAppHref;
  readonly allowedActions = allowedActions;
  readonly actionLabels: Record<AdministrativeStatus, string> = { CONFIRMED: 'Confirmar', CANCELLED: 'Cancelar', COMPLETED: 'Concluir' };
  constructor() {
    this.searchChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroy)).subscribe(value => {
      if (value === this.search().trim() && value !== this.appliedSearch && !this.busy()) this.load();
    });
    this.refreshSchedule(); this.refreshMarkers(this.today.slice(0, 7)); this.load();
  }
  setSearch(value: string): void {
    if (this.busy()) return;
    this.search.set(value.slice(0, 100)); this.searchChanges.next(this.search().trim());
  }
  refresh(): void { if (!this.busy()) { this.refreshSchedule(); this.refreshMarkers(this.visibleMonth, true); this.load(); } }
  private refreshSchedule(): void {
    this.scheduleRequest?.unsubscribe();
    this.schedule.set(null); this.scheduleNotice.set('');
    this.scheduleRequest = forkJoin({ hours: this.api.businessHours(), blocks: this.api.blockedPeriods() })
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next: response => this.schedule.set({ hours: response.hours.businessHours, blocks: response.blocks.blockedPeriods }),
        error: () => this.scheduleNotice.set('Não foi possível consultar expediente e bloqueios. Todas as datas continuam acessíveis.'),
      });
  }
  refreshMarkers(month: string, force = false): void {
    this.visibleMonth = month;
    const range = adjacentMonthRange(month);
    const current = this.markerRange() ?? this.pendingMarkerRange;
    if (!force && current && month >= current.from.slice(0, 7) && month <= current.to.slice(0, 7)) return;
    this.markersRequest?.unsubscribe(); this.markerRange.set(null); this.pendingMarkerRange = range; this.markedDates.set(new Set()); this.markerNotice.set('');
    this.markersRequest = this.api.calendar(range).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: response => {
        this.pendingMarkerRange = null;
        this.markedDates.update(previous => new Set([...previous, ...response.days.map(day => day.date)]));
        this.markerRange.set(range);
      }, error: () => { this.pendingMarkerRange = null; this.markerNotice.set('Indicadores incompletos: todas as datas continuam acessíveis.'); }
    });
  }
  setDate(value: string): void { if (!this.busy() && (!value || (validDateKey(value) && !this.dateRule()(value)?.disabled))) { this.date.set(value); this.refreshMarkers((value || this.today).slice(0, 7)); this.load(); } }
  toggleFilter(): void { if (!this.busy()) this.filterOpen.update(open => !open); }
  closeFilter(restoreFocus = false): void {
    if (!this.filterOpen()) return;
    this.filterOpen.set(false);
    if (restoreFocus) this.filterTrigger()?.nativeElement.focus();
  }
  onFilterEscape(event: Event): void {
    if (!this.filterOpen()) return;
    event.preventDefault(); event.stopPropagation(); this.closeFilter(true);
  }
  onFilterOutsideClick(event: MouseEvent): void {
    if (this.filterOpen() && event.target instanceof Node && !this.filterContainer()?.nativeElement.contains(event.target)) this.closeFilter();
  }
  onFilterFocusOut(event: FocusEvent): void {
    if (event.relatedTarget instanceof Node && !this.filterContainer()?.nativeElement.contains(event.relatedTarget)) this.closeFilter();
  }
  setStatus(value: AppointmentStatus | ''): void {
    if (this.busy()) return;
    this.closeFilter(true);
    if (value !== this.status()) { this.status.set(value); this.load(); }
  }
  goToPage(page: number): void {
    this.load(page);
    const heading = this.resultsHeading()?.nativeElement;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView?.({ block: 'nearest' });
  }

  private viewportLimit(): number {
    return appointmentPageSize(window.innerWidth, window.innerHeight, 'admin');
  }

  onViewportResize(): void {
    if (!this.busy() && this.viewportLimit() !== this.pageLimit) this.load();
  }

  load(page = 1): void {
    if (this.busy()) return;
    const limit = this.viewportLimit();
    if (this.pageLimit && this.pageLimit !== limit) page = 1;
    this.pageLimit = limit;
    this.closeFilter(); this.request?.unsubscribe(); this.loading.set(true); this.error.set(''); this.selection.set(null); this.actionError.set(''); this.items.set([]); this.pagination.set(null);
    this.appliedSearch = this.search().trim();
    this.request = this.api.appointments({ date: this.date() || undefined, status: this.status() || undefined, search: this.appliedSearch || undefined, sort: "priority", page, limit, groupedColumns: !this.status() ? appointmentColumns(window.innerWidth, 'admin') : undefined }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: response => {
        if (page > Math.max(1, response.pagination.totalPages) && !response.appointments.length) { this.load(Math.max(1, response.pagination.totalPages)); return; }
        this.markedDates.update(previous => new Set([...previous, ...response.appointments.map(item => clinicDateKey(new Date(item.startsAt)))])); this.items.set(response.appointments); this.pagination.set(response.pagination); this.loading.set(false);
      }, error: cause => { this.error.set(normalizeApiError(cause).message); this.loading.set(false); },
    });
  }
  choose(item: AppointmentDetails, status: AdministrativeStatus): void {
    if (!this.busy() && allowedActions(item).includes(status)) { this.selection.set({ id: item.id, status }); this.actionError.set(''); }
  }
  dismiss(): void { if (!this.busy()) { this.selection.set(null); this.actionError.set(''); } }
  confirm(item: AppointmentDetails): void {
    const selection = this.selection();
    if (this.busy() || !selection || selection.id !== item.id) return;
    if (!allowedActions(item).includes(selection.status)) { this.toast.show('O horário deste atendimento mudou de situação. Confira a agenda.', 'error'); this.load(); return; }
    this.busy.set(true); this.actionError.set('');
    const page = this.pagination()?.page ?? 1;
    this.api.updateAppointmentStatus(item.id, selection.status).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.busy.set(false); this.toast.show('Situação do agendamento atualizada.', 'success'); this.load(page); },
      error: cause => {
        this.busy.set(false); const error = normalizeApiError(cause);
        if (error.status === 0 || error.status >= 500 || error.status === 404 || error.status === 409 || error.code === 'INVALID_RESPONSE') {
          this.toast.show(error.message + ' Confira a situação atual antes de tentar novamente.', 'error'); this.load(page);
        } else this.actionError.set(error.message);
      },
    });
  }
}
