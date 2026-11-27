import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';
import { guestGuard, workspaceGuard } from './core/guards/access.guards';

const customerGuard = workspaceGuard('CUSTOMER');
const adminGuard = workspaceGuard('ADMIN');

const loadLayout = () => import('./layouts/application-layout/application-layout').then((m) => m.ApplicationLayout);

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
      { path: '', pathMatch: 'full', title: 'Agenda | Rosangela Noda | Podologia', loadComponent: () => import('./features/admin/agenda-page').then(m => m.AgendaPage) },
      { path: 'services', pathMatch: 'full', title: 'Serviços | Rosangela Noda | Podologia', data: { resource: 'services' }, loadComponent: () => import('./features/admin/resources-page').then(m => m.ResourcesPage) },
      { path: 'business-hours', pathMatch: 'full', title: 'Expediente | Rosangela Noda | Podologia', data: { resource: 'hours' }, loadComponent: () => import('./features/admin/resources-page').then(m => m.ResourcesPage) },
      { path: 'blocked-periods', pathMatch: 'full', title: 'Períodos bloqueados | Rosangela Noda | Podologia', data: { resource: 'blocks' }, loadComponent: () => import('./features/admin/resources-page').then(m => m.ResourcesPage) },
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
