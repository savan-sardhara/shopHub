import { Routes } from '@angular/router';

export const ORDERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./orders').then((module) => module.OrdersPage),
  },
  {
    path: ':id',
    loadComponent: () => import('./order-detail').then((module) => module.OrderDetailPage),
  },
];
