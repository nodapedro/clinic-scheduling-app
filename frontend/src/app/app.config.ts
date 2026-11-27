import { provideHttpClient, withInterceptors, withNoXsrfProtection } from '@angular/common/http';
import { sessionExpiryInterceptor } from './core/session/session-expiry.interceptor';
import { apiInterceptor } from './core/api/api.interceptor';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';

registerLocaleData(localePt, 'pt-BR');

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withNoXsrfProtection(), withInterceptors([sessionExpiryInterceptor, apiInterceptor])),
    provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' })),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
  ],
};
