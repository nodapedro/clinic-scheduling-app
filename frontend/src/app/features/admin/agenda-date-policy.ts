import type { BlockedPeriod, BusinessHours } from '../../core/api/api-contracts';
import { type CalendarDateRule, type CalendarDayState, validDateKey, weekdayOf } from '../../shared/utils/calendar-date';
import { clinicLocalToIso } from './admin-format';

interface Interval { start: number; end: number; }

function mergeIntervals(intervals: Interval[]): Interval[] {
  const merged: Interval[] = [];
  for (const interval of intervals.sort((a, b) => a.start - b.start)) {
    const previous = merged[merged.length - 1];
    if (previous && previous.end >= interval.start) previous.end = Math.max(previous.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

/** A snapshot-based calendar hint, not an appointment availability calculation. */
export function createAgendaDateRule(hours: readonly BusinessHours[], blocks: readonly BlockedPeriod[],
  markedDates: ReadonlySet<string>, completeAppointmentIndex: boolean): CalendarDateRule {
  const activeHours = hours.filter(hour => hour.isActive);
  const intervals = mergeIntervals(blocks.filter(block => block.isActive).map(block => ({
    start: Date.parse(block.startsAt), end: Date.parse(block.endsAt),
  })).filter(interval => Number.isFinite(interval.start) && Number.isFinite(interval.end) && interval.start < interval.end));
  const cache = new Map<string, CalendarDayState | null>();
  return day => {
    if (!validDateKey(day)) return null;
    if (cache.has(day)) return cache.get(day) ?? null;
    const periods = activeHours.filter(hour => hour.weekday === weekdayOf(day));
    let kind: CalendarDayState['kind'] | null = null;
    if (!periods.length) kind = 'closed';
    else if (intervals.length && periods.every(period => {
      const opens = clinicLocalToIso(`${day}T${period.opensAt}`);
      const closes = clinicLocalToIso(`${day}T${period.closesAt}`);
      // Unknown local timestamps must not be interpreted as a closed day.
      if (!opens || !closes) return false;
      const start = Date.parse(opens), end = Date.parse(closes);
      return start < end && intervals.some(block => block.start <= start && block.end >= end);
    })) kind = 'blocked';
    // A partial index cannot prove absence; existing appointments always win.
    const state = kind ? { kind, disabled: completeAppointmentIndex && !markedDates.has(day) } : null;
    cache.set(day, state);
    return state;
  };
}
