import { Component, computed, input } from '@angular/core';
export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
type DisplayStatus = AppointmentStatus | 'ACTIVE' | 'INACTIVE';
const LABELS: Record<DisplayStatus, string> = {
  PENDING: 'Pendente', CONFIRMED: 'Confirmado', COMPLETED: 'Concluído', CANCELLED: 'Cancelado', ACTIVE: 'Ativo', INACTIVE: 'Inativo',
};
@Component({
  selector: 'app-status-badge',
  template: '<span class="dot" aria-hidden="true"></span>{{ label() }}',
  styleUrl: './status-badge.scss',
  host: { '[attr.data-status]': 'status()' },
})
export class StatusBadge {
  readonly status = input.required<DisplayStatus>();
  readonly label = computed(() => LABELS[this.status()]);
}
