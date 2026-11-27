import { addCalendarDays } from './clinic-format';

export interface CalendarDayState {
  kind: 'closed' | 'blocked' | 'unavailable';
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

/** Inclusive bounds for the visible month and its adjacent months. */
export function adjacentMonthRange(month: string): { from: string; to: string } {
  const first = new Date(`${month}-01T00:00:00Z`);
  const start = new Date(first); start.setUTCMonth(start.getUTCMonth() - 1);
  const end = new Date(first); end.setUTCMonth(end.getUTCMonth() + 2); end.setUTCDate(0);
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}
