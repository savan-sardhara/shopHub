# Shop-Hub — Architecture & Decisions

> Status: **Marketplace Phase 1 plus admin storefront merchandising complete on 2026-12-10.** Seller notification read-state, the seller-style admin console/dashboard, first-party traffic analytics, and admin homepage/category/featured-product controls are implemented and verified. Admin review/return oversight was retired; sellers own those queues. Registration email verification, password reset, welcome/password-changed emails, and RabbitMQ-backed delivery are implemented and verified with Gmail SMTP + Yopmail test accounts on 2026-12-11. Live card capture/refund and return refunds are verified; a public webhook tunnel smoke test is still pending. Marketplace Phase 2 (commission snapshots + admin operations) has not started; see `docs/PHASED-ROADMAP.md`.
> This file is the source of truth for scope and conventions.

## Product goal

An Amazon-like **multi-vendor marketplace** for India (INR): a customer storefront, a seller center, and an admin back office. It must scale to many features (payments, media, queues, email, seller payouts) for years without turning into a bloated codebase.

Core principle: **bounded feature modules + infrastructure adapters**. Features own their domain; external services (MinIO, email, queues, Razorpay) are hidden behind adapters so they can be swapped or deferred without rewriting features.

## Confirmed decisions

| Area                 | Decision                                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------------------- |
| Backend              | CommonJS modular monolith, Express 5, raw `pg` SQL, `node-pg-migrate`                                |
| Backend module shape | `routes.js`, `controller.js`, `service.js`, `model.js`, **`validation.js`** (zod)                    |
| API                  | Versioned `/api/v1`, envelope `{ success, data, meta? }` / `{ success:false, error }`                |
| IDs                  | **UUID v7** generated in app code (`src/utils/id.js`)                                                |
| Money                | **Integer minor units** (paise) + ISO currency column (INR)                                          |
| Auth                 | JWT **access + refresh** (refresh in httpOnly cookie), roles customer/seller/admin                   |
| Accounts             | Single `users` table + `roles` + `seller_profiles`                                                   |
| Cart                 | Guest cart; authentication required at checkout                                                      |
| Admin/seller UI      | Same Angular app under `/admin` and `/seller` with separate layouts/guards                           |
| Product variants     | Simple products now; schema designed so variants can be added later                                  |
| Object storage       | MinIO via **AWS SDK v3** (`@aws-sdk/client-s3` + `s3-request-presigner`)                             |
| Bucket layout        | Single bucket `shop-hub`, prefixes `products/`, `categories/`, `avatars/`, `seller-docs/`, `orders/` |
| Catalog images       | Public-read prefix (direct URL, cache/CDN friendly)                                                  |
| Private assets       | Presigned GET URLs                                                                                   |
| Uploads              | Browser → **presigned PUT** → MinIO (files never stream through the API)                             |
| Presigned URL TTL    | Upload ~10 min, private read ~15 min                                                                 |
| Frontend             | Angular 22 standalone, feature modules, signals, Tailwind CSS v4                                     |
| Design system        | **ShopHub — Editorial Commerce** (from Stitch project "Editorial commerce")                          |

## Backend module map

| Module                                                 | Responsibility                                                      | Status                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------- | ----------------------------------------- |
| `example`                                              | Reference CRUD, validates conventions                               | Implemented                               |
| `auth`                                                 | register/login/refresh/logout, JWT access + rotating refresh tokens | Implemented                               |
| `users`                                                | profile, addresses                                                  | Implemented                               |
| `sellers`                                              | seller profiles, onboarding, store settings                         | Implemented (onboarding + store settings) |
| `seller-products`                                      | approved-seller product CRUD, stock, images, archive/restore        | Implemented (seller tools)                |
| `catalog` (`categories`, `products`, `product_images`) | public catalog reads; seller writes through `seller-products`       | Implemented (public read + seller writes) |
| `cart`                                                 | guest + user carts, cart items, merge on login                      | Implemented                               |
| `orders`                                               | checkout, payment orchestration, order lifecycle, status history    | Implemented                               |
| `payments`                                             | Razorpay integration via adapter, webhooks, refunds                 | Implemented                               |
| `reviews`                                              | purchase-gated product ratings/reviews, helpful votes, seller replies | Implemented                             |
| `returns`                                              | post-delivery return requests, seller decisions, partial refunds    | Implemented                               |
| `seller-notifications`                                 | unread-since-last-visit badge counts (orders, reviews, returns)     | Implemented                               |
| `analytics`                                            | first-party page-view ingestion, anonymous traffic events           | Implemented                               |
| `homepage`                                             | public homepage hero/sections from admin-managed config              | Implemented                               |
| `admin`                                                | dashboard, seller moderation, category/product/homepage controls    | Implemented                               |
| `uploads`                                              | presigned upload URL issuance                                       | Implemented for seller product images     |
| `notifications`                                        | email via mailer adapter (console/SMTP), domain events              | Implemented (payment emails)              |

Shared infrastructure implemented in Phase 0:

- `src/config/env.js` — dotenv + zod validation, typed config object, production secret checks.
- `src/config/db.js` — `pg` pool, `query`, `withTransaction`, `ping`.
- `src/middleware/` — `auth`, `authorize`, `validate`, `rateLimit`, `requestId`, `errorHandler`.
- `src/utils/` — `ApiError`, `asyncHandler`, `response`, `pagination`, `money`, `slug`, `id`, `tokens`.
- `src/infra/` — `storage` (S3 + presigning + bootstrap), `mailer` (console/SMTP), `queue` (memory/RabbitMQ), `payments` (Razorpay/stub).
- `src/events/` — in-process event bus + event names.
- `src/routes/index.js` — mounts feature routers under `/api/v1`.

Rules:

- `routes → controller → service → model`; a service may call another module's **service**, never its model/SQL.
- SQL only in `model.js`; business/validation rules only in `service.js`; HTTP parsing/status only in `controller.js`.
- Request validation happens in `validation.js` + `validate` middleware; controllers read `req.validated.{body,query,params}`.
- No module imports MinIO/Razorpay/SQS directly — always through `src/infra` adapters.
- `errorHandler` normalizes `ApiError`, zod errors, JWT errors, malformed JSON, and common Postgres codes.

Health endpoints:

- `GET /health` — liveness (no DB).
- `GET /health/ready` — readiness (`SELECT 1`, returns 503 when DB is down).

## Frontend map

```
src/app/
  core/       auth state, interceptors, guards, identity + catalog + cart/order +
              seller-product + seller-order models, pricing, wishlist, analytics
  shared/     dumb UI (price pipe, product-card)
  layouts/    storefront, account, seller (persistent sidebar/drawer), admin shells
  modules/
    home/       live categories + featured products (home.ts|html|css, home.routes.ts)
    catalog/    shop listing + product detail (catalog.ts, product-detail.ts,
                catalog.service.ts, catalog.routes.ts)
    cart/       bag + checkout (cart.*, checkout/, cart.service.ts, cart.routes.ts)
    orders/     order history + detail (orders.*, order-detail.*, orders.service.ts,
                order-status.ts, orders.routes.ts)
    auth/       login + register (auth.routes.ts)
    account/    profile + address CRUD (account.*, account.service.ts, account.routes.ts)
    reviews/    shared review API + embedded product reviews (reviews.service.ts,
                product-reviews.ts|html)
    returns/    shared returns API client (returns.service.ts)
    seller/     seller application, dashboard, product tools, orders, returns,
                reviews, payments, refunds, settings; root seller.routes.ts,
                seller.service.ts, seller-notifications.service.ts,
                seller-status.ts, and feature folders apply/, dashboard/,
                products/ (seller-products.*, seller-product-form.*),
                orders/ (seller-orders.*, seller-order-detail.*), returns/,
                reviews/, payments/, refunds/, settings/
    admin/      dashboard, seller moderation, storefront merchandising; root
                admin.routes.ts, admin.service.ts, and feature folders
                dashboard/, homepage/, categories/, products/, sellers/
```

Implemented:

- `src/environments/environment.ts` + `environment.production.ts` with `apiUrl`; production file replacement wired in `angular.json`.
- `src/styles.css` — Tailwind v4 `@theme` tokens for ShopHub colors, fonts, radii, spacing; base typography.
- `src/index.html` — ShopHub title/meta, Google Fonts (Newsreader, Manrope, Source Code Pro) and Material Symbols Outlined.
- `core/auth/auth.service.ts` — signal-based session state, login/register/logout, single-flight refresh, persisted `localStorage` session hint, role home routing.
- `core/auth/auth.interceptor.ts` — adds `Authorization: Bearer` only to `environment.apiUrl` requests (so presigned
  MinIO PUTs stay unsigned) and refreshes/retries once on 401 (skips auth endpoints).
- `core/http/error.interceptor.ts` — coordinates 401 clearing without wiping sessions on failed login/register.
- `core/guards/auth.guard.ts`, `role.guard.ts`, `guest.guard.ts` — functional guards with `returnUrl` handling.
- `core/models/catalog.models.ts` + `core/models/identity.models.ts` — API types mirrored from the backend.
- `core/models/cart.models.ts` + `core/models/order.models.ts` — cart, order, address snapshot, and status types.
- `core/models/seller-product.models.ts` + `modules/seller/products/seller-products.service.ts` — seller product/list/upload
  types and API client, including presigned MinIO PUT upload helpers.
- `core/models/review.models.ts` + `modules/reviews/reviews.service.ts` — review summary/items/viewer types and public
  review/vote client; `modules/reviews/product-reviews.*` embeds rating distribution, paginated reviews, review form,
  and seller replies on the product page.
- `core/models/return.models.ts` + `modules/returns/returns.service.ts` — customer/seller return types and API
  client for order return requests and seller decisions/refunds.
- `shared/ui/confirm-dialog/` — global accessible confirm/reason dialog used by cancellation, archive, delete,
  return decisions/refunds, and moderation; never use native `confirm`/`alert`.
- `core/models/seller-order.models.ts` + `modules/seller/orders/seller-orders.service.ts` — seller order/payment/refund
  types, filters and API client for `/seller/orders`, `/seller/payments`, `/seller/refunds`.
- `core/utils/pricing.ts` — frontend shipping/totals helper matching backend thresholds.
- `core/wishlist/wishlist.service.ts` — local-storage saved pieces (`shophub_wishlist`, max 100).
- `core/analytics/analytics.service.ts` — browser-only first-party traffic tracking: anonymous visitor ID in
  `localStorage`, 30-minute session ID in `sessionStorage`, router `NavigationEnd` capture, query/hash stripping,
  dynamic-path normalization, `/admin` + `/seller` exclusion, and `keepalive` batch posts.
- `shared/ui/price.pipe.ts` — paise → INR (`₹14,999`) formatting.
- `core/models/catalog.models.ts` mirrors `ratingAverage`/`reviewCount` from published reviews for cards and detail.
- `shared/ui/product-card/` — reusable card with quick add-to-bag and save/unsave.
- `layouts/storefront-layout/` — header/nav/footer; desktop search, active nav, SSR-safe hydrated account state,
  live bag/wishlist counts, seller/admin links, and a mobile bottom nav (Home/Explore/Search/Bag/Profile).
- `layouts/account-layout/` — shared customer account shell with persistent section nav (Overview/Orders/Saved/
  Addresses/Profile), route-aware active states, and a single router outlet for `/account`, `/orders`, and `/wishlist`.
- `layouts/seller-layout/` — protected seller console with persistent desktop sidebar, mobile drawer, active
  navigation, Add product CTA, store switch/link, account/marketplace links, and unread-since-last-visit badges.
- `layouts/admin-layout/` — protected seller-style admin console shell with persistent sidebar, mobile drawer,
  sticky header, sign-out, and no storefront/account/marketplace links; groups Dashboard, Storefront, and Sellers.
- `modules/home/` — renders the public homepage config: hero, ordered visible sections, live categories and
  featured products, loading/error/empty states.
- `modules/catalog/` — `/shop` listing (category chips, search, price range, featured toggle, sort,
  pagination) and `/product/:slug` detail (gallery, attributes, stock, quantity, add-to-bag, buy now, save, related).
- `modules/search/` — `/search?q=...` results page with category shortcuts and product grid.
- `modules/wishlist/` — `/wishlist` saved-pieces page backed by the local-storage wishlist service.
- `modules/cart/` — public `/cart` with compact mobile rows, per-item buy now, quantity/removal, unavailable-item
  handling, shipping progress and totals; guarded `/checkout` with address selection, inline address creation,
  order summary and checkout. `?buy=<productId>` limits the order to that product; the rest of the bag stays saved.
- `modules/orders/` — guarded `/orders` history with pagination and `/orders/:id` detail with address snapshot,
  items, totals, payment state and status timeline.
- `modules/auth/`, `modules/account/`, `modules/seller/`, `modules/admin/` — login/register, forgot/reset password,
  email verification, account overview with profile edit (name/email/phone) + addresses; seller apply/status/dashboard, product list/create/edit with
  presigned image upload (max 4, cover-first) and archive/restore, seller order fulfilment, payments, refunds and
  store settings; admin dashboard KPIs/traffic/sales series/storefront controls, seller approve/reject moderation,
  homepage editing, category management, and featured-product curation.
- Root `app.routes.ts` — lazy-loads features; storefront routes first, then the shared account shell for
  `/account` + `/orders` (guarded) and `/wishlist` (public), `/seller/apply`, top-level `/seller` + `/admin` guarded
  layouts, and a global wildcard last.
- `app.routes.server.ts` — public catalog/home/detail use `RenderMode.Server`; cart/checkout/orders and auth
  login/register/forgot-password/reset-password/verify-email/account/seller/admin use `RenderMode.Client`
  (browser session/cookie state).
- `app.config.ts` — `provideHttpClient(withFetch(), withInterceptors([...]))`, a browser-only auth
  initializer that restores the session before bootstrap when a session hint exists, and a browser-only analytics
  initializer (never runs during SSR).

Rules:

- Every feature folder holds its component, `.service.ts` (`providedIn: 'root'`), and `.routes.ts`.
- Root `app.routes.ts` only lazy-loads modules (`loadChildren`); keep it thin.
- Feature services call the API via `src/environments/environment*.ts` `apiUrl` (absolute URL, SSR-safe).
- Use **Tailwind CSS v4** for all UI; design tokens live in `src/styles.css` `@theme`.

## MinIO / storage details

- Dev image: `bitnamilegacy/minio:2025.7.23` (Bitnami moved images to `bitnamilegacy`).
- Compose service: API `9000`, console `9001`, named volume `minio_data`, healthcheck, credentials from root `.env`.
- **Two S3 clients**: server operations use `S3_ENDPOINT=http://minio:9000`; presigning uses `S3_PUBLIC_ENDPOINT=http://localhost:9000` (browser-reachable). Signing with `minio:9000` produces URLs the browser cannot open.
- `forcePathStyle: true`, region `us-east-1`, `requestChecksumCalculation: 'WHEN_REQUIRED'`.
- Bootstrap (idempotent): wait for MinIO, create bucket `shop-hub`, apply public-read policy to `products/` and `categories/`.
- **CORS is not configured through the S3 API.** This MinIO build returns `501 NotImplemented` for `PutBucketCors` (even via `mc`). Use `MINIO_API_CORS_ALLOW_ORIGIN=http://localhost:4200` on the MinIO container instead.
- Compose starts backend through `scripts/docker-start.sh`: install deps if `package-lock.json` changed, run migrations, bootstrap storage, then `npm run dev`.
- Env keys: `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_REGION`, `S3_UPLOAD_TTL_SECONDS`, `S3_READ_TTL_SECONDS`, `MINIO_API_CORS_ALLOW_ORIGIN`.
- Verified end-to-end: presigned PUT (browser-reachable host), public GET, CORS preflight, delete.
- `npm run seed` / `seed:marketplace` builds the destructive marketplace demo from root `products/` and
  refuses production. It creates admin only, 8 sellers, 20 customers, 8 departments, 169 products / 599 images,
  120 orders with payment/refund/return/review history, carts, 120 days of analytics and homepage merchandising.
  Images are uploaded to `products|categories|homepage/marketplace/`, stale unreferenced public objects are pruned, and the
  database stores object keys only.
- `npm run seed:catalog` and `npm run seed:users` remain as legacy reference seeds; the default `npm run seed`
  no longer runs them. Seed credentials and held-back IDs live in `Backend/seed/marketplace/README.md`.

## API conventions

- Versioned base: `/api/v1` (example reference: `/api/v1/examples`).
- Success: `{ "success": true, "data": ... }`; lists add `meta: { page, limit, total, totalPages }`.
- Error: `{ "success": false, "error": { "message": "...", "details"?: ..., "requestId"?: "..." } }`.
- Validation errors come from `validation.js` (zod) via `validate` middleware → 400 with an `issues`-style `details` array.
- `X-Request-Id` is accepted/generated and echoed on responses; `error.requestId` matches it.
- Catalog reads are public; seller writes go through the authenticated `/api/v1/seller` module.

Catalog endpoints (all public, no auth):

| Method | Path                       | Notes                                                        |
| ------ | -------------------------- | ------------------------------------------------------------ |
| GET    | `/api/v1/categories`       | active categories with `productCount`, ordered by `position` |
| GET    | `/api/v1/categories/:slug` | one active category                                          |
| GET    | `/api/v1/products`         | list + `meta`; filters below                                 |
| GET    | `/api/v1/products/:slug`   | `{ product, related }` (4 related products)                  |

- List query: `category` (slug), `q` (title/description ILIKE), `min_price`/`max_price` (INR rupees → paise),
  `sort` (`featured|newest|price_asc|price_desc|name`), `featured` (`true|false`), `page` (default 1),
  `limit` (default 24, max 100).
- Product DTO: integer paise `price`/`compareAtPrice`, `discountPercent`, `inStock`, `stockQuantity`,
  uploaded image URLs, ordered `attributes` (`{label, value}`), category summary, timestamps.
- Seller-created products default to `draft`; `active` products appear in the public catalog. Price, compare-at price,
  stock and image payloads are validated; compare-at must exceed the selling price. Images must reference a
  `products/` storage key.

Identity endpoints:

| Method       | Path                             | Notes                                             |
| ------------ | -------------------------------- | ------------------------------------------------- |
| POST         | `/api/v1/auth/register`          | customer only; sets access + refresh cookies      |
| POST         | `/api/v1/auth/login`             | email/password; rate-limited; sets cookies        |
| POST         | `/api/v1/auth/refresh`           | rotates refresh token, revokes the old hash       |
| POST         | `/api/v1/auth/logout`            | revokes current refresh token, clears cookie      |
| POST         | `/api/v1/auth/forgot-password`   | queues a one-time reset link; always returns sent |
| POST         | `/api/v1/auth/reset-password`    | consumes reset token, updates password, revokes sessions |
| POST         | `/api/v1/auth/verify-email`      | consumes verification token; does not create a session |
| POST         | `/api/v1/auth/resend-verification` | queues another verification link when eligible |
| GET          | `/api/v1/auth/me`                | current user + seller profile                     |
| GET/PATCH    | `/api/v1/users/me`               | profile read/update (name, phone, avatar)         |
| GET/POST     | `/api/v1/users/me/addresses`     | list/create shipping addresses                    |
| PATCH/DELETE | `/api/v1/users/me/addresses/:id` | update/delete owned address                       |
| POST         | `/api/v1/sellers/apply`          | apply or re-apply; creates/updates seller profile |
| GET/PATCH    | `/api/v1/sellers/me`             | seller store profile (approved sellers)           |
| GET/POST     | `/api/v1/seller/products`        | own products list/create (`status`, `q`, `page`)  |
| GET          | `/api/v1/seller/products/stats`  | status counts, stock alerts, low-stock summaries  |
| GET/PATCH/DELETE | `/api/v1/seller/products/:id` | own product detail/update/archive                 |
| POST         | `/api/v1/seller/uploads`         | presigned product image PUT (`filename`, type)    |
| GET          | `/api/v1/seller/orders`          | own-product orders (`status`, `q`, page/limit)    |
| GET          | `/api/v1/seller/orders/stats`    | order/refund counts and paid-sales totals         |
| GET          | `/api/v1/seller/orders/:id`      | fully or partially owned order detail             |
| PATCH        | `/api/v1/seller/orders/:id/status` | confirmed → packed → shipped → delivered         |
| POST         | `/api/v1/seller/orders/:id/refund` | full pre-shipment refund via Razorpay            |
| GET          | `/api/v1/seller/payments`        | payment attempts tied to own-product orders       |
| GET          | `/api/v1/seller/refunds`         | refunds tied to own-product orders                |
| GET          | `/api/v1/seller/returns`         | returns for own products (`status`, page/limit)   |
| PATCH        | `/api/v1/seller/returns/:id/status` | approve/decline with a resolution note         |
| POST         | `/api/v1/seller/returns/:id/refund` | refund an approved return; restores stock      |
| GET          | `/api/v1/seller/reviews`         | own-product reviews (`status`, rating, page)      |
| GET          | `/api/v1/seller/reviews/stats`   | review totals, average, unanswered count          |
| POST         | `/api/v1/seller/reviews/:id/reply` | publish or edit the seller reply                |
| GET          | `/api/v1/seller/notifications`   | unread-since-last-visit badge counts              |
| POST         | `/api/v1/seller/notifications/seen` | mark `{ kind }` seen; returns fresh counts     |
| GET          | `/api/v1/admin/dashboard`        | traffic/orders/sellers/storefront (`days=7\|30\|90`) |
| GET          | `/api/v1/admin/sellers`          | moderation list (`status`, `page`, `limit`)       |
| PATCH        | `/api/v1/admin/sellers/:id`      | approve/reject; rejection reason required         |
| GET/POST/PATCH | `/api/v1/admin/categories`     | list/create/update category order, visibility, image |
| POST         | `/api/v1/admin/uploads`          | presigned category/homepage image upload          |
| GET          | `/api/v1/admin/products`         | catalog search/filter, includes seller + status   |
| PATCH        | `/api/v1/admin/products/:id/featured` | feature/unfeature an active product         |
| GET/PATCH    | `/api/v1/admin/homepage`         | read/update homepage hero and section config      |
| GET          | `/api/v1/homepage`               | public homepage hero + visible sections           |
| POST         | `/api/v1/analytics/events`       | public page-view batch (1–20); returns 202        |

- Passwords use bcrypt. Access/refresh JWTs carry explicit `type` claims; refresh tokens are stored as
  SHA-256 hashes and rotated atomically. Refresh cookie is httpOnly/`SameSite=Lax`/secure in production at
  `config.auth.refreshCookiePath` (`/api/v1/auth`).
- Roles are `customer|seller|admin`; approved sellers get role `seller`; rejection demotes to `customer` and archives
  the seller's live/draft products. Archived products can be restored to draft by the seller. Admin seller moderation
  is implemented; broader admin operations are Marketplace Phase 2 in `docs/PHASED-ROADMAP.md`.
- Seller product writes require an approved seller profile. List/detail/update/archive are scoped by
  `products.seller_id`; uploads are presigned with the public MinIO endpoint for browser PUTs.
- `/seller/products/stats` returns `total`, `active`, `draft`, `archived`, `outOfStock`, `lowStock`,
  `activeStockUnits`, `lowStockThreshold` (5), and up to 4 `lowStockProducts` summaries for the dashboard.
  The seller dashboard links status cues to `/seller/products?status=active|draft|archived` and individual
  low-stock rows to their edit form.
- Seller order scope is derived by joining `order_items.product_id` to `products.seller_id`; no seller snapshot was
  added to order items. Mixed-seller orders are visible, but status actions and seller-initiated refunds require the
  seller to own every line; cross-seller actions stay with ShopHub support.
- Seller status transitions are `placed → confirmed → packed → shipped → delivered`, only for paid orders. Sellers can
  issue a full pre-shipment refund, which cancels the order, restores stock and calls the Razorpay refund path.
  Shipped/delivered returns use the dedicated return-request flow instead of cancelling the order.
- Seller payments/refunds are visibility surfaces only; ShopHub collects and settles marketplace payments. They are
  not a bank payout ledger.
- Seller settings add support email/phone, processing days, return window, shipping/return policy text, and
  new-order/low-stock notification flags on `seller_profiles`.
- Seller badges mean new activity since the seller last opened that page. `GET /seller/notifications` filters paid
  non-cancelled orders, published unanswered reviews, and requested returns newer than `seller_notification_views`;
  no row means all current activity. `POST /seller/notifications/seen` upserts `{ kind, last_seen_at }` and returns
  fresh counts. The seller layout marks `orders|reviews|returns` seen on entering the matching page.
- `GET /admin/dashboard?days=7|30|90` aggregates first-party traffic, orders/paid orders/GMV/AOV, seller counts,
  active/featured products, active categories, a Kolkata-local daily series, and top products. Recent orders,
  refund totals, and seller review/return queues are intentionally omitted.
- `GET /homepage` resolves the admin-managed homepage config into visible sections in admin order. Categories are
  loaded from active categories; the featured section loads active `is_featured` products. Admin config lives in the
  `homepage_settings` singleton; category imagery uses uploaded `categories.image_key` objects and the hero image
  uses `homepage.image_key`, resolved to a public URL on read. Admin category and hero uploaders accept drag/drop.
- `POST /analytics/events` accepts 1–20 anonymous page views and returns 202; auth records `login`/`register`
  server-side. Events store visitor/session IDs, path, optional referrer, and user ID only — no IP or user-agent.
  The browser tracker runs after hydration, skips `/admin` + `/seller`, and normalizes dynamic paths.
- Product image uploads allow 1–4 images; the first image is the storefront cover. The form supports explicit file
  picking, drag/drop, sequential presigned PUTs, progress and per-file errors.

Cart, order & payment endpoints:

| Method | Path                          | Notes                                                                                  |
| ------ | ----------------------------- | -------------------------------------------------------------------------------------- |
| GET    | `/api/v1/cart`                | guest or authenticated cart; merges guest cart on auth access                          |
| DELETE | `/api/v1/cart`                | clear the cart                                                                         |
| POST   | `/api/v1/cart/items`          | add `{ productId, quantity? }`; stock and max-quantity guarded                         |
| PATCH  | `/api/v1/cart/items/:id`      | update quantity                                                                        |
| DELETE | `/api/v1/cart/items/:id`      | remove item                                                                            |
| GET    | `/api/v1/orders`              | authenticated order history with `page`/`limit` and `meta`                             |
| POST   | `/api/v1/orders`              | checkout `{ addressId, itemIds? }`; reserves stock, snapshots order, returns `{ order, payment? }` |
| GET    | `/api/v1/orders/:id`          | owned order with items, address, totals and status history                             |
| POST   | `/api/v1/orders/:id/payments` | create/retry a Razorpay payment session                                                |
| POST   | `/api/v1/orders/:id/cancel`   | cancel unpaid order or full-refund a paid order                                        |
| GET/POST | `/api/v1/orders/:id/returns` | list/request post-delivery returns for owned order items                            |
| GET/POST | `/api/v1/products/:slug/reviews` | public review list/create (purchase-gated create)                             |
| PATCH  | `/api/v1/reviews/:id/vote`    | set/clear a helpful vote (`-1\|0\|1`); self-votes blocked                              |
| POST   | `/api/v1/payments/verify`     | verify `razorpayOrderId`/`razorpayPaymentId`/`razorpaySignature` and mark paid          |
| POST   | `/api/v1/payments/webhook`    | raw-body Razorpay webhook; HMAC verified + idempotent                                  |

- Guest carts use an httpOnly `shophub_cart` token cookie scoped to `/api/v1`, `SameSite=Lax`, 30-day expiry,
  secure in production; only the SHA-256 hash is stored in `carts.guest_token_hash`. Authenticated cart access
  merges the guest cart into the user cart, then clears the guest cookie/token.
- Carts are limited to 10 units per line and 50 distinct products. Pricing is tax-inclusive: shipping is free at
  `200000` paise subtotal, otherwise `9900` paise; `total = subtotal + shipping`.
- Checkout reserves stock atomically, snapshots item title/brand/image/price and the delivery address, writes status
  history, and clears cart items in one transaction. Optional `itemIds` limits the order to selected bag lines and
  clears only those lines; the remaining bag stays. With Razorpay enabled the order starts as `pending_payment`
  with a `payment_expires_at` hold (default 15 minutes); with the stub driver it starts as `placed`. Order numbers
  are `SH-` + the first 10 hex characters of a UUID v7.
- Payment attempts live in `payments` (`created|authorized|captured|failed|expired|refunded`), refunds in `refunds`,
  and webhook deliveries in `payment_webhook_events`. Razorpay signature verification uses the stored provider order
  id and validates amount/currency; capture is attempted for authorized payments.
- Expired unpaid orders are cancelled by a 60-second reaper, which expires attempts, restores stock and restores the
  saved cart. Customer cancellation behaves the same for unpaid orders and calls Razorpay full refunds for paid orders.
  Late captures on already-cancelled orders are auto-refunded.

Reviews & returns rules:

- Reviews are tied to a delivered purchase and limited to one review per product/customer. The public list returns
  `summary`, paginated `items`, `meta`, and `viewer` flags (`canReview`, `hasPurchased`, `hasReviewed`, `reviewId`).
- Helpful votes are unique per customer (`-1|0|1`) and self-voting is blocked. Seller/admin responses expose author
  email; public responses do not.
- Return requests are post-delivery, one per order item, full-line only, and bounded by the seller's
  `return_window_days`. Sellers and admins approve/decline with a note, then refund approved returns.
- A return refund calls the Razorpay refund path for the line amount, writes a `refunds` row, and restores stock.
  Partial refunds leave the order/payment paid; only a full captured-amount refund marks both refunded. A return
  refund does not turn a delivered order into a cancelled order.

## Roadmap

Product-marketplace phases live in `docs/PHASED-ROADMAP.md`. The numbered Phases 0–4 below are historical build phases.

- ✅ **Phase 0 — Foundations (done)**: env validation, `/api/v1`, middleware, utils, infra adapters, logging, MinIO compose + bootstrap, backend tests, frontend `core/`, `layouts/`, environments, interceptors, Tailwind design tokens, storefront shell.
- ✅ **Phase 1 — Catalog slice (done)**: categories/products/images migration, 8-category/40-product seed with MinIO images, public endpoints, search/category/price/featured filters, sort, pagination, SSR home/list/detail, reusable product card.
- ✅ **Phase 2 — Identity (done)**: single `users` + roles, bcrypt auth, JWT access + rotating refresh cookies, profile/address CRUD, seller onboarding, admin seller moderation, customer/seller/admin layouts and guards.
- ✅ **Phase 3 — Cart → checkout → orders (done)**: guest cart cookie + merge on login, cart/checkout UI,
  address selection/creation, atomic stock reservation, order snapshots, order history/detail, total pricing.
- ✅ **Phase 4 — Payments (done, live smoke pending)**: Razorpay Standard Checkout, payment attempts, signature verification, raw/verified/idempotent webhooks, 15-minute payment hold + expiry reaper, retry, cancellation, full refunds, console/SMTP payment emails, frontend checkout + order-detail retry/cancel.
- ✅ **Customer storefront UX slice (done)**: header search/active nav + mobile bottom nav, `/search`, `/wishlist`, product-card quick add/save, product-detail buy now, cart per-item buy now, partial checkout via `itemIds`, account sidebar/profile edit, and scroll restoration.
- ✅ **Seller product tools slice (done)**: `products.seller_id`, approved-seller product list/create/edit, stock updates, presigned MinIO image uploads, draft/active publishing, archive/restore, and automatic archiving when an admin rejects a seller.
- ✅ **Seller operations slice (done)**: persistent seller sidebar/mobile drawer, dashboard order/refund summary, seller orders with fulfilment transitions, pre-shipment refunds, payment/refund visibility, and store settings.
- ✅ **Reviews & returns slice (done)**: purchase-gated reviews/ratings with votes and seller replies, customer return requests after delivery, seller approve/decline/refund with stock restoration and partial-safe payment state, seller-owned review/return handling, and shared confirm/reason modals.
- ✅ **Marketplace Phase 1 — notification/admin/analytics foundation (done)**: unread-since-last-visit seller badges, seller-style admin shell + dashboard, seller moderation split to `/admin/sellers`, first-party traffic analytics, and admin dashboard aggregation.
- ✅ **Admin storefront merchandising slice (done)**: public homepage config API, admin hero/section editor, category CRUD/order/visibility, featured-product curation, and a config-driven storefront home; retired admin review/return oversight.
- **Marketplace Phase 2 — commission truth + admin operations (not started)**: commission snapshots, admin customer/order/payment/refund/settings/audit surfaces, and platform/mixed-order fulfilment.
- **Marketplace Phase 3 — marketplace connectivity and polish (not started)**: public seller stores, seller attribution, and remaining customer/seller/admin navigation gaps.
- **Infra hardening (deferred)**: queue, observability, rate limits, production storage.

## Design system — ShopHub

- Stitch project: **Editorial commerce** — `projects/13734692878847197533`
- Design system: **ShopHub — Design System** — `assets/canvas_node_node_6021318412430939820`
- Extracted artifacts:
  - `docs/design/shophub-design-system.md` (full design MD: colors, typography, spacing, shapes, motion, voice)
  - `docs/design/shophub-tokens.json` (machine-readable tokens + component index)

Summary:

- Fonts: **Newsreader** (editorial display), **Manrope** (UI/body), **Source Code Pro** (SKU/order refs).
- Icons: **Material Symbols Outlined** only.
- Palette: warm canvas `#F6F4EE`, white surface `#FFFFFF`, deep forest `#173F35`, deep-forest hover `#245647`, terracotta `#D96545`, citrus `#DCEB78`, primary text `#202521`, secondary text `#68716B`, subtle border `#E7E4DB`.
- Shape: buttons/inputs 10px (`rounded-control`), cards 12px (`rounded-card`), panels 16px (`rounded-panel`), chips 6px (`rounded-chip`).
- Layout: desktop-first, 1440px max, 12-col grid, 8px spacing rhythm, 64/96px section gaps.
- Depth: hairline borders over shadows; whisper shadow only for floating layers.
- Motion: 150ms state, 260/180ms surfaces, 350ms image hover; honor reduced motion.
- Voice: warm, concise; use **Bag**, **Saved**, **Explore**, **Out of stock**; INR with Indian grouping (`₹14,900`), `tabular-nums`.
- Tokens are mapped into **Tailwind v4** `@theme` in `src/styles.css` and used by the storefront shell, home, and catalog pages.
- Stitch screens were intentionally **not** used; only the design system was imported. Components exist in the manifest (accordion, badge, breadcrumb, button, card, chip, drawer, input, modal, nav, pagination, select, skeleton, tabs, toast, typography) and can be re-fetched when needed.

## Current repo state

- Backend: Phases 1–4 plus the customer, seller product/operations, reviews/returns, Marketplace Phase 1, and admin
  storefront merchandising slices complete. `example`, `catalog`, `homepage`, `auth`, `users`, `sellers`,
  `seller-products`, `seller-orders`, `reviews`, `returns`, `seller-notifications`, `analytics`, `admin`, `cart`,
  `orders`, and `payments` use the
  layered/validated pattern. The marketplace seed creates 8 departments, 169 products / 599 uploaded images,
  8 sellers, 20 customers, 120 orders and the related payment/refund/return/review/analytics/homepage data.
  124 vitest + supertest tests pass.
- Frontend: Phases 1–4 plus the customer, seller, reviews/returns, Marketplace Phase 1, and admin merchandising
  slices complete. Home,
  `/shop`, `/search`, `/wishlist`, and `/product/:slug` are implemented; cart, checkout, orders, login/register,
  account profile + addresses, seller apply/dashboard + inventory/order summaries, product tools, seller
  orders/returns/reviews/payments/refunds/settings, admin dashboard + seller moderation + homepage/category (uploaded
  imagery)/featured product controls, and
  browser-only first-party analytics are client-rendered with guards. Checkout opens Razorpay Standard Checkout;
  order detail supports retry/cancel and return requests. Production build succeeds; 30 vitest tests pass.
- Compose: Postgres + MinIO + backend. Backend auto-runs migrations, storage bootstrap, then hot-reload dev server.
  Seed with `npm run seed` inside `Backend/`; root `products/` is mounted read-only at `/products` in Compose.
- MinIO verified for presigned upload, public read, CORS preflight, delete, and seeded catalog images.
- Phase 2 verified through the UI (apply → admin approve → seller dashboard/store edit → refreshed seller
  header/account CTA) and API smoke tests.
- Phase 3 verified through the UI: guest add-to-bag → sign in at checkout → cart merge → address selection →
  order placement → confirmation/history/detail, plus inline address creation for a new customer; API smoke
  verified stock decrement and cart clearing. Test orders/users were cleaned up and stock restored.
- Phase 4 backend verified against Razorpay test mode: order creation returned a real provider order, retry created a
  new provider order, a signed `payment.failed` webhook was accepted once and deduplicated on replay, cancellation
  restored stock/cart, and test rows were cleaned up. Real card capture/refund and the Razorpay dashboard were
  verified with test mode. Public webhook delivery still needs a live smoke test through zrok.
- Customer UX slice verified in the browser: guest buy-now → sign in → buy-now checkout, wishlist persistence,
  `/search`, mobile bottom nav, cart per-item buy-now, and account profile edit. Partial checkout was also verified
  through the API: ordering one of two bag lines left the other line saved, and cancellation restored the ordered line.
- Seller product tools verified in the browser: approved seller create with presigned MinIO image upload, public
  product visibility, stock edit, archive removing it from the public catalog, and restore-to-draft. API smoke tests
  also covered archive/restore; test products and uploaded objects were cleaned up.
- Seller dashboard verified with mixed test data: live/draft/archived counts, active stock units, out-of-stock and
  low-stock alerts, urgent-product rows, and `?status=active|archived` deep links into the product list. The empty
  state also renders cleanly; all test products were removed afterward.
- Seller operations verified end-to-end on 2026-12-10: settings save, 4-image product create with cover upload,
  persistent sidebar/mobile drawer, dashboard summaries, paid Razorpay test order visibility, `placed → confirmed`
  fulfilment transition, full pre-shipment refund, and payment/refund visibility. The refund restored product stock.
- Reviews and returns verified on 2026-12-10: delivered-order review create, public rating summary, seller reply,
  customer return request, seller approve, seller refund via Razorpay test mode, and stock restore. Admin review/return
  oversight was later retired; sellers own those queues.
- Marketplace Phase 1 verified on 2026-12-10: the seller sidebar showed unread order badges, cleared on entering
  `/seller/orders`, and reappeared when activity was newer than the last visit; `/admin` rendered KPIs, traffic,
  daily bars, top products, and storefront controls; storefront navigation created a new analytics visitor/session
  and incremented page views/logins in the dashboard. Phase 1 migrations applied successfully.
- Admin storefront merchandising verified on 2026-12-10: `/admin/homepage` loaded and saved hero/section config,
  drag-dropped a hero upload to the public `homepage/` prefix, persisted `hero.imageKey`, rendered it publicly, and
  removed it again; `/admin/categories` listed categories with editable order/visibility and drag-dropped presigned
  images through MinIO; `/admin/products` searched the catalog, toggled an active product's featured state, and
  restored it; the public homepage rendered the saved hero and sections from `GET /homepage`; seller pages still
  rendered after the admin/seller feature-folder restructure. Backend `124` tests, frontend `30` tests, and the
  production build pass.

## Known gotchas

- Root is a single git repo and tracks `frontend/`; there is no nested `frontend/.git`. Commit frontend changes from the repo root.
- Root `.gitignore` uses `/products/` (leading slash) so only the root seed-image directory is ignored; nested
  `modules/*/products/` feature folders stay tracked.
- Compose env overrides `Backend/.env`; `DATABASE_URL` wins over `PG*`.
- Refresh cookies are `SameSite=Lax`, so use the frontend origin configured in `CORS_ORIGIN` (`http://localhost:4200`).
  Visiting via `127.0.0.1:4200` is cross-site to `localhost:3000`; configure both origins if testing that way.
- Angular SSR `security.allowedHosts` in `frontend/angular.json` allows `localhost` and `127.0.0.1` so both dev hosts
  can render; restart `ng serve` after changing it.
- `node_modules` in the backend container is an anonymous volume. `scripts/docker-start.sh` compares `package-lock.json` hash and runs `npm ci` when needed, so dependency changes apply on container restart.
- Migrations are immutable once applied; add new ones instead of editing old ones.
- Presigned URLs need the browser-reachable public endpoint; MinIO browser uploads need `MINIO_API_CORS_ALLOW_ORIGIN` (the S3 CORS API is not implemented).
- Refresh cookies are scoped to `/api/v1/auth`; frontend requests that need auth use `withCredentials`, and the refresh-and-retry interceptor must skip auth URLs to avoid loops.
- The guest cart cookie is separate from auth, scoped to `/api/v1`, also uses `withCredentials`, and is merged into the user cart on authenticated cart access. API clients must not rely on it for checkout alone; the order service re-merges it inside the checkout transaction.
- Checkout runs in one DB transaction that locks the cart, verifies stock, decrements inventory, snapshots order rows, and clears items. Never move stock changes outside it, or concurrent checkouts can oversell.
- Partial checkout uses optional cart-line `itemIds`; only those lines are ordered/cleared. Buy now derives them on
  the frontend from `?buy=<productId>` so a guest cart line survives sign-in/merge.
- Saved pieces are browser-local (`shophub_wishlist`) and not synced to the account; clearing site storage clears them.
- Registration verifies the email through a one-time link, but account email edits still apply immediately through
  `PATCH /users/me`; there is no re-verification flow on email change yet.
- Auth is attached only to `environment.apiUrl` requests so the bearer token is not sent to presigned MinIO PUT URLs.
- Seller product writes require an approved seller; admin rejection/suspension archives that seller's products. Archived
  products are read-only until restored to draft, after which they can be edited and reactivated.
- Existing seeded catalog products have `seller_id = NULL` (platform-owned); only seller-created products are scoped to
  a store.
- Order history is customer-owned only; there is no admin order-management UI yet. Admin no longer exposes
  review/return oversight; sellers own those queues, and admin focuses on storefront merchandising.
- Reviews are one per product/customer and require a delivered purchase; moderation changes `status`, never deletes.
  Helpful votes are unique per customer and self-voting is blocked.
- Returns are one-per-order-item, full-line, and post-delivery only. They are not order cancellations: refunding a
  return restores stock and updates the payment only when the captured amount is fully refunded.
- `PAYMENT_DRIVER=razorpay` requires `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; the
  webhook secret is generated locally and must match the Razorpay dashboard. Use zrok for a public webhook URL
  (Razorpay blacklists common tunnel domains). Settlement is platform-only; Razorpay Route is deferred.
- The webhook route is mounted before `express.json` so it can verify the HMAC against the raw body; keep that order.
- Docker compose forwards payment/SMTP vars from root `.env`, while local backend runs read `Backend/.env`. Empty
  compose values still override, so configure real values in root `.env` for Docker and `Backend/.env` locally.
- `MAIL_DRIVER=console` is the local default and `QUEUE_DRIVER=memory` is the backend default; Compose sets
  `QUEUE_DRIVER=rabbitmq`. `MAIL_DRIVER=smtp` requires `SMTP_HOST` plus provider credentials; Yopmail can receive but
  cannot send. Emails are queued and fire-and-forget, never blocking the auth/order transaction. Restart the backend
  after changing mail/queue env so the worker reconnects.
- Email verification links verify the token's account, not the browser session. The frontend therefore asks the user to
  sign in (or switch accounts) instead of treating a successful verification as a login. Tokens are SHA-256 hashed,
  single-use, and expire after `EMAIL_VERIFICATION_TTL_MINUTES` / `PASSWORD_RESET_TTL_MINUTES`.
- The RabbitMQ adapter retries the broker every 5 seconds and re-binds the email consumer after a restart; normal
  queue shutdown is quiet. Open Yopmail inboxes directly with `https://yopmail.com/en/?mohan-sh@yopmail.com`.
- The payment reaper runs every 60 seconds only when `PAYMENT_DRIVER=razorpay`. It restores the cart for unpaid
  expiries/cancellations but not for paid refunds.
- The frontend only attempts session restore when the `shophub_has_session` localStorage hint exists; guests therefore avoid a noisy 401 on boot. Stale hints clear on failed refresh.
- Auth/protected routes are `RenderMode.Client`; SSR cannot read the browser session. The storefront header gates auth UI until hydration to avoid mismatches, and the auth initializer is browser-only.
- First-party analytics is browser-only, uses `keepalive` batch posts, and skips `/admin` + `/seller`; keep the tracker and admin aggregation paths in sync when adding customer routes.
- The marketplace seed is deterministic with `SEED_RANDOM_SEED`, uses `SEED_PASSWORD` (default `Password123!`), and refuses production; it is destructive because it truncates all mutable tables before inserting admin and the demo marketplace.
- Dynamic SSR routes must not stay `RenderMode.Prerender`; use `Server`/`Client` for DB-backed pages.
- `zod` strips unknown keys by default; use `.strict()` when a payload must be closed.
- `npm run seed` truncates users, catalog, carts, orders, payments, refunds, returns, reviews, analytics and homepage settings before reseeding. Run it only against a disposable development database.
- Marketplace seed image keys are deterministic; reseeding reuses the same URLs. It prunes stale objects under the public
  `products/`, `categories/`, and `homepage/` prefixes after upload, but leaves unrelated private objects alone.
- Product grid images use native lazy loading; below-the-fold images stay blank until scroll in screenshots.
- SSR calls the absolute `environment.apiUrl` (`http://localhost:3000/api/v1`) from Node; keep the backend reachable while running `ng serve`/`npm run build` with SSR.
