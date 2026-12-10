import { Routes } from '@angular/router';

export const SELLER_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./seller-dashboard').then((module) => module.SellerDashboardPage),
  },
  {
    path: 'products',
    loadComponent: () => import('./seller-products').then((module) => module.SellerProductsPage),
  },
  {
    path: 'products/new',
    loadComponent: () =>
      import('./seller-product-form').then((module) => module.SellerProductFormPage),
  },
  {
    path: 'products/:id/edit',
    loadComponent: () =>
      import('./seller-product-form').then((module) => module.SellerProductFormPage),
  },
  {
    path: 'orders',
    loadComponent: () => import('./seller-orders').then((module) => module.SellerOrdersPage),
  },
  {
    path: 'orders/:id',
    loadComponent: () =>
      import('./seller-order-detail').then((module) => module.SellerOrderDetailPage),
  },
  {
    path: 'returns',
    loadComponent: () => import('./seller-returns').then((module) => module.SellerReturnsPage),
  },
  {
    path: 'reviews',
    loadComponent: () => import('./seller-reviews').then((module) => module.SellerReviewsPage),
  },
  {
    path: 'payments',
    loadComponent: () => import('./seller-payments').then((module) => module.SellerPaymentsPage),
  },
  {
    path: 'refunds',
    loadComponent: () => import('./seller-refunds').then((module) => module.SellerRefundsPage),
  },
  {
    path: 'settings',
    loadComponent: () => import('./seller-settings').then((module) => module.SellerSettingsPage),
  },
];
