import { customerBookingDateRule } from './booking-date-policy';
import { findSelectableDate, validDateKey, type CalendarDateRule } from '../../../shared/utils/calendar-date';
import { CalendarPicker } from '../../../shared/components/calendar-picker/calendar-picker';
import { ChoicePicker } from '../../../shared/components/choice-picker/choice-picker';
import { UiIcon } from '../../../shared/components/ui-icon/ui-icon';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ClinicApi } from '../../../core/api/clinic-api';
import { SchedulingApi } from '../../../core/api/scheduling-api';
import type { Appointment, Service, TimeSlot } from '../../../core/api/api-contracts';
import { normalizeApiError } from '../../../core/api/api-error';
import { BackLink } from '../../../shared/components/back-link/back-link';
import { Button } from '../../../shared/components/button/button';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { StatusBadge } from '../../../shared/components/status-badge/status-badge';
import { addCalendarDays, clinicDateKey, formatClinicDate, formatClinicTime, formatPrice } from '../../../shared/utils/clinic-format';

@Component({
  selector: 'app-booking-page',
  imports: [CalendarPicker, ChoicePicker, UiIcon, EmptyState, RouterLink, BackLink, Button, LoadingIndicator, StatusBadge],
  templateUrl: './booking-page.html', styleUrl: './booking-page.scss',
})
export class BookingPage {
  private readonly clinic = inject(ClinicApi);
  private readonly scheduling = inject(SchedulingApi);
  private readonly destroy = inject(DestroyRef);
  private servicesRequest?: Subscription;
  private slotsRequest?: Subscription;
  private datesRequest?: Subscription;
  private readonly dateSnapshot = signal<ReadonlySet<string> | null>(null);
  readonly datesNotice = signal('');
  readonly datesLoading = signal(false);
  readonly limitReached = signal(false);
  readonly services = signal<Service[]>([]);
  readonly servicesLoading = signal(false);
  readonly servicesError = signal('');
  readonly serviceNotice = signal('');
  readonly serviceOptions = computed(() => this.services().map(s => ({value:s.id,label:s.name})));
  readonly serviceId = signal('');
  readonly service = computed(() => this.services().find(s => s.id === this.serviceId()));
  readonly today = clinicDateKey();
  readonly lastDate = addCalendarDays(this.today, 60);
  readonly dateRule = computed<CalendarDateRule>(() => {
    const snapshot = this.dateSnapshot();
    return day => customerBookingDateRule(day) ?? (snapshot && day >= this.today && day <= this.lastDate && !snapshot.has(day) ? { kind: 'unavailable', disabled: true } : null);
  });
  readonly date = signal(findSelectableDate(this.today, 1, day => !customerBookingDateRule(day)?.disabled, this.today, this.lastDate) ?? this.today);
  readonly slots = signal<TimeSlot[]>([]);
  readonly slotsLoading = signal(false);
  readonly slotsError = signal('');
  readonly selected = signal<TimeSlot | null>(null);
  readonly reviewing = signal(false);
  readonly submitting = signal(false);
  readonly submitError = signal('');
  readonly uncertain = signal(false);
  readonly created = signal<Appointment | null>(null);
  readonly formatDate = formatClinicDate;
  readonly formatTime = formatClinicTime;
  readonly formatPrice = formatPrice;

  constructor() { this.loadServices(); }

  loadServices(): void {
    if (this.servicesLoading()) return;
    this.servicesLoading.set(true);
    this.servicesError.set('');
    this.servicesRequest = this.clinic.services().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: response => {
        this.services.set(response.services);
        this.servicesLoading.set(false);
        if (this.serviceId() && !this.service()) this.resetUnavailableService();
      },
      error: cause => { this.servicesError.set(normalizeApiError(cause).message); this.servicesLoading.set(false); },
    });
  }

  private resetUnavailableService(): void {
    this.slotsRequest?.unsubscribe(); this.datesRequest?.unsubscribe();
    this.serviceId.set(''); this.selected.set(null); this.slots.set([]);
    this.dateSnapshot.set(null); this.datesLoading.set(false); this.slotsLoading.set(false);
    this.datesNotice.set(''); this.slotsError.set(''); this.submitError.set('');
    this.reviewing.set(false); this.limitReached.set(false);
    this.serviceNotice.set('Este procedimento não está mais disponível para agendamento. Escolha outro procedimento.');
  }

  private recoverUnavailableService(): void {
    this.resetUnavailableService();
    // Discard any catalogue request started before the authoritative rejection.
    this.servicesRequest?.unsubscribe();
    this.servicesLoading.set(false);
    this.loadServices();
  }

  chooseService(id: string): void {
    if (this.submitting() || this.reviewing() || this.uncertain() || this.servicesLoading() || !this.services().some(item => item.id === id)) return;
    if (id === this.serviceId()) return;
    this.serviceNotice.set('');
    this.serviceId.set(id); this.limitReached.set(false);
    this.loadSlots(); this.loadDates();
  }

  chooseDate(date: string): void {
    if (this.submitting() || this.reviewing() || this.uncertain() || this.servicesLoading()) return;
    if (!validDateKey(date) || date < clinicDateKey() || date > this.lastDate || this.dateRule()(date)?.disabled) return;
    this.date.set(date);
    this.loadSlots();
  }

  refreshAvailability(): void { this.loadSlots(); this.loadDates(); }

  loadDates(): void {
    this.datesRequest?.unsubscribe(); this.dateSnapshot.set(null); this.datesNotice.set(''); this.datesLoading.set(false);
    if (!this.service()) return;
    this.datesLoading.set(true);
    this.datesRequest = this.scheduling.availableDates({ serviceId: this.serviceId(), from: clinicDateKey(), to: this.lastDate })
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next: response => {
          const available = new Set(response.availableDates);
          // The latest single-day result, if already received, wins over a range snapshot.
          if (!this.slotsLoading() && !this.slotsError()) {
            if (this.slots().length) available.add(this.date()); else available.delete(this.date());
          }
          this.dateSnapshot.set(available); this.datesLoading.set(false);
        }, error: cause => {
          if (normalizeApiError(cause).code === 'SERVICE_NOT_FOUND') { this.recoverUnavailableService(); return; }
          this.datesLoading.set(false); this.datesNotice.set('Não foi possível consultar todos os dias. Selecione uma data para verificar os horários.');
        }
      });
  }
  loadSlots(): void {
    if (this.submitting() || this.uncertain()) return;
    this.slotsRequest?.unsubscribe();
    this.selected.set(null);
    this.slots.set([]);
    this.slotsError.set('');
    this.slotsLoading.set(false);
    if (!this.service()) return;
    const date = this.date();
    if (!validDateKey(date) || date < clinicDateKey() || date > this.lastDate || customerBookingDateRule(date)?.disabled) {
      this.slotsError.set('Escolha uma data dentro do período disponível para agendamento.');
      return;
    }
    this.slotsLoading.set(true);
    this.slotsRequest = this.scheduling.availability({ serviceId: this.serviceId(), date }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: response => { this.slots.set(response.slots); this.slotsLoading.set(false);
        this.dateSnapshot.update(snapshot => { if (!snapshot) return null; const updated = new Set(snapshot); if (response.slots.length) updated.add(date); else updated.delete(date); return updated; }); },
      error: cause => {
        const error = normalizeApiError(cause);
        if (error.code === 'SERVICE_NOT_FOUND') { this.recoverUnavailableService(); return; }
        this.slotsError.set(error.message); this.slotsLoading.set(false);
      },
    });
  }

  chooseSlot(slot: TimeSlot): void {
    if (!this.slots().includes(slot) || this.submitting() || this.reviewing() || this.uncertain() || this.servicesLoading()) return;
    this.selected.set(slot);
    this.submitError.set('');
  }

  review(): void {
    if (this.service() && this.selected() && !this.servicesLoading() && !this.submitting() && !this.uncertain()) {
      this.submitError.set('');
      this.reviewing.set(true);
    }
  }

  edit(): void { if (!this.submitting() && !this.uncertain()) this.reviewing.set(false); }

  confirm(): void {
    const slot = this.selected();
    const service = this.service();
    if (!slot || !service || !this.reviewing() || this.submitting() || this.uncertain() || this.limitReached() || this.created()) return;
    if (customerBookingDateRule(clinicDateKey(new Date(slot.startsAt)))?.disabled) {
      this.reviewing.set(false); this.submitError.set('Não há atendimento aos domingos. Escolha outra data.'); this.loadSlots(); return;
    }
    // Do not let a late read reset the form while the outcome of a write is unknown.
    this.datesRequest?.unsubscribe();
    this.datesLoading.set(false);
    this.submitting.set(true);
    this.submitError.set('');
    this.scheduling.createAppointment({ serviceId: service.id, startsAt: slot.startsAt }).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: response => { this.created.set(response.appointment); this.submitting.set(false); },
      error: cause => {
        this.submitting.set(false);
        const error = normalizeApiError(cause);
        this.submitError.set(error.message);
        // A lost response may follow a committed write. Never repeat it automatically.
        if (error.status === 0 || error.status >= 500 || error.code === 'INVALID_RESPONSE') {
          this.uncertain.set(true);
        } else if (error.code === 'APPOINTMENT_LIMIT_REACHED') {
          this.limitReached.set(true);
        } else if (error.code === 'SERVICE_NOT_FOUND') {
          this.recoverUnavailableService();
        } else if (['APPOINTMENT_CONFLICT', 'VALIDATION_ERROR'].includes(error.code)) {
          this.reviewing.set(false);
          this.loadSlots(); this.loadDates();
        }
      },
    });
  }
}
