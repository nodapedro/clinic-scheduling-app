import type { AdministrativeStatus, AppointmentDetails, Weekday } from '../../core/api/api-contracts';
import { CLINIC_TIME_ZONE } from '../../shared/utils/clinic-format';

export const weekdays: readonly { value: Weekday; label: string }[] = [
  { value: 1, label: 'Segunda-feira' }, { value: 2, label: 'Terça-feira' },
  { value: 3, label: 'Quarta-feira' }, { value: 4, label: 'Quinta-feira' },
  { value: 5, label: 'Sexta-feira' }, { value: 6, label: 'Sábado' }, { value: 0, label: 'Domingo' },
];
export function weekdayLabel(value: Weekday): string { return weekdays.find(day => day.value === value)?.label ?? ''; }
const localFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CLINIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export function clinicLocalInput(instant: string): string {
  const parts = localFormatter.formatToParts(new Date(instant));
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}
// Resolve the wall time in the clinic's zone, never in the administrator's device zone.
// Reject nonexistent/ambiguous times rather than silently moving a blocked interval.
export function clinicLocalToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const nominal = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(nominal) || new Date(nominal).toISOString().slice(0, 16) !== value) return null;
  const matches = new Set<number>();
  for (const delta of [-86400000, 0, 86400000]) {
    const probe = nominal + delta;
    const offset = Date.parse(`${clinicLocalInput(new Date(probe).toISOString())}:00Z`) - probe;
    const candidate = nominal - offset;
    if (clinicLocalInput(new Date(candidate).toISOString()) === value) matches.add(candidate);
  }
  return matches.size === 1 ? new Date([...matches][0]).toISOString() : null;
}
export function normalizePrice(value: string): string | null {
  const price = value.trim().replace(',', '.');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(price)) return null;
  return Number(price).toFixed(2);
}
export function allowedActions(item: AppointmentDetails, now = Date.now()): AdministrativeStatus[] {
  const ended = Date.parse(item.endsAt) <= now;
  if (item.status === 'PENDING') return ended ? ['CANCELLED'] : ['CONFIRMED', 'CANCELLED'];
  if (item.status === 'CONFIRMED') return ended ? ['COMPLETED', 'CANCELLED'] : ['CANCELLED'];
  return [];
}
