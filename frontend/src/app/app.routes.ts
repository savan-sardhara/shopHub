import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { AdminLayout } from './layouts/admin-layout/admin-layout';
import { SellerLayout } from './layouts/seller-layout/seller-layout';
import { StorefrontLayout } from './layouts/storefront-layout/storefront-layout';

export const routes: Routes = [
  {
    path: '',
    component: StorefrontLayout,
    children: [
      {
        path: '',
        loadChildren: () =>
          import('./modules/home/home.routes').then((module) => module.HOME_ROUTES),
      },
      {
        path: '',
        loadChildren: () =>
          import('./modules/catalog/catalog.routes').then((module) => module.CATALOG_ROUTES),
      },
      {
        path: '',
        loadChildren: () =>
          import('./modules/auth/auth.routes').then((module) => module.AUTH_ROUTES),
      },
      {
        path: '',
        loadChildren: () =>
          import('./modules/cart/cart.routes').then((module) => module.CART_ROUTES),
      },
      {
        path: '',
        loadComponent: () =>
          import('./layouts/account-layout/account-layout').then((module) => module.AccountLayout),
        children: [
          {
            path: 'account',
            canActivate: [authGuard],
            loadChildren: () =>
              import('./modules/account/account.routes').then((module) => module.ACCOUNT_ROUTES),
          },
          {
            path: 'orders',
            canActivate: [authGuard],
            loadChildren: () =>
              import('./modules/orders/orders.routes').then((module) => module.ORDERS_ROUTES),
          },
          {
            path: 'wishlist',
            loadComponent: () =>
              import('./modules/wishlist/wishlist').then((module) => module.WishlistPage),
          },
        ],
      },
      {
        path: 'seller/apply',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./modules/seller/apply/seller-apply').then((module) => module.SellerApplyPage),
      },
    ],
  },
  {
    path: 'seller',
    component: SellerLayout,
    canActivate: [authGuard, roleGuard('seller')],
    children: [
      {
        path: '',
        loadChildren: () =>
          import('./modules/seller/seller.routes').then((module) => module.SELLER_ROUTES),
      },
    ],
  },
  {
    path: 'admin',
    component: AdminLayout,
    canActivate: [authGuard, roleGuard('admin')],
    children: [
      {
        path: '',
        loadChildren: () =>
          import('./modules/admin/admin.routes').then((module) => module.ADMIN_ROUTES),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
