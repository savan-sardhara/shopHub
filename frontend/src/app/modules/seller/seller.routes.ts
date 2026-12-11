import { Routes } from '@angular/router';

export const SELLER_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./dashboard/seller-dashboard').then((module) => module.SellerDashboardPage),
  },
  {
    path: 'products',
    loadComponent: () =>
      import('./products/seller-products').then((module) => module.SellerProductsPage),
  },
  {
    path: 'products/new',
    loadComponent: () =>
      import('./products/seller-product-form').then((module) => module.SellerProductFormPage),
  },
  {
    path: 'products/:id/edit',
    loadComponent: () =>
      import('./products/seller-product-form').then((module) => module.SellerProductFormPage),
  },
  {
    path: 'orders',
    loadComponent: () => import('./orders/seller-orders').then((module) => module.SellerOrdersPage),
  },
  {
    path: 'orders/:id',
    loadComponent: () =>
      import('./orders/seller-order-detail').then((module) => module.SellerOrderDetailPage),
  },
  {
    path: 'returns',
    loadComponent: () =>
      import('./returns/seller-returns').then((module) => module.SellerReturnsPage),
  },
  {
    path: 'reviews',
    loadComponent: () =>
      import('./reviews/seller-reviews').then((module) => module.SellerReviewsPage),
  },
  {
    path: 'payments',
    loadComponent: () =>
      import('./payments/seller-payments').then((module) => module.SellerPaymentsPage),
  },
  {
    path: 'refunds',
    loadComponent: () =>
      import('./refunds/seller-refunds').then((module) => module.SellerRefundsPage),
  },
  {
    path: 'reports',
    loadComponent: () =>
      import('./reports/seller-reports').then((module) => module.SellerReportsPage),
  },
  {
    path: 'messages',
    loadComponent: () =>
      import('./messages/seller-messages').then((module) => module.SellerMessagesPage),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./settings/seller-settings').then((module) => module.SellerSettingsPage),
  },
];
