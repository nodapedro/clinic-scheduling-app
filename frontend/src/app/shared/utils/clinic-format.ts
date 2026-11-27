export const CLINIC_TIME_ZONE = 'America/Sao_Paulo';
const dateKeyFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const dateFormatter = new Intl.DateTimeFormat('pt-BR', { timeZone: CLINIC_TIME_ZONE, dateStyle: 'medium' });
const timeFormatter = new Intl.DateTimeFormat('pt-BR', { timeZone: CLINIC_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const moneyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function clinicDateKey(date = new Date()): string {
  const parts = dateKeyFormatter.formatToParts(date);
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addCalendarDays(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatClinicDate(instant: string): string { return dateFormatter.format(new Date(instant)); }
export function formatClinicTime(instant: string): string { return timeFormatter.format(new Date(instant)); }
export function formatPrice(amount: string): string { return moneyFormatter.format(Number(amount)); }
