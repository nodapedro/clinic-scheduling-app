import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Início | Clinic Scheduling App',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: 'dev/components',
    canMatch: [() => isDevMode()],
    title: 'Componentes | Clinic Scheduling App',
    loadComponent: () => import('./features/component-playground/component-playground').then((m) => m.ComponentPlayground),
  },
  {
    path: '**',
    title: 'Página não encontrada | Clinic Scheduling App',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
];
