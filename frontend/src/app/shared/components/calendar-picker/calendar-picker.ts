import { Component, ElementRef, computed, effect, input, output, signal, viewChild } from '@angular/core';
import { Button } from '../button/button';
import { IconButton } from '../icon-button/icon-button';
import { UiIcon } from '../ui-icon/ui-icon';
import { addCalendarDays, clinicDateKey } from '../../utils/clinic-format';
import { type CalendarDateRule, findSelectableDate, validDateKey } from '../../utils/calendar-date';
export { validDateKey } from '../../utils/calendar-date';
export function monthDays(month: string): (string | null)[] {
  const first = new Date(month + '-01T00:00:00Z');
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return [...Array.from({length: first.getUTCDay()}, () => null), ...Array.from({length: days}, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
}
let nextCalendarId = 0;
@Component({selector:'app-calendar-picker', imports:[Button, IconButton, UiIcon], templateUrl:'./calendar-picker.html', styleUrl:'./calendar-picker.scss'})
export class CalendarPicker {
  readonly error = input(''); readonly errorId = `calendar-error-${++nextCalendarId}`;
  readonly dateRule = input<CalendarDateRule>(() => null);
  readonly markedDates = input<ReadonlySet<string>>(new Set<string>());
  readonly label = input('Data'); readonly value = input(''); readonly min = input(''); readonly max = input(''); readonly disabled = input(false); readonly inlineDesktop = input(false);
  readonly valueChange = output<string>(); readonly monthChange = output<string>(); readonly open = signal(false); readonly browsing = signal(''); readonly manualError = signal('');
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('dateTrigger');
  readonly today = clinicDateKey();
  constructor() { effect(() => { this.value(); this.browsing.set(''); }); }
  readonly month = computed(() => this.browsing() || (validDateKey(this.value()) ? this.value() : this.today).slice(0,7));
  readonly days = computed(() => monthDays(this.month()));
  readonly monthLabel = computed(() => new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(this.month()+'-01T00:00:00Z')));
  readonly display = computed(() => validDateKey(this.value()) ? this.value().split('-').reverse().join('/') : 'Selecionar data');
  allowed(day: string): boolean { return !this.disabled() && validDateKey(day) && (!this.min() || day >= this.min()) && (!this.max() || day <= this.max()) && !this.dateRule()(day)?.disabled; }
  toggle(): void { if (!this.disabled()) { this.browsing.set(''); this.manualError.set(''); this.open.update(v=>!v); if (this.open()) this.monthChange.emit(this.month()); } }
  monthAt(step: number): string { const next = new Date(this.month()+'-01T00:00:00Z'); next.setUTCMonth(next.getUTCMonth()+step); return next.toISOString().slice(0,7); }
  canMove(step: number): boolean { const month = this.monthAt(step); return !this.disabled() && month >= "1900-02" && month <= "9998-11" && (!this.min() || month >= this.min().slice(0,7)) && (!this.max() || month <= this.max().slice(0,7)); }
  moveMonth(step: number): void { if(this.canMove(step)) { this.browsing.set(this.monthAt(step)); this.monthChange.emit(this.month()); } }
  choose(day: string): void { if (this.allowed(day)) { this.valueChange.emit(day); this.browsing.set(''); this.manualError.set(''); if(this.open())this.close(); } }
  readonly previous = computed(() => this.findDay(-1));
  readonly next = computed(() => this.findDay(1));
  private findDay(step: -1 | 1): string | null {
    if (this.disabled()) return null;
    const start = validDateKey(this.value()) ? addCalendarDays(this.value(), step) : this.today;
    return findSelectableDate(start, step, day => this.allowed(day), this.min(), this.max());
  }
  shift(step: -1 | 1): void { const day = step === -1 ? this.previous() : this.next(); if (day) this.choose(day); }
  dayLabel(day: string): string {
    const state = this.dateRule()(day);
    return day.split('-').reverse().join('/') + (state?.kind === 'closed' ? ' – sem expediente' : state?.kind === 'blocked' ? ' – expediente bloqueado' : state?.kind === 'unavailable' ? ' – sem horários disponíveis' : '') + (this.markedDates().has(day) ? ' – com agendamentos' : '');
  }
  close(): void { if(!this.open())return; this.open.set(false); this.trigger()?.nativeElement.focus(); }
  onEscape(event: Event): void { if(this.open()){event.preventDefault();event.stopPropagation();this.close();} }
  manual(value: string): void { const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim()); const key=match ? `${match[3]}-${match[2]}-${match[1]}` : value.trim(); if(!this.allowed(key)){const state = validDateKey(key) ? this.dateRule()(key) : null; this.manualError.set(state?.disabled ? (state.kind === 'closed' ? 'Não há expediente nesta data.' : state.kind === 'blocked' ? 'O expediente desta data está bloqueado.' : 'Não há horários disponíveis nesta data.') : 'Informe uma data válida dentro do período.');return;}this.choose(key); }
}
