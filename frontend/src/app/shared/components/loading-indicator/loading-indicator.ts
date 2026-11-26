import { Component, input } from '@angular/core';
@Component({ selector: 'app-loading-indicator', template: '<span class="spinner" aria-hidden="true"></span><span>{{ label() }}</span>', styleUrl: './loading-indicator.scss', host: { role: 'status' } })
export class LoadingIndicator { readonly label = input('Carregando…'); }
