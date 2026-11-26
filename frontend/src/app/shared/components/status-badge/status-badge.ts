import { Component, computed, input } from '@angular/core';
export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
const LABELS: Record<AppointmentStatus, string> = {
  PENDING: 'Pendente', CONFIRMED: 'Confirmado', COMPLETED: 'Concluído', CANCELLED: 'Cancelado',
};
@Component({
  selector: 'app-status-badge',
  template: '<span class="dot" aria-hidden="true"></span>{{ label() }}',
  styleUrl: './status-badge.scss',
  host: { '[attr.data-status]': 'status()' },
})
export class StatusBadge {
  readonly status = input.required<AppointmentStatus>();
  readonly label = computed(() => LABELS[this.status()]);
}
