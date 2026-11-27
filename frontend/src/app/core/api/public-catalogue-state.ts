import { Injectable, signal } from '@angular/core';

/** Allows the public menu to hide a section that is known to be empty. */
@Injectable({ providedIn: 'root' })
export class PublicCatalogueState {
  readonly hasServices = signal<boolean | null>(null);
}
