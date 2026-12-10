import { Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./admin-dashboard').then((module) => module.AdminDashboardPage),
  },
  {
    path: 'homepage',
    loadComponent: () => import('./admin-homepage').then((module) => module.AdminHomepagePage),
  },
  {
    path: 'categories',
    loadComponent: () => import('./admin-categories').then((module) => module.AdminCategoriesPage),
  },
  {
    path: 'products',
    loadComponent: () => import('./admin-products').then((module) => module.AdminProductsPage),
  },
  {
    path: 'sellers',
    loadComponent: () => import('./admin-sellers').then((module) => module.AdminSellersPage),
  },
];
