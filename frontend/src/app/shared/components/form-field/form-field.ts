import { Component, Directive, computed, input } from '@angular/core';

@Directive({
  selector: 'input[appFieldControl], textarea[appFieldControl], select[appFieldControl]',
  host: {
    'class': 'ui-field-control',
    '[id]': 'controlId()',
    '[attr.placeholder]': '" "',
    '[attr.aria-describedby]': 'descriptionIds()',
    '[attr.aria-invalid]': 'invalid() ? "true" : null',
  },
})
export class FieldControl {
  readonly controlId = input.required<string>();
  readonly descriptionIds = input<string | null>(null);
  readonly invalid = input(false);
}

@Component({
  selector: 'app-form-field',
  templateUrl: './form-field.html',
  styleUrl: './form-field.scss',
  exportAs: 'formField',
})
export class FormField {
  readonly controlId = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly error = input('');
  readonly required = input(false);
  readonly descriptionIds = computed(() => [
    this.hint() && !this.error() ? `${this.controlId()}-hint` : '',
    this.error() ? `${this.controlId()}-error` : '',
  ].filter(Boolean).join(' ') || null);
}
