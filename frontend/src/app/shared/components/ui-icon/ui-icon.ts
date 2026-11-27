import { Component, input } from '@angular/core';
const paths = {
  search: 'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  clock: 'M12 7v5l3 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
  left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6', down: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'm6 6 12 12M18 6 6 18',
  check: 'm5 12 4 4L19 6', success: 'M22 12a10 10 0 1 1-10-10M7 12l4 4L21 5',
  empty: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm4 10 6 6m0-6-6 6',
  edit: 'm14 5 5 5M4 20l5-1L20 8a2 2 0 0 0-4-4L5 15l-1 5Z',
  refresh: 'M20 7a9 9 0 0 0-15-2L2 8m0-5v5h5m-3 9a9 9 0 0 0 15 2l3-3m0 5v-5h-5',
  person: 'M20 21v-2a7 7 0 0 0-16 0v2M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
  location: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  whatsapp: 'M20.5 11.7a8.5 8.5 0 0 1-12.6 7.5L3 21l1.7-4.8A8.5 8.5 0 1 1 20.5 11.7ZM8.5 7.7l1.7 2.5-1.1 1a7 7 0 0 0 3.7 3.7l1-1.1 2.5 1.7c.5.4-.4 2-1.8 1.8-4.3-.7-7.1-3.5-7.8-7.8-.2-1.4 1.4-2.3 1.8-1.8Z',
  phone: 'M4 3h4l2 5-3 2a15 15 0 0 0 7 7l2-3 5 2v4c0 2-3 2-5 1C8 18 5 15 3 7c-1-2-1-4 1-4Z',
} as const;
export type IconName = keyof typeof paths;
@Component({ selector: 'app-ui-icon', template: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="path()" /></svg>', styles: ':host{display:inline-flex;flex:none;inline-size:var(--icon-size,1.5rem);block-size:var(--icon-size,1.5rem);vertical-align:middle}svg{width:100%;height:100%}' })
export class UiIcon { readonly name = input.required<IconName>(); path(): string { return paths[this.name()]; } }
