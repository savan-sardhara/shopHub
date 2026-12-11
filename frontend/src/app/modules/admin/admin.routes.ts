import { Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./dashboard/admin-dashboard').then((module) => module.AdminDashboardPage),
  },
  {
    path: 'homepage',
    loadComponent: () =>
      import('./homepage/admin-homepage').then((module) => module.AdminHomepagePage),
  },
  {
    path: 'categories',
    loadComponent: () =>
      import('./categories/admin-categories').then((module) => module.AdminCategoriesPage),
  },
  {
    path: 'products',
    loadComponent: () =>
      import('./products/admin-products').then((module) => module.AdminProductsPage),
  },
  {
    path: 'sellers',
    loadComponent: () =>
      import('./sellers/admin-sellers').then((module) => module.AdminSellersPage),
  },
  {
    path: 'reports',
    loadComponent: () =>
      import('./reports/admin-reports').then((module) => module.AdminReportsPage),
  },
  {
    path: 'sellers/:id',
    loadComponent: () =>
      import('./sellers/seller-detail/admin-seller-detail').then(
        (module) => module.AdminSellerDetailPage,
      ),
  },
];
