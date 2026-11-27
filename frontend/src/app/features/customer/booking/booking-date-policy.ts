import { type CalendarDateRule, weekdayOf, validDateKey } from '../../../shared/utils/calendar-date';

// Clinic operating policy: Sunday customer bookings are not offered.
// Remove this UI restriction when the clinic adopts Sunday opening hours.
// This is not a replacement for authoritative backend scheduling validation.
export const CUSTOMER_CLOSED_WEEKDAYS: readonly number[] = [0];
export const customerBookingDateRule: CalendarDateRule = day =>
  validDateKey(day) && CUSTOMER_CLOSED_WEEKDAYS.includes(weekdayOf(day))
    ? { kind: 'closed', disabled: true } : null;
