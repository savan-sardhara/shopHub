import { Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./admin').then((module) => module.AdminPage),
  },
  {
    path: 'reviews',
    loadComponent: () => import('./admin-reviews').then((module) => module.AdminReviewsPage),
  },
  {
    path: 'returns',
    loadComponent: () => import('./admin-returns').then((module) => module.AdminReturnsPage),
  },
];
