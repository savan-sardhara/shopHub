import { Routes } from '@angular/router';

export const SELLER_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./seller-dashboard').then((module) => module.SellerDashboardPage),
  },
];
