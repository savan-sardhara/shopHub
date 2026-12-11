# Frontend foundations: Q20-Q21 and Q23-Q29

> **Status:** answers for Q20, Q21, and Q23-Q29. Q22 is intentionally skipped in the original prompt.
>
> **Scope:** the Angular application's overall organization, the role of `src/app/core/`, a
> file-by-file explanation of the core folder, the wishlist and layout decisions, the admin module,
> the frontend's separation strategy, and the complete frontend authentication flow.
>
> **Primary files:** `frontend/src/app/app.*`, `frontend/src/app/core/**`,
> `frontend/src/app/layouts/**`, `frontend/src/app/modules/*.routes.ts`,
> `frontend/src/app/modules/*/*.service.ts`, `frontend/src/app/shared/**`,
> `frontend/src/main.ts`, `frontend/src/main.server.ts`, `frontend/src/server.ts`,
> `frontend/src/styles.css`, and `frontend/angular.json`.

This is one Angular application, not several apps. It contains three visible shells inside one
codebase:

- the customer storefront, including account, orders, and wishlist;
- the seller console at `/seller`;
- the admin console at `/admin`.

The organization is **feature-based**, with a small cross-cutting `core/`, a reusable `shared/ui/`
area, and route-level layouts. It is not a classic Angular `NgModule` codebase: Angular 22 standalone
components and functional router APIs are used throughout.

---

## Q20. Frontend organization and general structure

### Short answer

The frontend is organized by **business feature and shell**, not by technical type:

- `core/` holds singleton cross-cutting state and infrastructure used by many features.
- `shared/ui/` holds reusable presentation pieces.
- `layouts/` holds the four visible application shells.
- `modules/` holds lazy-loaded feature pages plus their feature services and route files.
- the root `app.*` files describe the application, the router, the HTTP pipeline, SSR, and the global
  confirm dialog.

Angular handles routing and rendering; RxJS handles HTTP streams and router event streams; signals
handle local and shared state; Tailwind provides the design system. There is no NgRx, Redux, or other
global store.

### Technology stack

`frontend/package.json` shows the actual stack:

| Concern            | Choice                                                     |
| ------------------ | ---------------------------------------------------------- |
| Framework          | Angular 22 standalone components                           |
| Rendering          | Angular SSR through Express and `@angular/ssr`             |
| HTTP               | `HttpClient` with `withFetch()`                            |
| Reactive streams   | RxJS 7                                                     |
| Local/shared state | Angular signals, `computed`, `resource`, and `toSignal`    |
| Forms              | Reactive Forms and some template-driven forms              |
| Styling            | Tailwind CSS v4 through PostCSS, plus a small global theme |
| Testing            | Vitest through Angular's unit-test builder                 |
| Formatting         | Prettier, 100 columns, single quotes, Angular HTML parser  |

The build is configured in `frontend/angular.json` as an application with a browser entry
`src/main.ts`, a server entry `src/main.server.ts`, and an SSR entry `src/server.ts`.

### High-level directory map

```text
frontend/src/
  main.ts                     browser bootstrap
  main.server.ts              server bootstrap for SSR
  server.ts                   Express server that serves browser assets and renders Angular
  index.html                  document shell, fonts, meta description, theme color
  styles.css                  global Tailwind import and ShopHub design tokens

  environments/
    environment.ts            development API URL
    environment.production.ts production replacement API URL

  app/
    app.ts                    root component: router outlet + global confirm dialog
    app.html                  router-outlet and app-confirm-dialog
    app.config.ts             browser application providers
    app.config.server.ts      merges browser config with server rendering providers
    app.routes.ts             top-level route tree and lazy feature loading
    app.routes.server.ts      per-route SSR render modes

    core/
      analytics/              first-party page-view tracking
      auth/                   session state and bearer/refresh interceptor
      guards/                 functional auth, guest, and role guards
      http/                   HTTP error interceptor
      models/                 shared API and domain TypeScript interfaces
      payments/               Razorpay Checkout.js wrapper
      utils/                  API error parsing and pricing helpers
      wishlist/               local-only saved-items state

    layouts/
      storefront-layout/      customer header, footer, mobile nav, bag/wishlist badges
      account-layout/         account section nav around account/orders/wishlist
      seller-layout/          seller sidebar/drawer and notification badges
      admin-layout/           admin sidebar/drawer

    modules/
      auth/                   login, register, forgot/reset password, verify email
      home/                   storefront home page
      catalog/                shop, product detail, and the search route
      search/                 search page
      cart/                   bag and checkout
      account/                customer profile and addresses
      orders/                 order list and detail
      wishlist/               saved-items page
      reviews/                embedded product review UI and review API client
      returns/                shared return API client
      reports/                shared product-report API client
      seller/                 one seller console feature with nested subfolders
      admin/                  one admin console feature with nested subfolders

    shared/
      ui/                     price pipe, product card, global confirm/reason dialog
```

The folder names describe responsibility, not Angular artifact type. There is no
`components/`, `services/`, or `models/` folder at the app root.

### Boot sequence

The browser path is:

1. `src/main.ts` calls `bootstrapApplication(App, appConfig)`.
2. `App` renders `<router-outlet />` and one global `<app-confirm-dialog />`.
3. `appConfig` installs:
   - browser global error listeners;
   - the router with in-memory scroll restoration and anchor scrolling;
   - client hydration;
   - a browser-only auth-restore initializer;
   - a browser-only analytics initializer;
   - `HttpClient` using Fetch and the auth/error interceptors.

The auth initializer awaits `AuthService.restoreSession()` before bootstrap continues. The analytics
initializer calls `AnalyticsService.start()`. Both are skipped during SSR.

The server path is:

1. `src/main.server.ts` bootstraps `App` with `app.config.server.ts`.
2. `app.config.server.ts` merges the normal browser `appConfig` with
   `provideServerRendering(withRoutes(serverRoutes))`.
3. `src/server.ts` creates an Express app, serves static browser assets from `dist/.../browser`, and
   sends other requests to `AngularNodeAppEngine`.
4. The Express server listens on `PORT` or `4000` when run directly.

### Route composition

`frontend/src/app/app.routes.ts:8` defines four top-level route groups:

1. Storefront at path `''`, using `StorefrontLayout`.
2. Seller console at `seller`, using `SellerLayout`.
3. Admin console at `admin`, using `AdminLayout`.
4. A wildcard redirect back to `''`.

The storefront group has several empty-path children. Most lazy-load a feature route array; the
account group lazy-loads the `AccountLayout` component and then its own children. Angular combines
those child paths at the same parent level. The paths do not collide because each feature route file
contributes its own distinct path.

The account area is a pathless child of the storefront:

```text
'' -> StorefrontLayout
  '' -> home.routes
  '' -> catalog.routes
  '' -> auth.routes
  '' -> cart.routes
  '' -> AccountLayout
    'account' -> account.routes, guarded
    'orders'  -> orders.routes, guarded
    'wishlist' -> WishlistPage
  'seller/apply' -> SellerApplyPage, guarded
```

That nesting is why the account pages keep the storefront header/footer and also show the account
section navigation. `/wishlist` is public: `AccountLayout` renders its nav only when a user exists,
otherwise it just renders the page. That is why a guest can save items without an account.

The full route tree is:

| URL                         | Shell              | Page / feature                     | Guard(s)           |
| --------------------------- | ------------------ | ---------------------------------- | ------------------ |
| `/`                         | Storefront         | Home                               | none               |
| `/shop`                     | Storefront         | Catalog                            | none               |
| `/product/:slug`            | Storefront         | Product detail                     | none               |
| `/search`                   | Storefront         | Search                             | none               |
| `/login`                    | Storefront         | Login                              | guest              |
| `/register`                 | Storefront         | Register                           | guest              |
| `/forgot-password`          | Storefront         | Forgot password                    | none               |
| `/reset-password`           | Storefront         | Reset password                     | none               |
| `/verify-email`             | Storefront         | Email verification                 | none               |
| `/cart`                     | Storefront         | Cart                               | none               |
| `/checkout`                 | Storefront         | Checkout                           | auth               |
| `/account`                  | Storefront+Account | Account overview/profile/addresses | auth               |
| `/orders`                   | Storefront+Account | Order list                         | auth               |
| `/orders/:id`               | Storefront+Account | Order detail                       | auth               |
| `/wishlist`                 | Storefront+Account | Saved items                        | none               |
| `/seller/apply`             | Storefront         | Seller application                 | auth               |
| `/seller`                   | Seller             | Seller dashboard                   | auth + seller role |
| `/seller/products`          | Seller             | Seller product list                | auth + seller role |
| `/seller/products/new`      | Seller             | Create product                     | auth + seller role |
| `/seller/products/:id/edit` | Seller             | Edit product                       | auth + seller role |
| `/seller/orders`            | Seller             | Seller order list                  | auth + seller role |
| `/seller/orders/:id`        | Seller             | Seller order detail                | auth + seller role |
| `/seller/returns`           | Seller             | Seller returns                     | auth + seller role |
| `/seller/reviews`           | Seller             | Seller reviews                     | auth + seller role |
| `/seller/payments`          | Seller             | Seller payment visibility          | auth + seller role |
| `/seller/refunds`           | Seller             | Seller refund visibility           | auth + seller role |
| `/seller/reports`           | Seller             | Seller product reports             | auth + seller role |
| `/seller/messages`          | Seller             | Admin conversation                 | auth + seller role |
| `/seller/settings`          | Seller             | Store settings                     | auth + seller role |
| `/admin`                    | Admin              | Admin dashboard                    | auth + admin role  |
| `/admin/homepage`           | Admin              | Homepage merchandising             | auth + admin role  |
| `/admin/categories`         | Admin              | Category management                | auth + admin role  |
| `/admin/products`           | Admin              | Featured product search            | auth + admin role  |
| `/admin/sellers`            | Admin              | Seller applications and stores     | auth + admin role  |
| `/admin/sellers/:id`        | Admin              | Seller detail and conversation     | auth + admin role  |
| `/admin/reports`            | Admin              | Product reports                    | auth + admin role  |
| unmatched                   | none               | Redirect to `/`                    | none               |

Two details matter:

- `/seller/apply` is inside the **storefront** shell, not the seller console, because the applicant is
  not an approved seller yet.
- `/wishlist` is inside the **account layout** but not guarded. The layout conditionally hides the
  account navigation for guests.

### The feature-module pattern

A typical feature is a folder containing:

- a page component (`<feature>.ts`);
- its template (`<feature>.html`);
- optional feature CSS;
- a root-scoped API service (`<feature>.service.ts`);
- a route array (`<feature>.routes.ts`) when the feature owns routes.

Examples:

- `home/`: `home.ts`, `home.html`, `home.service.ts`, `home.routes.ts`.
- `catalog/`: `catalog.*`, `product-detail.*`, `catalog.service.ts`, `catalog.routes.ts`.
- `cart/`: `cart.*`, `checkout/`, `cart.service.ts`, `cart.routes.ts`.
- `orders/`: `orders.*`, `order-detail.*`, `orders.service.ts`, `orders.routes.ts`.

Not every module owns routes. `reviews/` is embedded inside product detail, `returns/` and `reports/`
are shared API clients used by order/customer/seller/admin pages, and `search/` is routed from
catalog's route array. This is why the `modules/` folder is not perfectly uniform.

Page components are standalone and lazy-loaded with `loadComponent`. Feature route arrays are
lazy-loaded with `loadChildren`. `StorefrontLayout`, `SellerLayout`, and `AdminLayout` are statically
imported in `app.routes.ts`, so their code is in the initial route graph. `AccountLayout` is itself
lazy-loaded with `loadComponent`, because it is only needed for the account area.

Components declare their template dependencies in `imports` rather than through an NgModule. They
inject services with `inject()` and expose signals/resources to templates. There is no NgModule
anywhere in `src/app`.

### State and data flow

There are four layers of state:

1. **Server state** fetched with `HttpClient` and exposed as an RxJS `Observable` by feature services.
2. **Resource state** created with Angular's `resource()` in page components. A resource wraps a
   promise or observable loader and exposes `value`, `status`, `error`, and `reload`.
3. **Local component state** held in `signal()` for forms, loading flags, errors, dialogs, and
   selections.
4. **Cross-feature singleton state** held in root-scoped services:
   - `AuthService`: user and in-memory access token;
   - `WishlistService`: saved products in local storage;
   - `CartService`: current cart state;
   - `ConfirmDialogService`: global dialog state.

The normal read path is:

```text
page component
  -> inject feature service
  -> HttpClient GET
  -> unwrap { success, data, meta }
  -> resource/computed signal
  -> template
```

Feature services are almost always `providedIn: 'root'`, even when the feature route is lazy. This
keeps them as app-wide singletons once loaded, lets layouts share them, and avoids per-component
providers. It also means a feature service can retain state after leaving its route.

There is no global normalized entity cache. Each page loads what it needs. After a mutation, a page
usually reloads its resource or updates its local signal directly. That is simple and predictable for
this app size, but it can produce duplicate GETs and stale data across tabs/pages.

### Dependency direction

The intended direction is:

```mermaid
flowchart TD
    Main[main.ts / main.server.ts] --> App[App]
    App --> Routes[app.routes.ts]
    Routes --> Layouts[layouts]
    Layouts --> Pages[modules pages]
    Pages --> FeatureServices[modules feature services]
    FeatureServices --> HttpClient[HttpClient + interceptors]
    HttpClient --> API[Backend /api/v1]

    Pages --> Core[core state, auth, models, utils]
    Layouts --> Core
    FeatureServices --> Core
    Core --> Env[environments]
    Core --> CoreModels[core models]
    Shared[shared/ui] --> Core
    Pages --> Shared
    Layouts --> Shared
```

Observed exceptions:

- `shared/ui/product-card/product-card.ts` imports `modules/cart/cart.service` to support quick add.
  The shared UI is therefore app-specific and depends on a feature.
- `layouts/storefront-layout/storefront-layout.ts` imports the cart service directly.
- `layouts/seller-layout/seller-layout.ts` imports the seller notification service directly.

So the arrows are pragmatic, not enforced by an ESLint boundary rule. The core folder itself does not
import feature modules; the leaks are from shared/layouts into features.

### SSR and rendering strategy

`app.routes.server.ts` assigns render modes:

- **Client** for routes that need browser session/cookie state or local storage: auth pages, account,
  cart, checkout, orders, wishlist, seller, and admin.
- **Server** for the public storefront: home, shop, product detail, search, and the wildcard.
- `seller/**` also covers `/seller/apply`.
- `/orders/**` is listed separately from `/orders` so order detail pages are client-rendered.

The SSR server is intentionally thin. It serves built assets and delegates to Angular's Node engine.
It does not duplicate the backend API. Public pages can still fetch the backend during SSR through the
absolute `environment.apiUrl`; there is no dev proxy.

`angular.json` restricts SSR security `allowedHosts` to `localhost` and `127.0.0.1`. That must be
updated for a real deployed hostname.

### Styling and design system

`src/styles.css` contains the global Tailwind import and the ShopHub `@theme` tokens:

- fonts: Newsreader for display, Manrope for body, Source Code Pro for mono;
- colors: canvas, surface, forest, forest-soft, terracotta, citrus, ink, muted, hairline;
- radii: chip, control, card, panel;
- spacing: section and section-lg.

Component CSS is used only when a page needs more than utility classes. Global styles are not
duplicated in feature files. The visual language is the "Editorial commerce" ShopHub design system
documented under `docs/design/`.

### What works well

- The feature folders map closely to business areas, so a change usually has an obvious home.
- Route-level lazy loading keeps the initial bundle smaller for the storefront.
- Layouts prevent the header, footer, seller navigation, and admin navigation from being copied into
  every page.
- Functional guards and interceptors are concise and testable.
- Signals/resources make loading and derived state explicit without a large state library.
- The API envelope is unwrapped in services, so components deal in domain objects.
- Absolute API URLs mean the same service code works in browser and SSR without a proxy.
- Standalone components keep template dependencies visible.

### Weaknesses and things to know

- **The folder boundary is not enforced.** Shared UI imports a feature service, and layouts import
  feature services. Without lint rules, these dependencies will continue to drift.
- **Not every module follows the same shape.** Some have route files and services, some only a
  component, some only a service. Q34-Q37 examine those cases.
- **Feature services are app-wide singletons despite living under lazy feature folders.** That is
  convenient but can hide lifecycle and caching assumptions.
- **There is no route title strategy.** Pages set `Title` manually in constructors, so new pages can
  forget it.
- **There is no explicit `OnPush` change detection.** Angular 22 signals still drive updates, but the
  components rely on the default strategy.
- **The production environment file still points at `http://localhost:3000/api/v1`.** File replacement
  is wired, but the production URL is not deployment-ready.
- **The root route file contains several empty-path route groups.** It is valid Angular, but scanning
  the URL space requires opening each feature route file.
- **Some domain types live outside `core/models`.** `AdminDashboard`, admin categories/products, and
  admin seller detail types are declared inside `modules/admin/admin.service.ts`.
- **No lint-level architecture checks or barrel exports.** Imports use long relative paths, and there
  is no boundary test that prevents core from importing a feature.

### Likely interview questions for frontend organization

- Why is the app organized by feature instead of by components/services/models?
- Why are there layouts as well as feature modules?
- How does Angular combine several empty-path route groups under one layout?
- Why is `/seller/apply` in the storefront shell but `/seller` is a separate top-level shell?
- Which routes are client-rendered and why?
- What is lazy-loaded: components, route arrays, services, or layouts?
- How does the app share state without NgRx?
- Where does the dependency direction break, and how would you enforce it?
- Why is there no dev proxy?
- How would you prepare the environment and SSR host settings for production?

---

## Q21. What lives in `core/` and why

### Short answer

`core/` contains the things that are genuinely **application-wide**:

- singleton state that multiple shells/features must share;
- global HTTP behavior;
- route-access rules;
- API/domain TypeScript contracts;
- browser-only integrations that are not owned by one page;
- small pure helpers used across features.

It is not a dumping ground for every reusable component. Reusable visual pieces belong in
`shared/ui/`. Page-level state and API calls belong in feature modules.

The practical test is:

- If the router, an interceptor, an app initializer, or several unrelated features need it, it belongs
  in `core/`.
- If it is only a visual building block, it belongs in `shared/ui/`.
- If it is only used by one business page or workflow, it belongs in that feature module.
- If it is a layout shell, it belongs in `layouts/`.

### Inventory

| Path              | What it contains                                                 | Main consumers                                                   |
| ----------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| `core/auth/`      | session state, login/register/refresh/logout, bearer interceptor | app initializer, guards, every layout, account/auth/seller pages |
| `core/guards/`    | `authGuard`, `guestGuard`, `roleGuard`                           | route definitions                                                |
| `core/http/`      | error interceptor that clears session on unrecoverable 401       | global HTTP pipeline                                             |
| `core/analytics/` | first-party page-view service                                    | app initializer only                                             |
| `core/payments/`  | Razorpay Checkout.js wrapper                                     | checkout and order detail                                        |
| `core/wishlist/`  | local-only saved-items signal and storage                        | storefront header, product card, account, wishlist page          |
| `core/models/`    | API envelope and all shared domain interfaces                    | nearly every feature service/page                                |
| `core/utils/`     | backend error-message extraction and price totals                | forms, cart, checkout, order views                               |

### Why auth lives here

Authentication is not a page. It is a process-wide concern:

- `AuthService` is created before routing by the app initializer.
- `authInterceptor` runs on every API request.
- `errorInterceptor` can clear the session.
- The storefront, seller, and admin layouts all read the current user.
- Guards read `isAuthenticated` and `user.role`.
- Auth pages and account pages call login, register, refresh, and profile methods.

If `AuthService` lived under `modules/auth/`, then guards, interceptors, and three different layouts
would import a lazy feature module. That would pull auth-page code into the initial graph and create a
feature-to-feature dependency for something that is fundamentally global. Keeping the session in
`core/auth/` makes the dependency direction explicit.

The auth **pages** still live in `modules/auth/`. Core owns the session and transport behavior; the
feature owns the login/register/reset screens.

### Why analytics lives here

Analytics is started once by an app initializer and listens to the router for the whole application
lifetime. It has no page component and no UI. It is browser infrastructure, so `core/analytics/` is a
better home than a feature module.

The service also needs to ignore admin/seller traffic and normalize dynamic paths. That is a
cross-cutting policy, not a page behavior.

### Why wishlist lives here

Wishlist is the most debatable resident of `core/`.

It is genuinely used across feature boundaries:

- the storefront header shows the saved count;
- `ProductCard` toggles saved products from home, catalog, and search;
- product detail has a save action;
- account shows saved items;
- the wishlist page renders them.

A service inside `modules/wishlist/` would be imported by the storefront layout, shared product card,
catalog page, product detail, and account page. That is a lot of feature-to-feature imports. Putting
the state in `core/` avoids that coupling and gives one singleton source of truth.

However, the wishlist is also a business feature with its own page, route, and local persistence. The
argument for `core/` is therefore about **shared state**, not about the absence of a feature. Q24
examines this tradeoff directly. The codebase already accepts shared-to-feature coupling elsewhere
(`ProductCard` imports `CartService`), so the boundary is pragmatic rather than pure.

### Why payments live here

`RazorpayCheckoutService` is a browser integration, not a page:

- checkout uses it to open Razorpay after creating an order;
- order detail uses it to retry payment for a pending order;
- both callers then verify the payment through their feature service.

Two features need the same script loader and modal wrapper. Putting it in `core/payments/` avoids
cart importing orders or orders importing cart for a provider-specific utility. The service contains
no pricing or order rules; it only wraps Checkout.js. That is the right split.

### Why guards and HTTP behavior live here

Guards are route-level cross-cutting rules. They are injected by the router, so they must be importable
from the root route configuration. They depend on `AuthService` and the router, not on a page.

The interceptors are global by definition. They attach the access token, retry a single 401 after
refresh, and clear invalid sessions. Keeping them beside auth and under `core/http/` makes the HTTP
pipeline visible in one place.

### Why models live here

The models are TypeScript contracts shared by more than one feature:

- `api.models.ts` is used by every service.
- `catalog.models.ts` is used by catalog, home, search, seller products, and admin products.
- `identity.models.ts` is used by auth, account, seller, and admin.
- `order.models.ts` is used by orders, seller orders, order status helpers, and admin dashboards.
- `review.models.ts`, `return.models.ts`, and `report.models.ts` are used by both customer and seller
  views.

If each feature defined its own copies, the same backend response would drift into incompatible local
shapes. Central models are the frontend equivalent of the backend presenter contract.

They are compile-time only. There is no runtime schema validation of API responses on the frontend.

### Why utilities live here

`core/utils/api-error.ts` extracts the backend error message from `HttpErrorResponse`. Dozens of
components use it for form and action errors. `core/utils/pricing.ts` mirrors the free-shipping
threshold and calculates a preview total for partial checkout. Both are small, framework-light, and
shared.

`PricePipe` is similar but visual, so it lives in `shared/ui/`, not `core/`.

### What should not be in core

Based on the observed responsibilities, these would be poor fits for `core/`:

- a product card or price pipe (reusable UI -> `shared/ui/`);
- a checkout page or product form (business page -> `modules/`);
- an admin-only dashboard type (feature-specific, even if currently declared in a service file);
- a feature service that only one route uses, unless it genuinely needs app-wide state;
- server-only code or Node APIs (this is a browser application).

### Evaluation

The current split is defensible for a small marketplace:

- core owns state and transport that must exist before/around routing;
- feature modules own pages and workflow-specific API clients;
- shared UI owns reusable visual pieces;
- layouts own persistent navigation.

The weak points are boundary discipline, not the broad idea. There is no automated check that core
stays independent, and some shared/layout code already imports feature services. A future cleanup
could split core into `core/state`, `core/infrastructure`, and `core/domain`, and enforce dependency
rules with lint boundaries.

### Likely interview questions for core

- What qualifies something for `core/` instead of `shared/` or `modules/`?
- Why is auth state separate from the auth page module?
- Why is Razorpay in core instead of checkout?
- Why is wishlist in core if it has its own route and page?
- Which core pieces are eager and which are only pulled in by lazy chunks?
- What are the risks of root-scoped singleton services?
- How would you enforce the intended dependency direction?

---

## Q23. Detailed core internals

This section goes file by file. Q29 covers the end-to-end auth journey through the pages; Q30 covers
the full checkout/Razorpay handoff. Here the focus is the reusable machinery.

### Dependency map

```mermaid
flowchart LR
    Auth[AuthService] --> Identity[identity.models]
    Auth --> Api[api.models]
    AuthInterceptor[auth.interceptor] --> Auth
    AuthInterceptor --> Env[environment]
    ErrorInterceptor[error.interceptor] --> Auth
    Guards[guards] --> Auth
    Analytics[AnalyticsService] --> Env
    Razorpay[RazorpayCheckoutService] --> Payment[payment.models]
    Wishlist[WishlistService] --> Catalog[catalog.models]
    ApiError[api-error] --> HttpError[HttpErrorResponse]
    Pricing[pricing] --> None[no Angular dependency]
```

`core/` depends on models, environment, and Angular/RxJS. It does not import a feature module. The
only cross-feature dependency in the app runs the other way, from shared UI and layouts into feature
services.

### Models: the API and domain contracts

`frontend/src/app/core/models/` contains interfaces and string-literal unions only. They are erased at
runtime. There are no classes, decorators, zod schemas, or validation functions.

#### `api.models.ts`

| Type             | Purpose                                                        |
| ---------------- | -------------------------------------------------------------- |
| `PaginationMeta` | page, limit, total, totalPages                                 |
| `ApiSuccess<T>`  | `{ success: true, data: T, meta?: PaginationMeta }`            |
| `ApiFailure`     | `{ success: false, error: { message, details?, requestId? } }` |
| `ApiResponse<T>` | union of success and failure                                   |

This mirrors the backend envelope. Services usually type only the success branch and unwrap
`response.data`; components do not see envelopes. `ApiFailure` and `ApiResponse` are exported but not
currently imported anywhere. Error handling casts `HttpErrorResponse.error` in `api-error.ts` instead.

The `meta` type is pagination-only. That is enough for current list endpoints. A future endpoint with
non-pagination metadata would need a generic meta parameter or a separate response type.

#### `catalog.models.ts`

Defines:

- `ProductSort`: featured, newest, price ascending/descending, name;
- `Category`;
- `ProductCategory`, `ProductAttribute`, `ProductImage`;
- `ProductSummary` and `ProductDetail`;
- `ProductListFilters`, `ProductListResult`, `ProductDetailResult`.

Important conventions:

- prices are integer **paise**, never rupees;
- `ProductSummary` already contains derived fields such as `discountPercent`, `inStock`,
  `primaryImageUrl`, `ratingAverage`, and `reviewCount`;
- `ProductDetail` extends the summary with description and the full image list;
- filters are camelCase in TypeScript but `CatalogService` maps them to backend query names such as
  `min_price` and `max_price` in rupees.

#### `homepage.models.ts`

This file models both admin configuration and public rendering:

- `HomeHeroConfig`, `HomeSectionConfig`, `HomepageConfig`, `AdminHomepage`;
- discriminated public section types: `HomeCategorySection`, `HomeFeaturedSection`,
  `HomePromoSection`, and the `HomeSection` union;
- `PublicHomeHero = Omit<HomeHeroConfig, 'imageKey'>`;
- `Homepage` for the public endpoint.

The discrimination is by `type`. The home page can therefore narrow a section to categories,
featured products, or promo content. `imageKey` is an admin/storage concept and is deliberately
omitted from the public hero type; the public API resolves `imageUrl`.

#### `identity.models.ts`

Covers all identity-adjacent contracts:

- roles and statuses: `UserRole`, `UserStatus`, `SellerStatus`;
- `SellerProfile`, including store settings and notification flags;
- `SellerMessage` and `SellerMessageRole`;
- `AuthUser` and `AuthSessionResponse`;
- login/register/reset request payloads;
- `EmailActionResponse`;
- profile and address payloads;
- seller application/update payloads and filters.

`AuthUser.sellerProfile` is nullable. That is how a customer and an approved/pending seller are
represented without a second endpoint. A user's role and seller profile status are related but not
identical: a user can hold the `seller` role only after approval, while a pending application can
exist before the role changes.

#### `order.models.ts`

Defines:

- `OrderStatus` and `PaymentStatus` unions;
- `OrderShippingAddress`;
- `OrderItem` with product snapshot fields and a live seller object;
- `OrderStatusEvent`;
- `OrderSummary` and `OrderDetail`;
- create/list payloads and results.

The key fact is that order items carry frozen display data (`title`, `brand`, `imageUrl`,
`unitPricePaise`, `quantity`, `lineTotalPaise`) but the seller is a nested live object. The frontend
therefore reflects the backend's snapshot/live split. A product title can stay frozen while seller
store metadata can change.

#### `payment.models.ts`

Defines:

- `PaymentSession`, the data the backend needs Checkout.js to open;
- `CreateOrderResult` and `PaymentSessionResult`;
- `VerifyPaymentPayload`;
- `RazorpaySuccess`, whose fields intentionally use Razorpay's snake_case names.

`PaymentSession.keyId` is nullable because the stub payment driver has no public key. `provider`,
`providerOrderId`, amount, currency, name, description, prefill, and notes are all server-provided.

#### `review.models.ts`

Defines rating summary, public review items, viewer capabilities, vote results, seller review stats,
seller review product summaries, and list filters/results.

The public `viewer` object is important: `canReview`, `hasPurchased`, `hasReviewed`, and `reviewId`
let the UI decide whether to show the review form or the existing review. The frontend does not
recompute purchase eligibility.

#### `return.models.ts`

Defines return statuses and the full return row: order/order-item identity, product snapshot, ordered
quantity, unit price, refund amount, reason/comment, the current seller store name, timestamps, and
the optional refund id. The backend snapshots `seller_id` on the return request but the presenter
joins the seller profile for the displayed store name. It also defines create/update payloads and
list filters.

#### `report.models.ts`

Defines product-report statuses and reasons, the report row, and list filters/results. The report row
includes current product status and the reporter/seller summaries returned by the API.

#### `seller-product.models.ts`

Defines seller product summaries/details, image payloads, product create/update payloads, list filters,
stats, and presigned upload request/response shapes.

The seller product model distinguishes the seller's view (`status`, `stockQuantity`, attributes as a
record) from the public catalog view. It also includes storage `storageKey` in seller images because
the seller may need to know what was uploaded.

#### `seller-order.models.ts`

Defines seller order summaries/details, seller order stats, payment attempts, refunds, filters, and
list results. Seller summary totals are seller-scoped (`sellerSubtotalPaise`, `sellerItemCount`,
`sellerLineCount`) while also exposing the full order totals and `isFullyOwned`.

#### What the models do not do

- They do not validate responses at runtime.
- They do not generate HTTP clients or URLs.
- They do not encode backend business rules beyond union types.
- They do not share code with the backend; the API contract is duplicated by design.
- Some feature-specific interfaces are declared outside core (`AdminDashboard` and admin category/
  product types in `admin.service.ts`).

That is normal for a hand-written Angular client, but it means a backend field rename becomes a
runtime surprise rather than a compile error unless tests cover the response shape.

### AuthService: session state and refresh behavior

`frontend/src/app/core/auth/auth.service.ts:49` is a root-scoped service built from signals and RxJS.

#### State

- `userState`: `signal<AuthUser | null>`, exposed as readonly `user`.
- `tokenState`: `signal<string | null>`, exposed as readonly `accessToken`.
- `refreshInFlight`: the current refresh observable, or null.

Derived values:

- `isAuthenticated` is `user !== null`.
- `isAdmin` and `isSeller` read `user.role`.
- `homeRoute` routes admin to `/admin`, seller to `/seller`, and everyone else to `/account` through
  `homeRouteForRole()` at line 38.

The access token lives **only in memory**. It is not written to local storage or session storage.
The refresh token is an httpOnly cookie owned by the backend, so JavaScript never sees it.

#### Session hint

`shophub_has_session` is a localStorage marker set to `1` when a session is established and removed
when it is cleared. It is not proof of authentication. It is only an optimization:

- on first load, if the hint is absent, `restoreSession()` returns `false` immediately and does not
  call `/auth/refresh`;
- if the hint is present, it attempts a refresh; a failed refresh clears the session.

The hint can be stale, for example when a cookie expires or is cleared independently. That produces
one failed refresh and a clean logged-out state, which is acceptable.

The read/write helpers catch storage exceptions so private browsing or blocked storage does not break
the app. The refresh cookie remains the real source of truth.

#### Login, register, and profile updates

- `login()` posts credentials with `withCredentials: true`, unwraps `data`, stores the session.
- `register()` does the same. The backend issues a session on registration; the UI then shows a
  verification/hello state rather than assuming automatic navigation.
- `forgotPassword()`, `resetPassword()`, `verifyEmail()`, and `resendVerification()` return
  `EmailActionResponse` and do not create a session.
- `setUser()` updates only the user signal. It is used after profile edits. The access token is not
  reissued, which is fine because authorization is role-based and the profile edit does not change
  role.
- `setSession()` sets both user and token and writes the hint.
- `clearSession()` sets both to null and removes the hint.

`logout()` posts to `/auth/logout` with credentials, ignores request errors (mapping them to
`undefined`), and clears local state in `finalize()`. The local UI therefore logs out even if the
network call fails. The backend cookie can remain valid until it expires or is overwritten; only a
successful logout response clears it server-side. This is a small operational gap worth knowing.

#### Refresh single-flight

`refreshSession()` is the most important method:

```text
if refreshInFlight exists:
  return it
else:
  POST /auth/refresh with credentials
  map data
  setSession
  on error: clearSession and rethrow
  finalize: refreshInFlight = null
  shareReplay({ bufferSize: 1, refCount: true })
```

This ensures that several simultaneous 401 responses produce one refresh request, not one per
request. The test `auth.service.spec.ts` verifies that two callers share one HTTP request and that a
failed refresh clears the session.

`restoreSession()` first checks the localStorage hint, then maps a successful refresh to `true` and a
failure to `false`. It is used by the browser-only app initializer, so protected routes do not begin
with a false negative after a page reload.

The implementation does not proactively refresh before token expiry. It waits for a 401 and retries.
That is simpler, but it means every token expiry costs one failed request and a short refresh round
trip.

#### Role-based landing

`homeRouteForRole()` is a pure helper:

- admin -> `/admin`;
- seller -> `/seller`;
- customer, null, or unknown -> `/account`.

The login page also uses it after a successful login when no safe `returnUrl` is present. The guest
guard uses `auth.homeRoute()` to redirect already-authenticated users.

### The auth interceptor

`frontend/src/app/core/auth/auth.interceptor.ts:18` is a functional `HttpInterceptorFn`.

Its request phase:

1. Reads the current access token from the signal.
2. Computes `shouldSkipRefresh` by substring-matching the URL against the auth endpoints.
3. Computes `isApiRequest` with `req.url.startsWith(environment.apiUrl)`.
4. Clones the request with `Authorization: Bearer <token>` **only** when both the token exists and the
   URL is an API URL.
5. Calls `next(request)`.

The API-only check is essential. Presigned MinIO PUT/GET URLs are external and must remain unsigned.
Attaching the ShopHub bearer token to them would break the signature flow and could leak the token to
another origin.

The response phase:

- if the error is not an `HttpErrorResponse`, or the status is not 401, or the URL is in the skip list,
  rethrow;
- otherwise call `auth.refreshSession()`, then retry the original request once with the new access
  token;
- if refresh or the retry fails, rethrow the refresh/retry error.

The skip list includes login, register, refresh, logout, forgot password, reset password, verify
email, and resend verification. Those requests should not recursively trigger a refresh.

```mermaid
sequenceDiagram
    participant C as Component
    participant AI as authInterceptor
    participant API as Backend
    participant AS as AuthService
    C->>AI: API request
    AI->>API: request + bearer token
    API-->>AI: 401
    AI->>AS: refreshSession()
    AS->>API: POST /auth/refresh (cookie)
    API-->>AS: new user + access token
    AS-->>AI: session
    AI->>API: retry original request + new token
    API-->>C: response
```

Two limitations are worth flagging:

- The retry clones **any** non-skipped request with an authorization header, even if the original URL
  was not an API URL. A non-API 401 would therefore receive the ShopHub token on retry. Presigned
  storage failures normally return 403, so this is latent rather than an observed failure, but the
  retry should ideally repeat the same API-only check.
- The skip check uses `req.url.includes(...)`, not exact path matching. A URL whose path or query
  contains an auth-looking substring could be skipped accidentally. Current API URLs are controlled by
  the app, so this is low risk.

### The error interceptor

`frontend/src/app/core/http/error.interceptor.ts:15` is a second functional interceptor.

Its behavior is simple:

- if a request fails with 401 and the URL is not one of the credential endpoints, call
  `auth.clearSession()`;
- always rethrow the error.

The credential list covers login, register, forgot password, reset password, verify email, and resend
verification. It does **not** include refresh; a failed refresh clears the session in `AuthService`
anyway.

There is an ordering subtlety. `app.config.ts` registers interceptors as
`[authInterceptor, errorInterceptor]`. Request flow is auth -> error -> backend. Error flow is
backend -> error -> auth. The error interceptor therefore sees a 401 before the auth interceptor does.
It clears the session, then the auth interceptor attempts a refresh. If refresh succeeds, the session
is restored; if it fails, the user stays logged out.

The result is usually correct but can cause a brief deauthenticated window during a normal token
refresh. A cleaner design would let the auth interceptor own the 401 decision and clear the session
only after refresh fails, or combine both concerns in one interceptor.

### Guards

The guards are functional `CanActivateFn`s and rely on the app initializer having restored the
session before the first guarded navigation.

#### `auth.guard.ts`

- If `auth.isAuthenticated()`, allow.
- Otherwise redirect to `/login` with `queryParams: { returnUrl: state.url }`.

The login page accepts only a `returnUrl` that starts with `/` and not `//`, which prevents an open
redirect to another origin.

This guard is used for `/checkout`, the account/orders children, `/seller/apply`, and the top-level
seller/admin shells.

#### `guest.guard.ts`

- If not authenticated, allow.
- If authenticated, redirect to `auth.homeRoute()`.

It is used only for `/login` and `/register`, so a logged-in user does not see the sign-in form.

#### `role.guard.ts`

`roleGuard(...roles)` returns a guard function:

- no user -> redirect to login with `returnUrl`;
- role in the allowed list -> allow;
- otherwise -> redirect to the user's role home.

The top-level seller and admin routes use `authGuard` plus `roleGuard('seller')` or
`roleGuard('admin')`. The auth guard handles the unauthenticated case; the role guard handles the
wrong-role case. There is a small duplication: role guard also has a null check, which is harmless but
redundant in these routes.

The chemistry between guards and the app initializer matters. If the session were restored lazily
inside a guard, the guard would need to be async and every protected route would pay the refresh cost.
The initializer restores once, then the guards are synchronous signal reads.

### AnalyticsService

`frontend/src/app/core/analytics/analytics.service.ts:46` implements first-party page-view tracking.

#### Lifecycle

- `start()` is called by a browser-only app initializer.
- It checks `isPlatformBrowser` and a `started` flag.
- It subscribes to router `NavigationEnd` events until the root service is destroyed.
- On each navigation, `track(event.urlAfterRedirects)` runs.

#### Path normalization

`normalizeAnalyticsPath()` at line 18:

1. Strips the query string and hash.
2. Returns `null` for `/admin` and `/seller` paths.
3. Collapses `/product/:slug`, `/orders/:id`, and `/store/:slug`.
4. Returns the remaining path unchanged.

Examples from the test:

- `/shop?category=lighting#top` -> `/shop`
- `/product/stoneware-cup` -> `/product/:slug`
- `/orders/<uuid>` -> `/orders/:id`
- `/store/mitti-and-loomee` -> `/store/:slug`
- `/admin` and `/seller/orders` -> `null`

#### Event construction

For a tracked path:

- visitor id comes from localStorage key `shophub_analytics_visitor`;
- session id comes from sessionStorage key `shophub_analytics_session`;
- a session is stored as `{ id, expiresAt }` and refreshed with a 30-minute sliding TTL on each event;
- referrer is reduced to an external hostname and truncated to 300 characters; same-host referrers
  are omitted;
- one `page_view` event is sent.

IDs use `crypto.randomUUID()` when available, otherwise a fallback UUID-like generator.

The POST uses raw `fetch`, not `HttpClient`:

- URL: `${environment.apiUrl}/analytics/events`;
- method: POST;
- content type: JSON;
- body: `{ events: [event] }`;
- `keepalive: true`;
- errors are swallowed.

Using `fetch` keeps analytics outside the auth/error interceptor pipeline and avoids attaching a
bearer token to a public endpoint. `keepalive` gives the request a better chance to finish during a
navigation or page unload.

#### Important behavior and gaps

- **`MAX_BATCH = 20` is currently dead.** The body is built from a one-element array sliced to 20, so
  there is no batching or queueing. One event per navigation is sent.
- **Consecutive normalized paths are deduplicated.** `lastPath` prevents duplicate views of the same
  path. Because normalization happens before the check, navigating from product A to product B
  produces `/product/:slug` twice and the second view is dropped. The same applies to two different
  order detail pages. That undercounts dynamic detail views.
- **No user ID is attached.** The backend records login/register events server-side. Page views are
  visitor/session based, not linked to `AuthService.user`.
- **No consent, Do Not Track, or opt-out logic.** The service tracks public storefront paths
  automatically.
- **No retry or offline queue.** A failed analytics POST is lost.
- **No timing/performance metrics.** It tracks navigation paths, not page performance.
- **SSR is excluded.** The initializer checks the platform, and the service also exits if not browser.
- **Session storage is per tab.** A new tab gets a new session id but reuses the visitor id. Closing
  the tab ends the session.

### RazorpayCheckoutService

`frontend/src/app/core/payments/razorpay-checkout.service.ts:52` is a thin browser wrapper around
Razorpay Standard Checkout.

#### Script loading

`loadScript()` at line 107:

- rejects in a non-browser environment;
- resolves immediately if `window.Razorpay` already exists;
- otherwise creates a script tag for `https://checkout.razorpay.com/v1/checkout.js`;
- caches the load promise in `scriptPromise`;
- on load error, clears the cached promise so a later attempt can retry.

This means the Checkout.js script is loaded at most once per page session under normal conditions.
There is no SRI integrity hash, no CSP nonce, and no timeout. If the CDN request hangs indefinitely,
the promise never settles.

#### Opening a payment

`open(session)`:

1. Rejects if `session.keyId` is missing (stub payments are not opened in the browser).
2. Loads the script.
3. Verifies `window.Razorpay` exists.
4. Returns a Promise that constructs a Razorpay instance with:
   - public key id;
   - amount in paise;
   - currency;
   - brand name and description;
   - backend provider order id;
   - prefill name/email/contact;
   - notes;
   - hardcoded theme color `#173f35`.
5. Wires `handler` to resolve with `RazorpaySuccess`.
6. Wires `modal.ondismiss` to reject with `RazorpayCheckoutDismissed`.
7. Wires `payment.failed` to reject with `RazorpayCheckoutFailed` and the provider description.
8. Calls `checkout.open()`.

A `settled` boolean ensures the Promise resolves or rejects only once even if Razorpay fires more than
one callback.

The service does not verify signatures and does not move money. It only returns the three Razorpay
identifiers to the caller. The caller then calls the backend `/payments/verify` endpoint, which
verifies the HMAC signature and captures/records the payment.

#### Who uses it

- `modules/cart/checkout/checkout.ts`: after creating an order, if the response contains a payment
  session, open Razorpay, verify, then navigate to the order.
- `modules/orders/order-detail.ts`: "Pay now" for a pending-payment order; create a new payment
  session, open, verify, reload.

The error classes let callers distinguish a user dismissal (return to the order with a pending state)
from a genuine payment failure (show the provider message).

#### Limitations

- No test file exists for this service.
- The global script has no integrity hash or CSP integration.
- No timeout for script loading or modal interaction.
- No programmatic close/cancel method; the user closes the modal.
- The theme color is hardcoded here rather than coming from design tokens.
- The service depends on Razorpay's global API shape; the local interfaces are hand-written and not
  generated from provider types.

### WishlistService

`frontend/src/app/core/wishlist/wishlist.service.ts:9` stores saved products locally.

#### State

- `itemsState`: signal of `ProductSummary[]`, initialized from localStorage on construction.
- `items`: readonly signal.
- `count`: computed length.

#### Methods

- `has(productId)` scans the current array.
- `toggle(product)`:
  - removes the item if present;
  - otherwise prepends `{ ...product }` and caps the array at `MAX_ITEMS = 100`;
  - persists and returns whether the item was added.
- `remove(productId)` filters it out and persists.

#### Storage behavior

`readStoredItems()`:

- returns `[]` during SSR;
- reads `shophub_wishlist`;
- requires the parsed JSON to be an array;
- casts it to `ProductSummary[]` and slices to 100;
- returns `[]` on any parse/storage error.

`persist()`:

- skips during SSR;
- writes the current signal value;
- swallows storage errors.

There is no runtime validation of each stored object. A corrupted or old-shape object can survive the
parse and break a template later.

#### What the wishlist is and is not

- It is local-only. There is no backend wishlist table or API.
- It stores a full product snapshot, not just an id. This makes the page renderable without a lookup,
  but saved prices and stock can become stale.
- It does not sync across tabs or devices.
- It does not clear when a user logs out or switches accounts. It is a browser-level list, not a
  user-level list.
- `has()` is O(n), which is fine at 100 items but not designed as a large set.
- It is exposed through `core/` so the header, product cards, and account/wishlist pages share one
  instance.

This is a deliberate lightweight feature, not a marketplace persistence model. Q24 discusses whether
its placement should change.

### Utilities

#### `api-error.ts`

`apiErrorMessage(error, fallback)`:

- if the error is an `HttpErrorResponse`, casts `error.error` to `{ error?: { message?: string } }`;
- returns the nested backend message or the fallback;
- otherwise returns the fallback.

It does not extract `details` or field-level validation messages. Components show one message at a
time. It also does not import `ApiFailure`, so the shape is duplicated as a structural cast.

#### `pricing.ts`

Exports:

- `FREE_SHIPPING_THRESHOLD_PAISE = 200000`;
- `STANDARD_SHIPPING_PAISE = 9900`;
- `OrderTotals`;
- `calculateTotals(subtotalPaise)`.

`calculateTotals`:

- rounds and clamps subtotal to zero;
- charges standard shipping below the threshold;
- waives shipping at or above the threshold and for an empty subtotal;
- returns subtotal, shipping, and total.

These constants duplicate the backend's `Backend/src/utils/pricing.js`. The frontend uses this for
preview math, especially partial checkout where the selected lines may be a subset of the cart. The
backend remains authoritative when the order is created. The duplication can drift if one side
changes without the other; there is no shared package or generated config.

### Cross-core behavior: who is eager

The `core/` folder does not automatically mean "all code in the initial bundle." Bundling follows
imports:

- `AuthService`, both interceptors, and `AnalyticsService` are imported by `app.config.ts`, so they
  are part of the initial application graph.
- Guards are imported by `app.routes.ts`, so they are also initial.
- Models are types and disappear at runtime.
- `RazorpayCheckoutService` is imported only by checkout and order detail, so its runtime code is
  pulled into those lazy chunks unless another eager file imports it.
- `WishlistService` is imported by the storefront layout, so it is effectively eager.
- `pricing` and `api-error` are pulled wherever they are used.

This is why the physical folder alone does not explain bundle behavior. Import edges do.

### Core strengths

- Session state has one owner and is observable through signals.
- Access tokens stay out of web storage.
- Refresh is single-flight and 401-driven, which avoids a refresh storm.
- API-only token attachment protects presigned storage URLs.
- Guards are small and role-aware.
- Models centralize API contracts and keep money/status unions consistent.
- Analytics is first-party, browser-only, token-free, and query-normalized.
- Razorpay is isolated behind a typed wrapper rather than spread through components.
- Wishlist is a simple, dependency-free local state service.
- Utilities are small and testable.

### Core weaknesses

- The error interceptor clears the session before the auth interceptor can refresh, causing a brief
  deauthenticated state during ordinary token renewal.
- The auth interceptor's retry does not repeat the API-only check before attaching a token.
- There is no proactive token refresh, no cross-tab auth sync, and no refresh-token cleanup if logout
  fails at the network level.
- Registration establishes a client session before email verification; verification policy is
  enforced by login/backend rules, not by the frontend session shape.
- Analytics deduplicates after path normalization, so consecutive product/order detail views are
  undercounted. `MAX_BATCH` is unused.
- Wishlist data is unvalidated, user-agnostic, and stale by design.
- Pricing constants are duplicated from the backend with no shared contract.
- `api.models.ts` exposes failure/union types that are not actually used.
- There is no runtime validation of any API response.

### Likely interview questions for core internals

- Where is the access token stored, and why not localStorage?
- How does the app avoid a refresh request on a first visit with no session?
- How does single-flight refresh work?
- What happens if two API calls receive 401 at the same time?
- Why does the auth interceptor check `startsWith(environment.apiUrl)`?
- What is wrong with the interceptor ordering for 401 handling?
- Why is the refresh cookie httpOnly, and what does the frontend still need to store?
- How does the app decide where to send each role after login?
- Why is there no runtime API validation?
- How does analytics identify a visitor and a session?
- Why does the analytics dedupe logic undercount product detail views?
- Why does Razorpay not verify the payment in the browser?
- What happens when the user dismisses the Razorpay modal?
- Why is wishlist local-only, and what are the consequences?
- Which core code is in the initial bundle, and which is lazy?

---

## Q24. Why wishlist state lives in `core/`

### Short answer

The wishlist is not a page-local feature. It is **browser-level, cross-feature state** consumed by the
storefront header, product cards, product detail, the account overview, and the wishlist page itself.
Putting the state service in `core/` gives one root-scoped signal store to every consumer and keeps
the route-level page in `modules/wishlist/` as a view over that state.

The important phrase is **cross-feature state**. The folder is not chosen because wishlist is
"important"; it is chosen because the state must exist outside any one route and is read from places
that must not depend on the wishlist page.

### Who consumes it

`WishlistService` is injected in five runtime places, and its persistence behavior has a direct
unit test:

| Consumer                                         | Why it needs the service                             |
| ------------------------------------------------ | ---------------------------------------------------- |
| `layouts/storefront-layout/storefront-layout.ts` | header saved-items badge and active navigation state |
| `shared/ui/product-card/product-card.ts`         | heart button on every product grid                   |
| `modules/catalog/product-detail.ts`              | save/remove action on the product page               |
| `modules/account/account.ts`                     | saved-piece count on the account overview            |
| `modules/wishlist/wishlist.ts`                   | the saved-items page itself                          |
| `core/wishlist/wishlist.service.spec.ts`         | persistence and restore behavior                     |

The service is also the only wishlist implementation: there is no wishlist HTTP client, backend
table, or module-level wishlist state. The page is deliberately thin.

### Why not put it in `modules/wishlist/`

A service in `modules/wishlist/wishlist.service.ts` could still be `providedIn: 'root'`; Angular does
not require services to live beside their consumers to make them singletons. So the placement is not
required by Angular mechanics. The placement is a dependency-direction decision.

If the service lived in the wishlist feature:

- `StorefrontLayout` would import from `modules/wishlist/`, making the application shell depend on a
  feature route.
- `ProductCard` in `shared/ui/` would import a feature service. Shared UI would then have two
  feature dependencies: wishlist and the existing cart dependency.
- The wishlist route would look like the owner of state that actually exists on every storefront
  page.
- The service's runtime chunk would be pulled into the initial graph by the storefront header, even
  though the wishlist page is lazy. Moving files would not make the feature lazy.

The current structure instead says: the wishlist is app-wide customer state; the route is one view of
it. That is the same reason `CartService` exists outside the cart page, even though the current
implementation of `CartService` happens to live in `modules/cart/`.

### Why a root-scoped singleton is appropriate

The wishlist needs one consistent answer across the app:

- the header badge and product-card heart must agree immediately;
- toggling from a product card must update the account overview count;
- opening the wishlist route must show the same array without another network request;
- persistence is local storage, so there is no server state to reconcile.

A root-scoped service with a signal is the smallest mechanism that satisfies those requirements.
There is no need for NgRx or a normalized entity store. The state is a small list of
`ProductSummary` objects with a 100-item cap.

### What kind of state this is

It is useful to distinguish it from the other state categories in the app:

- **server state** (catalog, orders, reviews) is fetched through feature services and may be stale
  between requests;
- **route state** (filters, order id) belongs in URL/query parameters or component inputs;
- **wishlist state** is a local user preference stored in the browser, independent of routing and
  authentication.

Because it is local and user-agnostic, it is closer to a browser preference than to an order. That
makes `core/` a reasonable home, though the current implementation is intentionally limited.

### Bundle consequence

`core/` does not mean "initial bundle" by itself. Bundling follows imports. In this app,
`StorefrontLayout` injects `WishlistService`, and the storefront layout is statically imported by
`app.routes.ts`. The wishlist service is therefore effectively eager on the storefront shell even
though the wishlist page is lazy.

That is a consequence of the header badge, not of the folder name. If the badge were removed, the
service could remain in `core/` and still be pulled in lazily by product-card/detail chunks. Folder
placement and bundling are related but not identical.

### Tradeoffs and weaknesses

The current design is simple, but it has known limits:

- **Not account-scoped.** The key is `shophub_wishlist`, not a user id. Logging out or switching
  accounts does not clear saved items. This is a deliberate browser-list behavior, but it is
  surprising for a marketplace.
- **Snapshots go stale.** The service stores full `ProductSummary` objects, so saved prices, stock,
  images, and ratings reflect the moment the item was saved. Rendering without a lookup is fast, but
  a saved item can be discontinued or repriced.
- **No validation.** Parsed local storage is cast to `ProductSummary[]`. A corrupted or old-shape
  entry can survive and break a template.
- **No cross-tab synchronization.** Two tabs can diverge until one is reloaded.
- **No server sync.** There is no "saved for later" account feature, no merge on login, and no
  recovery on another device.
- **Linear membership check.** `has()` scans the array. That is fine at 100 items, but it is not a
  set-backed design.
- **Storage failures are swallowed.** The in-memory list still works, but the user gets no signal
  that persistence failed.

A future account-level wishlist would likely keep shared state in `core/` (or a dedicated
`core/state/` folder) while adding a feature API client for synchronization and a merge policy at
login. It should still avoid putting the header's state dependency inside the wishlist page.

### Evaluation

For a lightweight, local-only marketplace wishlist, `core/` is the better placement. The state is
consumed by the shell and shared UI, it is not route-owned, and it needs one root instance. The
weakness is not the folder; it is that the feature is intentionally browser-local and not tied to an
account.

The only defensible refactor today would be a more explicit `core/state/wishlist.service.ts` or
`core/customer/wishlist.service.ts` to distinguish state from infrastructure. That would improve
naming, not behavior.

### Likely interview questions

- Why is wishlist state in `core/` rather than `modules/wishlist/`?
- Would moving the file change whether it is a singleton? Why or why not?
- Which parts of the app would break if the service were route-scoped?
- Why is the wishlist effectively eager, and what causes that?
- What are the consequences of storing full product snapshots instead of product ids?
- How would you make the wishlist account-scoped and cross-device?
- What would you change if saved items had to reflect live prices and stock?

---

## Q25. Why layouts are separate folders

### Short answer

`layouts/` contains **route shell components**. A shell is the persistent chrome around a family of
pages: header/footer, sidebar, mobile drawer, account section nav, badges, and shell-level
subscriptions. It is separate from `modules/` because a layout is not a business feature page and
because several feature modules share the same shell.

The folder boundary also expresses lifecycle: the shell stays mounted while its child routes change.
Navigating from `/shop` to `/product/:slug` should update the content area, not recreate the
storefront header and its cart/wishlist state. Navigating from `/seller/orders` to
`/seller/orders/:id` should not reset the seller sidebar or reload its notification counts.

### Layouts versus feature modules

| Concern               | `layouts/`                                    | `modules/`                                             |
| --------------------- | --------------------------------------------- | ------------------------------------------------------ |
| Primary role          | persistent chrome and shell behavior          | page workflows and feature APIs                        |
| Route position        | parent route component                        | child routes / lazy page components                    |
| Lifetime              | survives child navigation                     | mounted for the current page                           |
| Typical data          | auth, nav counts, drawer state, active routes | catalog, orders, cart, reviews, seller/admin resources |
| Shared by             | several feature modules                       | usually one feature area                               |
| Visual responsibility | header, footer, sidebar, section navigation   | page content                                           |

A layout can read data, but it should not become the owner of a page's business workflow. The current
layouts mostly respect that line, with a few pragmatic exceptions noted below.

### The four shells

#### `StorefrontLayout`

`frontend/src/app/layouts/storefront-layout/storefront-layout.ts` wraps the entire public storefront
and the account area. It owns:

- the desktop header, primary navigation, search form, account avatar, wishlist badge, and cart
  badge;
- the mobile bottom navigation;
- the footer;
- the hydration gate that hides auth/cart/wishlist counts until the browser has rendered;
- an effect that refreshes the cart when the authenticated user changes;
- active-section computation from the current URL and query string.

This shell is statically imported by `app.routes.ts`, so its code and the cart/wishlist services it
uses are part of the initial storefront graph.

The hydration gate is important. The server-rendered header cannot know the browser's localStorage
or the in-memory access token, so it initially renders neutral values. `afterNextRender` enables the
authenticated state and calls `cart.ensureLoaded()` once. The effect then compares user ids and
refreshes the cart on login/logout. Putting that logic in each page would duplicate it and create
inconsistent header counts.

#### `AccountLayout`

`frontend/src/app/layouts/account-layout/account-layout.ts` is a nested storefront shell for the
customer account area. It adds a compact section navigation around `/account`, `/orders`, and
`/wishlist` and computes the active section from the URL and fragment. It is lazy-loaded because only
the account area needs it.

Unlike the storefront shell, it does not load cart data or own any page API. It reads
`AuthService.user` to decide whether to render the section nav. That is why a guest can use
`/wishlist` without seeing account navigation.

#### `SellerLayout`

`frontend/src/app/layouts/seller-layout/seller-layout.ts` wraps all `/seller` routes. It owns:

- the persistent desktop sidebar and mobile drawer;
- grouped nav items for store, catalogue, operations, management, and account links;
- the add-product call to action;
- notification badges for new orders, unanswered reviews, and pending returns;
- the behavior that marks a notification category seen when the matching route is entered;
- seller identity/logout in the sidebar and header.

The notification logic is shell-level because the badges must be visible across seller pages. If it
lived only in the seller dashboard page, navigating to products would lose the badge refresh and
route-entry behavior. The layout subscribes to `NavigationEnd`, closes the mobile drawer, and asks
`SellerNotificationsService` for counts or marks the current category seen.

#### `AdminLayout`

`frontend/src/app/layouts/admin-layout/admin-layout.ts` mirrors the seller console shell but is
deliberately smaller: grouped admin navigation, desktop sidebar, mobile drawer, and sign-out. It does
not include links to the public shop, the seller console, or the customer account, and it has no
notification counts. Its nav groups are:

- Overview: dashboard;
- Storefront: homepage, categories, featured products;
- Marketplace: sellers, product reports.

The visual similarity with the seller shell is intentional, but the two are separate components so
their navigation, permissions, and future behavior can diverge without a mode flag.

### Why not put the chrome in `App`

`App` at `frontend/src/app/app.ts` is only a router outlet plus the global confirm dialog. If all
chrome lived there, every route would need conditionals for storefront versus seller versus admin,
and switching roles would require the root component to reconfigure itself. Route-level layouts let
the router select the correct shell by URL:

```text
''       -> StorefrontLayout -> storefront pages
'seller' -> SellerLayout     -> seller pages
'admin'  -> AdminLayout      -> admin pages
```

This is the Angular equivalent of nested layouts in a server-rendered framework. It keeps `App`
stable and puts navigation concerns next to the routes that need them.

### Why not put a layout inside each feature module

The storefront shell is shared by home, catalog, auth, cart, account, orders, wishlist, and seller
application pages. If `StorefrontLayout` lived under `modules/home/` or `modules/catalog/`, every
other feature would import another feature's shell. The same problem applies to seller and admin:
many subfeatures rent one console shell.

The account case is even clearer. `AccountLayout` wraps three branches that come from three different
feature modules:

- `/account` from `modules/account/`;
- `/orders` from `modules/orders/`;
- `/wishlist` from `modules/wishlist/`.

Putting the account shell inside `modules/account/` would make orders and wishlist depend on the
account feature. Keeping it in `layouts/` makes the grouping structural rather than ownership-based.

### Why not duplicate the chrome in every page

Duplication would cause visible and behavioral problems:

- the header and footer would be destroyed/recreated on every navigation, resetting local state;
- the cart/wishlist hydration effect would run per page;
- seller notification subscriptions would restart per page;
- active navigation logic would be copied into every page template;
- mobile drawer behavior would be inconsistent.

Angular's router reuses the parent component while child routes change, so the shell is the correct
place for persistent UI and subscriptions.

### Routing and lifecycle details

The shell hierarchy is:

```mermaid
flowchart TD
    App[App] --> Storefront[StorefrontLayout]
    App --> Seller[SellerLayout]
    App --> Admin[AdminLayout]
    Storefront --> Home[Home]
    Storefront --> Catalog[Catalog / product]
    Storefront --> Cart[Cart / checkout]
    Storefront --> AccountShell[AccountLayout]
    AccountShell --> Account[Account]
    AccountShell --> Orders[Orders]
    AccountShell --> Wishlist[Wishlist]
    Seller --> SellerPages[Seller feature routes]
    Admin --> AdminPages[Admin feature routes]
```

Two lifecycle consequences:

- Moving from `/account` to `/orders` keeps both `StorefrontLayout` and `AccountLayout` mounted.
  Only the outlet content changes.
- Moving from `/seller` to `/shop` destroys `SellerLayout` and its notification subscription, then
  mounts `StorefrontLayout`. That is why shell-level `DestroyRef` cleanup matters.

The storefront, seller, and admin shells are statically imported in `app.routes.ts`. `AccountLayout`
is lazy-loaded with `loadComponent`. Static import is a deliberate simplicity choice for the primary
shells: the router needs the component type at configuration time, and the customer shell is needed
for the initial route in most sessions. It is not a requirement; `loadComponent` could lazy-load
them too, at the cost of an extra async boundary before the shell appears.

### What layouts should and should not own

Good layout responsibilities:

- persistent navigation and shell layout;
- current-route active states;
- opening/closing drawers;
- shell-level badges that must appear across child pages;
- authentication identity in the chrome;
- once-per-shell initialization such as the storefront cart load.

Poor layout responsibilities:

- page business rules (checkout, stock, refunds);
- page data that only one child needs;
- feature-specific form state;
- authorization decisions that guards should own;
- large data transformations that belong in services.

The current seller layout comes closest to crossing the line: it owns notification mark-seen
behavior rather than delegating that orchestration to a seller service. That is still defensible
because the behavior is tied to route entry and shell visibility, but it is an area to watch as the
seller console grows.

### Current weaknesses

- `StorefrontLayout` imports `CartService` from `modules/cart`, and `SellerLayout` imports
  `SellerNotificationsService` from `modules/seller`. Layouts therefore depend on feature modules,
  inverting the intended direction. This is pragmatic because the state is shell-level, but it is
  not enforced by lint boundaries.
- `AccountLayout` has account-specific semantics (fragments such as `#profile` and `#addresses`), so
  the layout and account page are coupled by URL convention rather than by a typed contract.
- Seller and admin shells duplicate similar sidebar/drawer markup. This is acceptable now; if their
  structures converge further, a shared console-shell component could reduce duplication.
- The shell files contain more behavior than pure presentation: hydration gating, cart refresh,
  notification polling, and active-section parsing. That is normal for application shells, but it
  means they need tests they currently do not have.
- Most layout CSS files are nearly empty because Tailwind utilities carry the design. The separate
  folders are still justified by TypeScript/HTML behavior, not by CSS volume.

### Evaluation

Separate `layouts/` folders are the right structure for this app:

- they match Angular's route-component lifecycle;
- they keep persistent chrome out of lazy feature pages;
- they let one shell serve many modules;
- they make the storefront, seller, and admin experiences independently evolvable.

The main improvement would be to formalize the dependency rule. Either move shell-consumed state
(cart, seller notifications) into `core/`, or explicitly document that layouts may depend on feature
services for shell chrome. Today the architecture works but relies on convention.

### Likely interview questions

- What is the difference between a layout and a feature module here?
- Why does navigating within the storefront not recreate the header?
- Why is `AccountLayout` lazy while the storefront shell is static?
- Why is `/seller/apply` outside the seller shell?
- What state belongs in a layout, and what belongs in a page?
- How does the seller layout know when to clear a notification badge?
- Why do layouts importing feature services weaken the architecture?
- How would you reduce the duplication between the seller and admin shells?
- What happens to shell subscriptions when the user switches top-level shells?

---

## Q26. Account layout vs account feature module

### Short answer

The account area uses two different things with similar names:

- `layouts/account-layout/` is the **shared visual shell** for `/account`, `/orders`, and
  `/wishlist`;
- `modules/account/` is the **account overview feature** at `/account`, with the profile, address,
  verification, and account-summary UI plus `AccountService`.

The layout owns the section navigation and active state. The feature module owns the page content and
its API calls. Orders and wishlist are sibling features that borrow the same shell without depending
on the account page.

### Responsibility split

| Piece                            | Location                             | Responsibility                                                                 |
| -------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------ |
| `AccountLayout`                  | `layouts/account-layout/`            | account-section frame, nav, active section, role console links, guest handling |
| `AccountPage`                    | `modules/account/account.ts`         | overview, profile edit, verification banner, address CRUD, sign out            |
| `AccountService`                 | `modules/account/account.service.ts` | profile update and address HTTP calls                                          |
| `ACCOUNT_ROUTES`                 | `modules/account/account.routes.ts`  | lazy-loads `AccountPage` at `/account`                                         |
| `OrdersPage` / `OrderDetailPage` | `modules/orders/`                    | order list/detail inside the same visual shell                                 |
| `WishlistPage`                   | `modules/wishlist/`                  | saved-items page inside the same visual shell                                  |
| pathless account route           | `app.routes.ts`                      | groups those three paths under `AccountLayout`                                 |

The name collision is why the distinction matters. `/account` is both a URL branch and one page
inside a larger customer-account section.

### Why the layout is shared

The account section navigation has five destinations:

- Overview -> `/account`
- Orders -> `/orders`
- Saved items -> `/wishlist`
- Addresses -> `/account#addresses`
- Profile -> `/account#profile`

Those destinations span three feature modules. The navigation must remain visible and consistent
while moving among them. If `AccountLayout` lived under `modules/account/`, then `modules/orders`
and `modules/wishlist` would have to import the account feature shell. The visual grouping is not
owned by the account overview page; it is owned by the customer-account section as a whole.

The layout also marks the active section from the current URL and fragment:

```text
/account                  -> overview
/account#addresses        -> addresses
/account#profile          -> profile
/orders, /orders/:id      -> orders
/wishlist                 -> saved
anything else             -> none
```

It strips the query string, splits the fragment, and uses `startsWith` for orders/wishlist. That
logic belongs in the shell because every child page needs the same navigation state.

### Why `/account` is not just a child page of `/orders`

The URLs are siblings:

```text
/account
/orders
/orders/:id
/wishlist
```

They are not nested under a URL segment such as `/account/orders`. `AccountLayout` is a **pathless**
route component: it contributes layout, not a URL prefix. That is what allows the section nav to wrap
three independent route branches while keeping their public URLs clean.

The pathless route is also guarded per child, not at the layout level:

- `/account` uses `authGuard`;
- `/orders` uses `authGuard`;
- `/wishlist` has no guard and is public.

If the layout itself were globally guarded, guest wishlist would break. If the layout were public, it
would still not expose protected data because the children enforce auth. This split is intentional.

### What the account page owns

`AccountPage` is a substantial feature page, not just a card grid:

- profile edit with reactive form validation and an `AuthService.setUser` update;
- account verification banner and `resendVerification()`;
- address list loaded through a `resource()`;
- create/edit/delete/default address flows using `ConfirmDialogService`;
- seller-application/status messaging based on the user's seller profile;
- sign out;
- page title.

The address resource is created on `AccountPage`, not on the layout. That is correct: an orders page
or wishlist page should not fetch the user's addresses just because it shares the account navigation.
The layout only needs the user identity, not profile/address data.

Profile and address sections are anchor targets inside one page rather than separate routes. That
keeps their form/resource state together and avoids three page components for closely related data.
The router enables `anchorScrolling: 'enabled'`, so `/account#profile` and `/account#addresses` can
scroll to the matching section. The downside is that fragments are a loose URL contract: the layout
knows the strings `profile` and `addresses`, and the page must keep matching `id` values.

### Why the layout is lazy but still nested in the storefront

`AccountLayout` is loaded with `loadComponent` in `app.routes.ts` because it is only needed for the
account branches. It is not the top-level storefront shell; it is an inner shell. The storefront
header/footer are already provided by `StorefrontLayout`, and `AccountLayout` adds the account
section frame inside the storefront `<router-outlet>`.

This produces a three-level visual hierarchy:

```text
StorefrontLayout
  header/footer/mobile nav
  AccountLayout
    account section nav
    AccountPage or OrdersPage or WishlistPage
```

The account layout's own outer container sets the max width and spacing for the section. For a guest
on `/wishlist`, the `@if (user())` branch skips the section nav and renders only the routed page in
the same outer container.

### The account-link/role-console detail

The section nav also exposes a role-specific link:

- admin -> `/admin`;
- seller -> `/seller`;
- otherwise no console link.

That is a cross-shell navigation shortcut, not the primary navigation; the storefront header also
shows seller/admin links for those roles. It lives in the account nav because the account page is a
natural place to jump between customer identity and operator identity.

### Why `AccountService` in the feature module is slightly awkward

Most account API calls belong to the account page, but not all. Checkout also imports
`AccountService` from `modules/cart/checkout/checkout.ts` to load and create addresses. That means
`modules/cart` depends on `modules/account`, while `modules/account` pages are otherwise a sibling
feature.

The service is `providedIn: 'root'`, so it is a shared singleton despite its folder location. The
dependency is not a runtime cycle, but it is a module-boundary leak. A stricter structure might put
address/profile API clients in `core/` or a small shared identity feature. The current approach is
acceptable for a small app but worth noting when discussing "open design decisions" in Q28.

### Account routes versus account layout: the concise rule

- Need persistent account-section navigation while multiple routes render? -> layout.
- Need the overview page, profile forms, addresses, and account-specific API calls? -> feature module.
- Need a URL branch that groups `/account`, `/orders`, and `/wishlist` without changing their paths?
  -> pathless route using the layout.
- Need to guard only some of those routes? -> guard the children, not the shared layout.

### Current weaknesses

- The layout name `AccountLayout` is narrower than its actual scope: it also frames orders and
  wishlist, and `/wishlist` is public. A name such as `CustomerAccountLayout` or a documented
  "customer hub" concept would communicate that better.
- The active-section logic is string-based and duplicated conceptually with route links. A typed
  section map or route data could make it less fragile.
- The layout has no tests, despite containing URL parsing and active-state logic.
- `/account` uses `loadChildren` for a single route file. It is consistent with other features but
  adds a lazy boundary for little benefit; `loadComponent` would be sufficient.
- Profile and address deep links depend on fragment ids and anchor scrolling. That is fine for the
  current single page, but it would need restructuring if profile/addresses became separate pages.
- The account feature page and shared `AccountService` are not fully encapsulated: checkout imports
  the service. That is a boundary decision to revisit if identity/address functionality grows.

### Evaluation

The split is correct for the current product:

- the layout is a genuine shared shell across three route branches;
- the account page owns page-specific data and forms;
- public wishlist and guarded account/orders are satisfied by per-child guards;
- a guest can use wishlist without seeing an empty account nav.

The main thing to improve is naming and boundary documentation, not the route structure. If the
account area grows, the next step would be typed section metadata or separate profile/address routes,
not moving the shell into `modules/account/`.

### Likely interview questions

- Why is `AccountLayout` in `layouts/` instead of `modules/account/`?
- Why is the account layout a pathless route?
- Why are `/account` and `/orders` sibling URLs instead of `/account/orders`?
- Why is `/wishlist` public inside a layout called "account"?
- Where does the address `resource()` live, and why not in the layout?
- How does the layout know whether Addresses or Profile is active?
- Why are profile/address sections fragments instead of routes?
- Why does checkout importing `AccountService` weaken the module boundary?
- What would you change if profile and addresses became separate pages?

## Q27. How is the admin frontend structured, and why are seller-related routes inside the admin module?

Short answer: `modules/admin/` is a self-contained administration console with seven routes, one
service that wraps the admin API, a small upload helper, and one folder per screen. The "seller"
routes inside it are admin-facing seller management. They are not the seller's own workspace, which
remains a separate top-level `/seller` area.

### The route tree

`frontend/src/app/app.routes.ts` mounts the admin branch as a top-level guarded layout:

```text
/admin
  AdminLayout                       roleGuard('admin')
    ''                              AdminDashboardPage
    homepage                        AdminHomepagePage
    categories                      AdminCategoriesPage
    products                        AdminProductsPage
    sellers                         AdminSellersPage
    sellers/:id                     AdminSellerDetailPage
    reports                         AdminReportsPage
```

The child table comes from `frontend/src/app/modules/admin/admin.routes.ts:3`. Every page uses
`loadComponent`, so each screen is its own lazy chunk. The layout itself is imported statically at
the root so the console shell is available immediately; only page code is deferred.

`ADMIN_ROUTES` is deliberately small. Review moderation and return oversight were removed from the
admin console; those workflows belong to sellers. Admin currently owns dashboard read models,
storefront merchandising, seller/store approval and messaging, and product reports that require
platform intervention.

### Why `/admin/sellers` is not in the seller module

The word "seller" describes the subject of the page, not the actor using it.

| Concern    | Admin seller page                                                                            | Seller console                                                                   |
| ---------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| URL        | `/admin/sellers`, `/admin/sellers/:id`                                                       | `/seller`, `/seller/products`, etc.                                              |
| Layout     | `AdminLayout`                                                                                | `SellerLayout`                                                                   |
| Guard      | `roleGuard('admin')`                                                                         | `roleGuard('seller')`                                                            |
| API prefix | `/admin/sellers/*`                                                                           | `/sellers/me`, `/seller/*`                                                       |
| Purpose    | Review applications, approve/reject stores, inspect a store's catalogue, send admin messages | Run the seller's own catalogue, orders, returns, reviews, payments, and settings |

Putting admin seller management under `modules/admin/sellers/` keeps all admin URLs, guards, layout,
services, and UI conventions in one boundary. Importing it from `modules/seller/` would mix two
different actors and force the seller module to know about admin-only APIs and components. The seller
module does not import the admin module, and the admin module does not import seller pages.

### File map

| File or folder           | Responsibility                                                                                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin.routes.ts`        | Lazy route table for the seven admin screens.                                                                                                                                                                        |
| `admin.service.ts`       | One root-scoped HTTP client for dashboard, sellers, categories, products, homepage, uploads, and messages. It also declares admin-only response types such as `AdminDashboard`, `AdminCategory`, and `AdminProduct`. |
| `admin-image.ts`         | Shared upload rules: accepted MIME types, 5 MB limit, validation message, and drag-and-drop file extraction.                                                                                                         |
| `dashboard/`             | Traffic/commercial summary with a 7/30/90-day range and top products.                                                                                                                                                |
| `homepage/`              | Editable hero and section configuration with staged drafts and image uploads.                                                                                                                                        |
| `categories/`            | Category CRUD, ordering, visibility, and category image uploads.                                                                                                                                                     |
| `products/`              | Cross-catalogue product search and the featured-product toggle.                                                                                                                                                      |
| `sellers/`               | Application queue, approved/rejected tabs, and store messaging.                                                                                                                                                      |
| `sellers/seller-detail/` | One store's profile, SQL-computed product stats, paginated product list, message thread, and archive action.                                                                                                         |
| `reports/`               | Product-report queue with status tabs and resolution notes.                                                                                                                                                          |

`AdminService` is intentionally broader than a typical feature service. The admin console is one
actor operating on several related resources, and sharing the client avoids seven nearly identical
HTTP wrappers. The tradeoff is a large file with many inline interfaces. If the console grows, the
natural split is `admin-dashboard.service.ts`, `admin-catalog.service.ts`, and
`admin-sellers.service.ts`, with shared types moved into `core/models/`. It is not a correctness
problem today.

### How the pages are built

The pages follow the same Angular 22 signal/resource style as the rest of the application:

- `resource()` performs reads and exposes `status()`, `value()`, `hasValue()`, and `reload()`.
- `computed()` derives view state from resources and local signals.
- `linkedSignal()` resets pagination when a route parameter changes; the seller detail page uses it
  so switching stores starts that store's product list at page 1 (`admin-seller-detail.ts:46`).
- `firstValueFrom()` adapts the RxJS `HttpClient` observables to the promise-based `resource()`
  loader.
- `signal()` holds form drafts, selected tabs, loading flags, and feedback messages.
- `Title` sets a page title in the constructor; there is no central route-title strategy.

The service methods unwrap the API envelope and return domain data, not raw `HttpResponse` objects.
For example, `listSellers()` accepts filters, sends `page` and `limit`, and returns
`{ items, meta }` (`admin.service.ts:165`). This keeps envelope handling out of components.

### Screen-specific structure

**Dashboard.** `AdminDashboardPage` keeps `range = signal<7 | 30 | 90>(30)`, passes it to a
`resource`, and renders the summary, daily series, and top products. The range is a page filter, not
a route parameter, so changing it does not create a shareable URL. The backend is responsible for
the Kolkata-local day buckets and aggregation; the frontend only formats values.

**Sellers.** `AdminSellersPage` has pending, approved, and rejected tabs. Pending rows expose
approve and reject actions; rejection opens the shared reason dialog, which enforces a reason before
calling `moderate()`. Approved rows link to the detail page. Messaging is only meaningful for
approved stores, so the detail page disables or omits the thread for other states.

**Seller detail.** `AdminSellerDetailPage` separates three resources:

1. the seller plus product stats;
2. a paginated product list scoped by `sellerId`, 10 rows at a time;
3. the message thread, loaded only when the seller is approved.

This avoids loading a large catalogue in one response and avoids calling a message endpoint that
would correctly reject a pending application. Archiving uses `ConfirmDialogService`, not a browser
`confirm()`, and the seller can later restore the product as a draft.

**Categories.** `AdminCategoriesPage` loads the category list once, then keeps a `staged` map of
edited inputs and a `previews` map of local image URLs. Nothing is written until the admin saves a
row. Image selection accepts a file picker or a drop, validates through `admin-image.ts`, requests a
presigned upload from `/admin/uploads`, PUTs directly to MinIO, and stores the returned object key
in the staged form. This is the standard admin image pipeline.

**Homepage.** `AdminHomepagePage` loads `AdminHomepage`, clones `config` into a `draft` signal, and
edits that draft. Hero and section changes remain local until Save. Uploading a hero image follows
the same presign/PUT flow and writes the key into the draft. The public homepage endpoint resolves
keys to URLs, so the admin never stores a permanent public URL in the database.

**Products.** `AdminProductsPage` searches the whole catalogue by text, status, category, seller, and
featured state. It is a merchandising tool, not a product editor: the only write is
`setProductFeatured()`. Seller product editing stays in the seller console.

**Reports.** `AdminReportsPage` injects the shared `ReportsService` from `modules/reports/` instead
of adding report methods to `AdminService`, because customers, sellers, and admins all use the same
report API family. The admin view adds status tabs and resolution-note editing.

### Why the admin console is not a separate Angular app

The admin console shares the design tokens, HTTP interceptors, auth session, error handling,
price pipe, dialogs, and API base URL with the storefront and seller console. A separate app would
duplicate all of that and complicate local development. Lazy-loaded `/admin` routes plus a role guard
give the operational isolation without a second build and deployment.

The tradeoff is bundle and build surface: admin code lives in the same repository and build graph.
The route-level lazy loading keeps storefront visitors from downloading admin pages, and the strict
`roleGuard('admin')` prevents customer or seller access. This is the right tradeoff at the current
scale; a separate admin deployment would only become attractive with independent release cadence,
stronger network isolation, or a much larger admin team.

### Evaluation

The admin module is organized by screen and actor, which is the important boundary. The route table is
easy to audit, the pages are lazy, and seller-specific admin work does not leak into the seller
console. The main weaknesses are the broad `AdminService` and inline admin models, plus some
page-local patterns that repeat pagination and feedback plumbing. None of those are architectural
failures; they are the next cleanup steps if the admin surface keeps growing.

## Q28. What overall design decisions, patterns, and separation strategies is this project using?

Short answer: it is a **modular monolith with capability boundaries**, not a microservice system and
not one undifferentiated pile of code. The backend separates HTTP, business rules, SQL, and external
providers. The frontend separates shared runtime infrastructure (`core/`), route shells (`layouts/`),
lazy feature modules, and shared UI (`shared/ui/`). The boundaries are pragmatic: strong enough to
keep ownership and dependencies understandable, loose enough to avoid ceremonial layers.

### The decision table

| Decision                                                 | Why it was chosen                                                            | What it costs                                                         |
| -------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| One Angular app for storefront, seller, and admin        | Shared auth, cart, design tokens, HTTP interceptors, dialogs, and deployment | Larger repository/build graph; admin code sits in the same app        |
| Role-based top-level route shells                        | Each actor gets a distinct navigation model and guard boundary               | Three shell components; some cross-shell links                        |
| Lazy feature modules with `loadChildren`/`loadComponent` | Keeps initial storefront bundle small and gives features ownership           | More route files and lazy-boundary indirection                        |
| Angular signals and `resource()`                         | Local, explicit state with less RxJS ceremony; fits Angular 22               | Pull-based resource reads; team must understand signal lifecycle      |
| Root-scoped feature services                             | Simple shared state without NgRx                                             | Services can become broad; module boundaries are not enforced by DI   |
| `core/` for cross-feature runtime concerns               | Prevents duplicated auth, guards, interceptors, API models, and utilities    | `core/` can become a dumping ground; it must not import features      |
| Express modular monolith                                 | One deployable, one database, simple transactions and local development      | No independent scaling or release boundaries per module               |
| `routes -> controller -> service -> model`               | Clear HTTP/business/SQL separation; services are testable                    | More files; small features can feel verbose                           |
| Raw SQL with `pg`                                        | Full control over joins, locking, indexes, and transactions                  | No ORM conveniences; SQL is spread across models                      |
| PostgreSQL as the system of record                       | Orders, stock, payments, refunds, and reviews need relational integrity      | Database becomes a shared dependency and migration discipline matters |
| UUID v7 application-side IDs                             | Time-sortable, non-enumerable identifiers without a DB extension             | Every insert must generate an id in the app                           |
| Integer paise for money                                  | Avoids floating-point currency errors                                        | Formatting and conversion happen at the edges                         |
| MinIO/S3 for images                                      | Keeps binaries out of Postgres; presigned direct uploads                     | Two storage endpoints; object-key lifecycle and CORS must be managed  |
| Queue for email only                                     | Slow external delivery should not block auth requests                        | More infrastructure; queue is not yet used for other domain events    |
| One database for all bounded modules                     | Orders, stock, payments, refunds, and seller ownership need one transaction  | Cannot split modules into independent databases without redesign      |
| Shared UI primitives, not a component library            | Small app, custom design system, no heavy dependency                         | Product card, price pipe, and dialogs are maintained in-house         |
| No API client generator                                  | Handwritten services are small and explicit                                  | Contracts can drift from backend schemas; no runtime validation       |
| Feature-first frontend folders                           | A feature's routes, pages, service, and styles stay together                 | Shared domain code can leak into `core/` or another feature           |

### Backend separation strategy

The backend is a **layered modular monolith**:

```text
HTTP request
  -> routes.js          endpoint paths, middleware, validation hooks
  -> validation.js      zod schemas, including price-unit conversion
  -> controller.js      reads req.validated, calls service, sends envelope/status
  -> service.js         business rules, transactions, provider calls, ApiError
  -> model.js           parameterised SQL through the pg pool
  -> PostgreSQL
```

Cross-cutting modules are separate from feature modules:

```text
src/config/       env validation, pool factory
src/middleware/   auth, role checks, validation, rate limits, errors
src/utils/        ApiError, asyncHandler, UUIDs, passwords, tokens, pricing
src/infra/        storage, mailer, queue, payment providers
src/events/       in-process event bus
```

The important rule is direction: features may depend on shared infrastructure, but shared
infrastructure must not depend on a feature. A payment adapter does not know the order service; the
order service calls the adapter. That keeps provider code replaceable and testable.

The backend does **not** use a repository abstraction over `pg`. A model _is_ the SQL boundary. That
is a deliberate tradeoff: fewer layers and direct control over joins and locks, at the cost of SQL
knowledge being required in every data-heavy feature. Complex commerce work such as checkout,
refunds, and notification watermarks benefits more from explicit SQL than from a generic ORM.

### Frontend separation strategy

The frontend is organized by **runtime role and feature**, not by technical file type:

```text
src/app/core/       singleton cross-feature state and infrastructure
src/app/shared/ui/  reusable presentational pieces
src/app/layouts/    persistent shells for storefront/account/seller/admin
src/app/modules/    lazy feature areas
```

Examples of the intended dependency direction:

```text
feature page -> core service/model/guard, shared UI
feature page -> its own feature service
layout       -> core auth/cart/notification state, shared UI
core         -> no feature imports
shared/ui    -> small generic utilities, ideally no feature imports
```

The ideal is not perfectly enforced. `shared/ui/product-card` imports `CartService` from the cart
feature, and `modules/cart/checkout` imports `AccountService` from the account feature. Those are
pragmatic shortcuts that work because the services are root-scoped, but they are real coupling. A
stricter design would move cart commands and address APIs into `core/` or a shared commerce service.
The current architecture documents them as known boundary leaks rather than pretending the graph is
perfect.

### Why this is "open" rather than rigid

The project follows the open/closed idea at the feature level: adding a new bounded feature should
mean adding a module and mounting its router, not editing unrelated business logic. On the backend,
`src/routes/index.js` is the composition point; on the frontend, `app.routes.ts` and each feature's
route file are the composition points.

That openness has limits. Shared enums, status transitions, pricing rules, and auth behavior are
centralized on purpose. You do not want every feature inventing its own order status or currency
handling. The architecture is open for **new capabilities**, closed around **core invariants** such
as money in paise, UUID v7 ids, and the API envelope.

### Patterns used in practice

**Feature module composition.** A backend module owns its routes, validation, controller, service,
and model. A frontend feature owns its routes, pages, and API client. This keeps a change to returns
or reviews from scattering across the entire repository.

**Facade services.** `AuthService`, `CartService`, `AccountService`, `AdminService`, and
`SellerService` hide HTTP details from components. Pages consume signals and methods, not URLs.

**Resource/state split.** Read-only server state is usually a `resource()`; form drafts, filters,
pagination, and transient messages are signals. This is a lightweight alternative to a global store.

**Presigned upload flow.** Admin/seller uploads request a presigned PUT, send bytes directly to MinIO,
then save the object key through the domain API. The backend never proxies image bodies.

**Transaction script.** Checkout, payment verification, refunds, and return refunds use explicit
`withTransaction` blocks. This is simpler and more auditable than a domain-event saga at this scale.

**Watermark notifications.** Seller notification badges compare activity timestamps against a
per-seller/per-kind `last_seen_at` row. They do not persist an event row for every notification.

**Adapter boundary.** Razorpay, MinIO, SMTP, and RabbitMQ are behind `src/infra/` modules. Features
call interfaces, not SDKs. This is the main place where the system is prepared for provider changes.

### What is intentionally not used

- **Microservices:** there is no operational need yet; cross-domain transactions would become much
  harder.
- **Event sourcing/CQRS:** the admin dashboard does read-model aggregation, but orders and payments
  remain authoritative relational state.
- **NgRx:** most state is local to a page or a small root service. A global store would add ceremony.
- **GraphQL:** REST endpoints are small and explicit; the API is consumed by one first-party client.
- **A component library:** the custom design system is small enough to maintain directly.
- **Runtime schema validation on the frontend:** the current contract is trusted TypeScript. This is
  a known gap if the backend and frontend are deployed independently.

### Evaluation

The architecture is coherent for a multi-vendor marketplace at this stage:

- bounded features keep ownership clear;
- one database preserves checkout/payment/refund correctness;
- role shells and guards keep actors separated;
- provider adapters preserve replaceability;
- signals/resources keep the frontend state model small.

The main architectural debts are boundary leaks in the frontend, the broad admin service, duplicated
pricing constants, and contracts that are compile-time only. None requires a rewrite. The sensible
next moves are boundary linting/tests, shared commerce/identity services where coupling is already
real, and generated or validated API contracts before independent deployments.

## Q29. How does the frontend authentication flow work, and how do the auth files connect?

Short answer: `AuthService` is the single source of truth for the browser session. It keeps the user
and access token in memory, treats the httpOnly refresh cookie as the durable credential, and exposes
signals that guards, layouts, and pages consume. Pages call the service, the service calls
`/auth/*`, and interceptors attach/refresh the access token. The backend issues and rotates the
credentials; the frontend never reads the refresh token.

### The pieces

| Layer         | File                                                                                           | Job                                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Startup       | `app.config.ts:27`                                                                             | Browser-only initializer restores a session before initial navigation when the local hint exists.                                                   |
| Session state | `core/auth/auth.service.ts`                                                                    | Holds `user`, `accessToken`, and the single-flight refresh observable; login/register/logout/email actions.                                         |
| Auth HTTP     | `auth.service.ts`                                                                              | Calls `/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/logout`, and the email-action endpoints with `withCredentials` where cookies matter. |
| Route guard   | `core/guards/auth.guard.ts`                                                                    | Sends unauthenticated users to `/login?returnUrl=...`.                                                                                              |
| Route guard   | `core/guards/guest.guard.ts`                                                                   | Keeps authenticated users off `/login` and `/register`.                                                                                             |
| Route guard   | `core/guards/role.guard.ts`                                                                    | Restricts `/seller` and `/admin` to the matching role.                                                                                              |
| Request auth  | `core/auth/auth.interceptor.ts`                                                                | Adds `Authorization: Bearer <accessToken>` to API requests and retries once after a 401 refresh.                                                    |
| Error cleanup | `core/http/error.interceptor.ts`                                                               | Clears local session on a non-credential 401, except login/register/reset/verify requests.                                                          |
| Pages         | `modules/auth/login.ts`, `register.ts`, `forgot-password/`, `reset-password/`, `verify-email/` | Forms, query-param handling, success/error states, navigation.                                                                                      |
| Backend       | `Backend/src/modules/auth/routes.js`                                                           | `/auth/register`, `/login`, `/refresh`, `/logout`, `/me`, `/forgot-password`, `/reset-password`, `/verify-email`, `/resend-verification`.           |
| Backend       | `Backend/src/modules/auth/controller.js`                                                       | Sets/clears the refresh cookie and returns the session envelope without the refresh token.                                                          |
| Backend       | `Backend/src/modules/auth/service.js`                                                          | Password checks, token issuance/rotation, verification, reset, logout revocation.                                                                   |
| Backend       | `Backend/src/utils/tokens.js`                                                                  | JWT signing/verification, typed claims, refresh cookie options.                                                                                     |

### Startup: restoring a session

The access token is intentionally **not** persisted. A page reload starts with no token. The only
local trace is a hint:

```text
localStorage["shophub_has_session"] = "1"
```

`AuthService.restoreSession()` reads that hint; if it is absent, the app assumes a guest and does not
call the backend (`auth.service.ts:136`). If it is present, the app calls `POST /auth/refresh` with
credentials. The browser sends the `shophub_refresh` cookie, and a successful response returns a new
user + access token. `setSession()` updates the signals and rewrites the hint.

The hint is only an optimization. It avoids a guaranteed-401 refresh request for every first-time
visitor. It is not authentication: a stale hint causes one refresh attempt, and an invalid/expired
cookie simply clears the session. A missing hint can only happen if storage was cleared while the
cookie remains; in that case the app stays a guest until a guarded action or reload with a new hint.

The initializer is browser-only (`isPlatformBrowser`). SSR must not read `localStorage` or make a
user-specific refresh call while rendering a public page.

### Sign-in

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant P as LoginPage
  participant A as AuthService
  participant API as POST /auth/login
  participant B as Backend auth service
  participant DB as PostgreSQL

  U->>P: email + password
  P->>A: login(payload)
  A->>API: withCredentials
  API->>B: validate body
  B->>DB: find user by email
  B->>B: bcrypt compare, status/verification checks
  B->>DB: touch last_login
  B->>DB: issue access + refresh JWT, store refresh hash
  B-->>API: user + accessToken + refreshToken
  API-->>A: Set-Cookie shophub_refresh + session envelope
  A->>A: setSession(user, accessToken)
  A-->>P: session
  P->>P: safe returnUrl or role home
```

Details that matter:

- The login pages use Reactive Forms. The email field is prefilled from `?email=` and the page shows a
  verified banner when `?verified=1` is present.
- `AuthService.login()` maps the response envelope, stores the session, and returns the session to
  the page. It uses `withCredentials` so the browser accepts the refresh cookie.
- `LoginPage` chooses the post-login target. It accepts `returnUrl` only if it starts with `/` and not
  `//`, preventing an open redirect to another origin. Otherwise it uses
  `homeRouteForRole(session.user.role)`: `/admin`, `/seller`, or `/account`.
- The backend returns the user profile but not the refresh token in JSON; the refresh token is only
  in the httpOnly cookie. The controller strips it with `sessionResponse()` (`controller.js:21`).
- The refresh cookie is `httpOnly`, `SameSite=Lax`, `secure` in production, scoped to
  `/api/v1/auth`, and named `shophub_refresh` (`Backend/src/config/env.js:218`,
  `Backend/src/utils/tokens.js:53`). JavaScript cannot read it, which limits XSS token theft.
- Access token TTL defaults to 15 minutes; refresh TTL defaults to 7 days. The frontend does not
  proactively refresh on a timer. It refreshes reactively when an API call returns 401.
- The backend returns `email_not_verified` or `account_suspended` as structured 403 errors. The login
  page surfaces the message through `apiErrorMessage()`.

### Registration and email verification

Registration is session-creating, not a "go to login" form. `AuthService.register()` stores the
returned session exactly like login. `RegisterPage` then shows a local "check your email" / hello
state built from `session.user` (`register.ts:52`). It does not navigate, so the user can see what
happened and resend verification from the account page if needed.

The backend queues a verification email after registration. The email link is:

```text
{FRONTEND_URL}/verify-email?token=<one-time-token>
```

The token is opaque to the browser. The frontend sends it to `POST /auth/verify-email`; the backend
hashes it, consumes the one-time record, marks the account verified, and sends a welcome email. The
verification endpoint does **not** create or replace a session. That is why the page handles three
cases:

- no token in the URL: show a resend form;
- verified email matches the currently signed-in account: show success;
- a different account is signed in: show success plus a "switch account" action.

`switchAccount()` signs the current browser session out, then navigates to
`/login?email=<verified-email>&verified=1` (`verify-email.ts:69`). The login form is prefilled for the
newly verified account.

One current gap: `VerifyEmailPage` records `result.user.email` but does not call
`AuthService.setUser(result.user)`. If the user verifies the account that is already signed in, the
local `emailVerifiedAt` remains stale until a refresh or a profile update, so the account banner can
linger in that tab. The backend is correct; the client snapshot is not refreshed.

Registration does not require verification to receive tokens. When
`EMAIL_VERIFICATION_REQUIRED=true`, login for an unverified account is blocked, but the session issued
at registration still lets the client browse. The account page shows a verification banner until
`emailVerifiedAt` is present.

### Forgot password and reset

```text
/forgot-password
  submit email
  -> POST /auth/forgot-password { email }
  -> backend always returns { sent: true }
  -> page always shows the same sent state

email link
  -> /reset-password?token=...
  -> form: password + confirmPassword
  -> POST /auth/reset-password { token, password }
  -> backend consumes token, hashes password, marks email verified,
     revokes all refresh tokens for the user
  -> page shows done; user signs in with the new password
```

The forgot-password page does not reveal whether an email exists. It sends the same request and
shows the same response whether or not the account is real. `sentTo` is only the address the user
typed, used for display.

The reset page reads the token from the query string and blocks submit if it is missing. It uses a
group validator for password confirmation and the same 8-72 character rule as registration. On
success it shows `done`; it does not automatically sign in or navigate away.

A subtle consequence of backend-side revocation: any existing browser session loses its refresh
token, but an already-issued **access token** remains valid until its 15-minute expiry. The reset page
does not clear the local session of the browser performing the reset. That is acceptable for a
password reset but worth knowing if the product wants "sign out everywhere immediately".

### Resend verification

`POST /auth/resend-verification` accepts an email and always returns sent-shaped output. The account
page exposes it only while the current user is unverified. The verify page also offers it when no
token is present. The backend avoids leaking whether an address exists or is already verified.

### Authenticated requests and refresh

Every API request goes through two functional interceptors, listed in this order in
`app.config.ts:41`:

```text
authInterceptor -> errorInterceptor -> HttpClient
```

`authInterceptor` attaches the bearer token only when the request URL starts with
`environment.apiUrl`. That excludes presigned MinIO PUTs, which must remain unsigned. It also skips
the refresh flow for auth endpoints, so a bad login or refresh cannot recursively trigger another
refresh.

If an API request returns 401:

1. `authInterceptor` calls `AuthService.refreshSession()`.
2. `refreshSession()` shares one in-flight refresh across concurrent callers using `shareReplay`.
3. The refresh POST sends the refresh cookie, receives a rotated refresh cookie and new access token,
   and updates the session.
4. The original request is retried once with the new bearer token.

The backend's refresh is rotation-based and atomic: it claims the old refresh row, compares hashes,
and issues a replacement inside a transaction. A replayed old refresh token fails. This is stronger
than a stateless refresh JWT alone.

The ordering has a side effect worth calling out. `errorInterceptor` sits inside `authInterceptor` in
the response chain, so it sees the 401 first and clears the local session before the outer interceptor
refreshes. If the refresh succeeds, `setSession()` restores the user immediately, but there is a brief
window where guards/layouts can observe a guest. A cleaner ordering would let the refresh decision
happen before unconditional session clearing. The current behavior is functional but fragile for
UI that reacts synchronously to `auth.user()`.

There is also a latent URL-safety bug: the retry branch always adds a bearer token to the cloned
request, without re-checking `startsWith(environment.apiUrl)`. A 401 from a non-API URL that is not in
`skipRefreshUrls` could receive the token on retry. Today the app's requests are either API calls or
intentionally skipped auth calls, so it does not fire in normal use, but the check should be repeated
on retry.

### Logout

`AuthService.logout()` calls `POST /auth/logout` with credentials, then always clears local state in
`finalize()`. The backend revokes the refresh-token row and the controller clears the cookie. If the
network call fails, the client still removes the hint and in-memory user/token. That is the right
local-first behavior: a failed logout should not leave the UI looking authenticated.

No cross-tab synchronization exists. Signing out in one tab does not push the other tab back to a
guest state, and signing in elsewhere does not update existing tabs. Each tab relies on its own
in-memory token; a refresh/401 eventually reconciles it against the shared cookie. Adding a
`storage` event listener on `shophub_has_session` or broadcasting via `BroadcastChannel` would be the
next step if multi-tab consistency matters.

### Guards and layout connection

The guards read `AuthService` signals, not storage:

- `authGuard` returns `true` when `user()` is non-null; otherwise it returns
  `/login?returnUrl=<attempted-url>`.
- `guestGuard` redirects an authenticated user to `auth.homeRoute()` so `/login` and `/register` are
  not shown to a signed-in user.
- `roleGuard('seller' | 'admin')` returns `/login?returnUrl=...` when there is no user and
  `auth.homeRoute()` when the role is wrong.

Guards only matter on client-rendered routes. Public storefront pages are server-rendered and do not
wait for browser session restore; their auth-sensitive UI is deferred until hydration. The storefront
header waits for hydration before showing account/cart state, which avoids a server-rendered "Sign in"
flashing for a signed-in user. Cart, checkout, orders, account, wishlist, seller, and admin routes are
client-rendered because they depend on session or browser storage.

Role separation is visible in the shells:

- `StorefrontLayout` shows account/saved links and conditionally a seller/admin entry point.
- `SellerLayout` requires `roleGuard('seller')`; `/seller/apply` remains a storefront route guarded
  only by `authGuard`, so a customer can apply before becoming a seller.
- `AdminLayout` requires `roleGuard('admin')` and has no storefront/account links.
- `AccountLayout` uses the current role to offer a console shortcut.

The critical distinction is **authentication vs authorization**: `authGuard` only proves there is a
session; `roleGuard` proves the session has the right role. The backend independently enforces the
same roles on every protected endpoint, so hiding a route is UX, not security.

### Backend connection

The frontend calls the endpoints in `Backend/src/modules/auth/routes.js`:

| Frontend action     | Endpoint                         | Credential behavior                          |
| ------------------- | -------------------------------- | -------------------------------------------- |
| Sign in             | `POST /auth/login`               | `withCredentials`; sets refresh cookie       |
| Register            | `POST /auth/register`            | `withCredentials`; sets refresh cookie       |
| Restore/refresh     | `POST /auth/refresh`             | `withCredentials`; rotates refresh cookie    |
| Sign out            | `POST /auth/logout`              | `withCredentials`; revokes and clears cookie |
| Forgot password     | `POST /auth/forgot-password`     | no session required                          |
| Reset password      | `POST /auth/reset-password`      | no session required; revokes refresh tokens  |
| Verify email        | `POST /auth/verify-email`        | no session required; does not create one     |
| Resend verification | `POST /auth/resend-verification` | no session required                          |

The backend's `authenticate` middleware verifies the access JWT, checks the `type: 'access'` claim,
loads the user, rejects suspended accounts, and attaches the API user to the request. The frontend
does not call `/auth/me`; it relies on the user object returned by login/refresh and on
`AuthService.setUser()` after profile edits.

### Current weaknesses and likely fixes

- Verification does not refresh the local user snapshot; call `auth.setUser(result.user)` after a
  successful verification of the current account.
- The error interceptor clears the session before the auth retry completes; reorder or make clearing
  conditional on refresh failure.
- The retry branch should re-check the API URL before adding the bearer token.
- There is no proactive refresh or cross-tab session sync; both are acceptable for now but should be
  documented as product limitations.
- The session hint can be stale, causing one unnecessary refresh; it is harmless.
- Password reset leaves an existing access token valid until expiry; immediate global sign-out would
  require a token-version or session-revocation check on every request.
- There is no frontend MFA, password-change form, or account-deletion flow.
- Auth configuration is duplicated conceptually: the frontend hardcodes endpoint paths while the
  backend owns route shapes. A shared contract or generated client would reduce drift.

### Evaluation

The flow is conventional and sound for a cookie-backed JWT application: short-lived access token in
memory, rotating refresh token in an httpOnly cookie, role guards on routes, and server-side
authorization on every protected endpoint. The single-flight refresh and safe `returnUrl` handling are
the right details. The main cleanup work is interceptor ordering, retrying only API URLs, and keeping
the local user snapshot fresh after verification.
