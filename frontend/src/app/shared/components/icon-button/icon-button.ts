import { Directive, input } from '@angular/core';

@Directive({
  selector: 'button[appIconButton]',
  host: {
    'class': 'ui-icon-button',
    '[attr.aria-label]': 'label()',
    '[disabled]': 'disabled()',
  },
})
export class IconButton {
  readonly label = input.required<string>();
  readonly disabled = input(false);
}
