/** A contiguous window over the active-first ordered result. */
export interface AppointmentPageWindow {
  offset: number;
  limit: number;
  totalPages: number;
}

/**
 * Reserve a complete history grid independently of the active row on a mixed
 * desktop page. Earlier active-only pages keep the global operational order.
 * The last active row shares a page with history; subsequent pages use the
 * full three-row history capacity. No data is fetched or discarded in the UI.
 */
export function groupedAppointmentPageWindow(
  page: number, active: number, history: number, columns: number,
  role: 'customer' | 'admin',
): AppointmentPageWindow {
  const capacity = 3 * columns;
  if (!active || !history) {
    return { offset: (page - 1) * capacity, limit: capacity, totalPages: Math.ceil((active + history) / capacity) };
  }
  // Reserve the final (possibly incomplete) active row for the mixed page.
  const mixedActive = (active - 1) % columns + 1;
  const leadingActive = active - mixedActive;
  const leadingPages = Math.ceil(leadingActive / capacity);
  const mixedHistory = Math.min(history, (role === 'customer' ? 2 : 3) * columns);
  const totalPages = leadingPages + 1 + Math.ceil((history - mixedHistory) / capacity);
  if (page <= leadingPages) {
    const offset = (page - 1) * capacity;
    return { offset, limit: Math.min(capacity, leadingActive - offset), totalPages };
  }
  if (page === leadingPages + 1) {
    return { offset: leadingActive, limit: mixedActive + mixedHistory, totalPages };
  }
  return { offset: active + mixedHistory + (page - leadingPages - 2) * capacity, limit: capacity, totalPages };
}
