import { Routes } from '@angular/router';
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
      { path: '**', redirectTo: '' },
    ],
  },
];
