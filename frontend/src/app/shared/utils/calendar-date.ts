import { addCalendarDays } from './clinic-format';

export interface CalendarDayState {
  kind: 'closed' | 'blocked';
  disabled: boolean;
}
export type CalendarDateRule = (day: string) => CalendarDayState | null;

export function validDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
}

export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

// A bounded search keeps arrow navigation responsive, even with no active hours.
// Direct month navigation and manual entry remain available beyond the search window.
export function findSelectableDate(start: string, step: -1 | 1, allowed: (day: string) => boolean,
  min = '', max = ''): string | null {
  if (!validDateKey(start)) return null;
  let day = start;
  for (let i = 0; i < 366; i++) {
    if (!validDateKey(day) || (step === -1 && min && day < min) || (step === 1 && max && day > max)) return null;
    if ((!min || day >= min) && (!max || day <= max) && allowed(day)) return day;
    day = addCalendarDays(day, step);
  }
  return null;
}
