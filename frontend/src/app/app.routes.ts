import { isDevMode } from '@angular/core';
import { Route, Routes } from '@angular/router';
import { guestGuard, workspaceGuard } from './core/guards/access.guards';

const customerGuard = workspaceGuard('CUSTOMER');
const adminGuard = workspaceGuard('ADMIN');

const loadLayout = () => import('./layouts/application-layout/application-layout').then((m) => m.ApplicationLayout);

function placeholder(path: string, heading: string, description: string): Route {
  return {
    path,
    pathMatch: 'full',
    title: `${heading} | Rosangela Noda | Podologia`,
    data: { heading, description },
    loadComponent: () => import('./features/navigation-placeholder/navigation-placeholder').then((m) => m.NavigationPlaceholder),
  };
}

export const routes: Routes = [
  {
    path: 'dev/components',
    canMatch: [() => isDevMode()],
    title: 'Componentes | Rosangela Noda | Podologia',
    loadComponent: () => import('./features/component-playground/component-playground').then((m) => m.ComponentPlayground),
  },
  {
    path: 'customer',
    canActivate: [customerGuard],
    canActivateChild: [customerGuard],
    data: { layout: 'customer' },
    loadComponent: loadLayout,
    children: [
      { path: '', pathMatch: 'full', title: 'Meus agendamentos | Rosangela Noda | Podologia', loadComponent: () => import('./features/customer/appointments/appointments-page').then(m => m.AppointmentsPage) },
      { path: 'booking', pathMatch: 'full', title: 'Agendar horário | Rosangela Noda | Podologia', loadComponent: () => import('./features/customer/booking/booking-page').then(m => m.BookingPage) },
    ],
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    canActivateChild: [adminGuard],
    data: { layout: 'admin' },
    loadComponent: loadLayout,
    children: [
      placeholder('', 'Agenda', 'A agenda administrativa será integrada à API na etapa de administração.'),
      placeholder('services', 'Serviços', 'O gerenciamento de serviços será implementado na área administrativa.'),
      placeholder('business-hours', 'Expediente', 'O gerenciamento dos horários de atendimento será implementado na área administrativa.'),
      placeholder('blocked-periods', 'Períodos bloqueados', 'O gerenciamento de períodos indisponíveis será implementado na área administrativa.'),
    ],
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Entrar | Rosangela Noda | Podologia',
    data: { mode: 'login' },
    loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    title: 'Criar conta | Rosangela Noda | Podologia',
    data: { mode: 'register' },
    loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage),
  },
  {
    path: '',
    data: { layout: 'public' },
    loadComponent: loadLayout,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Início | Rosangela Noda | Podologia',
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      { path: 'services', pathMatch: 'full', redirectTo: '/#servicos' },
      { path: 'about', pathMatch: 'full', redirectTo: '/#sobre' },
      {
        path: '**',
        title: 'Página não encontrada | Rosangela Noda | Podologia',
        loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
