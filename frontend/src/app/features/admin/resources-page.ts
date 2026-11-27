import { Component, DestroyRef, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable, concatMap, from, map, tap } from 'rxjs';
import { CalendarPicker, validDateKey } from '../../shared/components/calendar-picker/calendar-picker';
import { TimePicker } from '../../shared/components/time-picker/time-picker';
import { UiIcon } from '../../shared/components/ui-icon/ui-icon';
import { IconButton } from '../../shared/components/icon-button/icon-button';
import { StatusBadge } from '../../shared/components/status-badge/status-badge';
import { AdminApi } from '../../core/api/admin-api';
import type { Service, BusinessHours, BlockedPeriod, Weekday } from '../../core/api/api-contracts';
import { normalizeApiError, validationMessage } from '../../core/api/api-error';
import { Button } from '../../shared/components/button/button';
import { FormField, FieldControl } from '../../shared/components/form-field/form-field';
import { EmptyState } from '../../shared/components/empty-state/empty-state';
import { LoadingIndicator } from '../../shared/components/loading-indicator/loading-indicator';
import { ToastService } from '../../shared/components/toast/toast';
import { addCalendarDays, clinicDateKey, formatClinicDate, formatClinicTime, formatPrice } from '../../shared/utils/clinic-format';
import { clinicLocalInput, clinicLocalToIso, normalizePrice, weekdayLabel, weekdays } from './admin-format';

export type ResourceKind = 'services' | 'hours' | 'blocks';
type BlockMode = 'hours' | 'day' | 'period';
type FieldName = 'name' | 'description' | 'duration' | 'price' | 'days' | 'opensAt' | 'closesAt' | 'lunchStart' | 'lunchEnd' | 'startDate' | 'startTime' | 'endDate' | 'endTime' | 'extraDates';
type Resource = Service | BusinessHours | BlockedPeriod;
interface Draft { name: string; description: string; duration: number | null; price: string; weekday: Weekday; opensAt: string; closesAt: string; startsAt: string; endsAt: string; isActive: boolean; }
const emptyDraft = (): Draft => ({ name: '', description: '', duration: 60, price: '', weekday: 1, opensAt: '08:00', closesAt: '12:00', startsAt: '', endsAt: '', isActive: true });
const headings: Record<ResourceKind, string> = { services: 'Serviços', hours: 'Expediente', blocks: 'Períodos bloqueados' };

@Component({ selector: 'app-admin-resources', imports: [CalendarPicker, TimePicker, UiIcon, IconButton, StatusBadge, FormsModule, Button, FormField, FieldControl, EmptyState, LoadingIndicator], templateUrl: './resources-page.html', styleUrl: './resources-page.scss' })
export class ResourcesPage {
  private readonly api = inject(AdminApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly editor = viewChild<ElementRef<HTMLDialogElement>>('editor');
  private readonly createButton = viewChild<ElementRef<HTMLButtonElement>>('createButton');
  readonly kind: ResourceKind = inject(ActivatedRoute).snapshot.data['resource'];
  readonly heading = headings[this.kind];
  readonly items = signal<Resource[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly fieldErrors = signal<Partial<Record<FieldName, string>>>({});
  readonly blockMode = signal<BlockMode>('hours');
  readonly blockModes: readonly {value: BlockMode; label: string}[] = [{value:'hours',label:'Horário específico'},{value:'day',label:'Dia inteiro'},{value:'period',label:'Vários dias'}];
  fieldError(field: FieldName): string { return this.fieldErrors()[field] ?? ''; }
  clearField(field: FieldName): void { this.fieldErrors.update(errors => ({...errors,[field]:undefined})); this.formError.set(''); }
  private showFields(errors: Partial<Record<FieldName,string>>): boolean {
    this.fieldErrors.set(errors);
    const first = Object.keys(errors)[0];
    if (!first) return false;
    afterNextRender(() => { const container = this.editor()?.nativeElement.querySelector<HTMLElement>(`[data-field="${first}"]`); (container?.querySelector<HTMLElement>('.date-trigger') ?? container?.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled])') ?? container?.querySelector<HTMLElement>('button:not([disabled]), summary') ?? container)?.focus(); }, {injector:this.injector});
    return true;
  }
  setBlockMode(mode: BlockMode): void {
    this.blockMode.set(mode); this.fieldErrors.set({}); this.formError.set('');
    const day = this.draft.startsAt.split('T')[0] || clinicDateKey();
    if (mode !== 'period') this.draft.endsAt = day + 'T' + (this.draft.endsAt.split('T')[1] || '18:00');
    if (mode === 'period') this.extraDates.set([]);
  }

  readonly editing = signal(false);
  readonly original = signal<Resource | null>(null);
  readonly weekdays = weekdays;
  draft = emptyDraft();
  readonly selectedDays = signal<Weekday[]>([1]);
  readonly lunch = signal(false);
  lunchStart = '12:00'; lunchEnd = '13:00';
  readonly extraDates = signal<string[]>([]);
  extraDate = '';
  readonly batchNotice = signal('');
  private previousFocus: HTMLElement | null = null;
  toggleDay(day: Weekday): void {
    this.clearField('days');
    if (this.original()) { this.draft.weekday = day; this.selectedDays.set([day]); return; }
    this.selectedDays.update(days => days.includes(day) ? days.filter(d => d !== day) : [...days, day]);
    if (this.selectedDays().length) this.draft.weekday = this.selectedDays()[0];
  }
  setBlockPart(field: 'startsAt' | 'endsAt', part: 'date' | 'time', value: string): void {
    const current = this.draft[field];
    const date = part === 'date' ? value : current.split('T')[0];
    const time = part === 'time' ? value : current.split('T')[1] || '08:00';
    this.draft[field] = `${date}T${time}`;
    if (field === 'startsAt' && part === 'date' && this.blockMode() !== 'period') this.draft.endsAt = `${date}T${this.draft.endsAt.split('T')[1] || '18:00'}`;
    this.clearField(field === 'startsAt' ? (part === 'date' ? 'startDate' : 'startTime') : (part === 'date' ? 'endDate' : 'endTime'));
    this.clearField('endTime');
  }
  addExtraDate(): void { if (this.extraDate && this.extraDate !== this.draft.startsAt.slice(0,10) && !this.extraDates().includes(this.extraDate)) this.extraDates.update(dates => [...dates, this.extraDate].sort()); }
  removeExtraDate(date: string): void { this.extraDates.update(dates => dates.filter(d=>d!==date)); }
  changeDuration(step: number): void { this.draft.duration = Math.max(1, Math.min(1440, (this.draft.duration ?? 60) + step)); this.clearField('duration'); }
  cancelEditor(event: Event): void { event.preventDefault(); this.close(); }

  constructor() { this.load(); }
  load(): void {
    if (this.loading() || this.busy()) return;
    this.loading.set(true); this.error.set('');
    let request: Observable<Resource[]>;
    if (this.kind === 'services') request = this.api.services().pipe(map(response => response.services));
    else if (this.kind === 'hours') request = this.api.businessHours().pipe(map(response => response.businessHours));
    else request = this.api.blockedPeriods().pipe(map(response => response.blockedPeriods));
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: items => { this.items.set(items); this.loading.set(false); },
      error: cause => { this.error.set(normalizeApiError(cause).message); this.loading.set(false); },
    });
  }
  title(item: Resource): string { return 'name' in item ? item.name : 'weekday' in item ? weekdayLabel(item.weekday) : item.title; }
  summary(item: Resource): string {
    if ('durationMinutes' in item) return `${item.durationMinutes} min · ${formatPrice(item.price)}`;
    if ('weekday' in item) return `${item.opensAt} – ${item.closesAt}`;
    return `${formatClinicDate(item.startsAt)} · ${formatClinicTime(item.startsAt)} até ${formatClinicDate(item.endsAt)} · ${formatClinicTime(item.endsAt)}`;
  }
  description(item: Resource): string { return 'description' in item ? item.description ?? '' : ''; }
  start(item?: Resource): void {
    if (this.busy() || this.loading()) return;
    this.draft = emptyDraft(); this.fieldErrors.set({}); this.blockMode.set('hours'); if(this.kind === 'blocks') { const date = clinicDateKey(); this.draft.startsAt = date+'T08:00'; this.draft.endsAt = date+'T18:00'; } this.original.set(item ?? null); this.formError.set(''); this.batchNotice.set(''); this.selectedDays.set([1]); this.lunch.set(false); this.lunchStart = '12:00'; this.lunchEnd = '13:00'; this.extraDates.set([]); this.extraDate = ''; this.previousFocus = document.activeElement as HTMLElement | null;
    if (item) {
      this.draft.isActive = item.isActive;
      if ('name' in item) Object.assign(this.draft, { name: item.name, description: item.description ?? '', duration: item.durationMinutes, price: item.price });
      else if ('weekday' in item) Object.assign(this.draft, { weekday: item.weekday, opensAt: item.opensAt, closesAt: item.closesAt });
      else Object.assign(this.draft, { name: item.title, description: item.description ?? '', startsAt: clinicLocalInput(item.startsAt), endsAt: clinicLocalInput(item.endsAt) });
    }
    if (item && 'startsAt' in item) {
      const [startDate,startTime] = this.draft.startsAt.split('T'); const [endDate,endTime] = this.draft.endsAt.split('T');
      // Preserve the original wire timestamps on edit, including sub-minute precision.
      this.blockMode.set(startDate !== endDate ? 'period' : 'hours');
      if (startTime === '00:00' && endTime === '00:00' && addCalendarDays(startDate,1) === endDate && /T\d{2}:\d{2}:00(?:\.000)?Z$/.test(item.startsAt) && /T\d{2}:\d{2}:00(?:\.000)?Z$/.test(item.endsAt)) this.blockMode.set('day');
    }
    this.selectedDays.set([this.draft.weekday]);
    this.editing.set(true);
    afterNextRender(() => { const dialog = this.editor()?.nativeElement; if (this.editing() && dialog && !dialog.open) { dialog.showModal(); dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true}); } }, { injector: this.injector });
  }
  close(): void {
    if (this.busy()) return;
    const dialog = this.editor()?.nativeElement; if (dialog?.open) dialog.close();
    this.editing.set(false); this.original.set(null); this.formError.set(''); this.draft = emptyDraft();
    const previous = this.previousFocus; this.previousFocus = null;
    afterNextRender(() => { if (previous?.isConnected && previous !== document.body) previous.focus(); else this.createButton()?.nativeElement.focus(); }, { injector: this.injector });
  }
  // The API saves one record per request. Stop at the first failure and reload;
  // never retry a write whose outcome may be unknown.
  private saveBatch<T>(records: T[], write: (record:T)=>Observable<unknown>): void {
    let saved = 0;
    this.busy.set(true);
    from(records).pipe(concatMap(record=>write(record).pipe(tap(()=>saved++))),takeUntilDestroyed(this.destroy)).subscribe({
      complete:()=>{ if(saved!==records.length)return; this.busy.set(false); this.close(); this.toast.show(`${saved} registros salvos.`, 'success'); this.load(); },
      error:cause=>{ this.busy.set(false); this.close(); this.batchNotice.set(`${saved} de ${records.length} registros confirmados. ${normalizeApiError(cause).message} Confira a lista antes de cadastrar os restantes. O último envio pode ter sido concluído.`); this.load(); },
    });
  }
  save(): void {
    if (!this.editing() || this.busy() || this.loading()) return;
    this.formError.set(''); this.fieldErrors.set({}); const draft = this.draft; const original = this.original();
    const name = draft.name.trim(); const description = draft.description.trim() || null;
    let request: Observable<unknown>;
    if (this.kind === 'services') {
      const durationMinutes = draft.duration; const price = normalizePrice(draft.price);
      const errors: Partial<Record<FieldName,string>> = {};
      if (!name) errors.name = 'Informe o nome do procedimento.';
      else if (name.length < 2 || name.length > 100) errors.name = 'Use de 2 a 100 caracteres.';
      if ((description?.length ?? 0) > 2000) errors.description = 'Use até 2000 caracteres.';
      if (durationMinutes === null || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) errors.duration = 'Informe uma duração de 1 a 1440 minutos.';
      if (price === null) errors.price = 'Informe um valor válido, com até duas casas decimais.';
      if (this.showFields(errors) || durationMinutes === null || price === null) return;
      const body = { name, description, durationMinutes, price };
      request = original ? this.api.updateService(original.id, { ...body, isActive: draft.isActive }) : this.api.createService(body);
    } else if (this.kind === 'hours') {
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      const errors: Partial<Record<FieldName,string>> = {};
      if (!weekdays.some(day => day.value === draft.weekday) || (!original && !this.selectedDays().length)) errors.days = 'Selecione ao menos um dia.';
      if (!time.test(draft.opensAt)) errors.opensAt = 'Informe um horário válido (HH:mm).';
      if (!time.test(draft.closesAt)) errors.closesAt = 'Informe um horário válido (HH:mm).';
      else if (!errors.opensAt && draft.opensAt >= draft.closesAt) errors.closesAt = 'O fim deve ser posterior ao início.';
      if (!original && this.lunch()) {
        if (!time.test(this.lunchStart)) errors.lunchStart = 'Informe um horário válido.';
        else if (!errors.opensAt && this.lunchStart <= draft.opensAt) errors.lunchStart = 'O intervalo deve começar após a abertura.';
        if (!time.test(this.lunchEnd)) errors.lunchEnd = 'Informe um horário válido.';
        else if (!errors.lunchStart && this.lunchEnd <= this.lunchStart) errors.lunchEnd = 'O fim do intervalo deve ser posterior ao início.';
        else if (!errors.closesAt && this.lunchEnd >= draft.closesAt) errors.lunchEnd = 'O intervalo deve terminar antes do fechamento.';
      }
      if (this.showFields(errors)) return;
      const body = { weekday: draft.weekday, opensAt: draft.opensAt, closesAt: draft.closesAt };
      if (!original && (this.selectedDays().length > 1 || this.lunch())) {
        const periods = this.selectedDays().flatMap(weekday => this.lunch() ? [{weekday, opensAt:draft.opensAt, closesAt:this.lunchStart},{weekday, opensAt:this.lunchEnd, closesAt:draft.closesAt}] : [{weekday, opensAt:draft.opensAt, closesAt:draft.closesAt}]);
        this.saveBatch(periods, period => this.api.createBusinessHours(period)); return;
      }
      request = original ? this.api.updateBusinessHours(original.id, { ...body, isActive: draft.isActive }) : this.api.createBusinessHours(body);
    } else {
      const existing = original && 'startsAt' in original ? original : null;
      const mode = this.blockMode();
      const startDate = draft.startsAt.split('T')[0];
      const endDate = mode === 'period' ? draft.endsAt.split('T')[0] : startDate;
      const startTime = mode === 'day' ? '00:00' : draft.startsAt.split('T')[1];
      const endTime = mode === 'day' ? '00:00' : draft.endsAt.split('T')[1];
      const errors: Partial<Record<FieldName,string>> = {};
      if (!name) errors.name = 'Informe o título do bloqueio.';
      else if (name.length < 2 || name.length > 100) errors.name = 'Use de 2 a 100 caracteres.';
      if ((description?.length ?? 0) > 2000) errors.description = 'Use até 2000 caracteres.';
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      if (!validDateKey(startDate)) errors.startDate = 'Selecione a data inicial.';
      if (mode === 'period' && (!validDateKey(endDate) || endDate < startDate)) errors.endDate = 'Selecione uma data final válida.';
      if (mode !== 'day' && !time.test(startTime ?? '')) errors.startTime = 'Informe um horário inicial válido.';
      if (mode !== 'day' && !time.test(endTime ?? '')) errors.endTime = 'Informe um horário final válido.';
      const startLocal = `${startDate}T${startTime}`;
      const endLocal = `${mode === 'day' && validDateKey(startDate) ? addCalendarDays(startDate,1) : endDate}T${endTime}`;
      const startsAt = existing && clinicLocalInput(existing.startsAt) === startLocal ? existing.startsAt : clinicLocalToIso(startLocal);
      const endsAt = existing && clinicLocalInput(existing.endsAt) === endLocal ? existing.endsAt : clinicLocalToIso(endLocal);
      if (!errors.startDate && !errors.startTime && !startsAt) errors[mode === 'day' ? 'startDate' : 'startTime'] = 'Data ou horário inexistente no fuso da clínica.';
      if (!errors.startDate && !errors.endDate && !errors.endTime && !endsAt) errors[mode === 'day' ? 'startDate' : 'endTime'] = 'Data ou horário inexistente no fuso da clínica.';
      if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) errors.endTime = 'O fim deve ser posterior ao início.';
      if (this.showFields(errors) || !startsAt || !endsAt) return;
      const body = { title: name, description, startsAt, endsAt };
      if (!original && mode !== 'period' && this.extraDates().length) {
        const dates = this.extraDates().filter(date => date !== startDate);
        if (dates.some(date => !validDateKey(date))) { this.showFields({extraDates:'Confira as datas adicionais.'}); return; }
        const copies = dates.map(date => ({...body, startsAt:clinicLocalToIso(`${date}T${startTime}`), endsAt:clinicLocalToIso(`${mode === 'day' ? addCalendarDays(date,1) : date}T${endTime}`)}));
        if (copies.some(copy => !copy.startsAt || !copy.endsAt || Date.parse(copy.endsAt) <= Date.parse(copy.startsAt))) { this.showFields({extraDates:'Confira as datas adicionais.'}); return; }
        this.saveBatch([body,...copies.map(copy=>({...copy,startsAt:copy.startsAt!,endsAt:copy.endsAt!}))], period=>this.api.createBlockedPeriod(period)); return;
      }
      request = original ? this.api.updateBlockedPeriod(original.id, { ...body, isActive: draft.isActive }) : this.api.createBlockedPeriod(body);
    }
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => { this.busy.set(false); this.close(); this.toast.show('Registro salvo.', 'success'); this.load(); },
      error: cause => {
        this.busy.set(false); const error = normalizeApiError(cause);
        if (error.status === 0 || error.status >= 500 || error.code === 'INVALID_RESPONSE' || error.status === 404) {
          this.close(); this.toast.show(error.message + ' Confira os registros antes de tentar novamente.', 'error'); this.load();
        } else {
          const mapping: Record<string, FieldName> = {name:'name',title:'name',description:'description',durationMinutes:'duration',price:'price',weekday:'days',opensAt:'opensAt',closesAt:'closesAt',startsAt:'startTime',endsAt:'endTime'};
          const fields: Partial<Record<FieldName,string>> = {};
          for (const detail of error.details) { const field = mapping[detail.field]; if (field) fields[this.kind === 'blocks' && this.blockMode() === 'day' && (field === 'startTime' || field === 'endTime') ? 'startDate' : field] = validationMessage(detail.code); }
          if (!this.showFields(fields) || error.details.some(detail => !mapping[detail.field])) this.formError.set(error.message);
        }
      },
    });
  }
}
