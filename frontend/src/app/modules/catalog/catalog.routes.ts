import { Routes } from '@angular/router';

export const CATALOG_ROUTES: Routes = [
  {
    path: 'shop',
    loadComponent: () => import('./catalog').then((module) => module.Catalog),
  },
  {
    path: 'product/:slug',
    loadComponent: () => import('./product-detail').then((module) => module.ProductDetailPage),
  },
];
