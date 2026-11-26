import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Início | Clinic Scheduling App',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: '**',
    title: 'Página não encontrada | Clinic Scheduling App',
    loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
  },
];
