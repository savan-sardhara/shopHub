# Shop-Hub — Architecture & Decisions

> Status: **Phase 4 (Razorpay payments, webhooks, refunds, email) implemented on 2026-12-09.** Backend integration verified; real card checkout + public webhook tunnel still need a live smoke test.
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
| `catalog` (`categories`, `products`, `product_images`) | public read-only catalog; seller/admin writes later                 | Implemented (public read)                 |
| `cart`                                                 | guest + user carts, cart items, merge on login                      | Implemented                               |
| `orders`                                               | checkout, payment orchestration, order lifecycle, status history    | Implemented                               |
| `payments`                                             | Razorpay integration via adapter, webhooks, refunds                 | Implemented                               |
| `reviews`                                              | product ratings/reviews                                             | Phase 5                                   |
| `admin`                                                | seller moderation now; users/orders/reports later                   | Implemented (seller moderation)           |
| `uploads`                                              | presigned upload URL issuance                                       | Phase 5 (needs seller/admin auth)         |
| `notifications`                                        | email via mailer adapter (console/SMTP), domain events              | Implemented (payment emails)              |

Shared infrastructure implemented in Phase 0:

- `src/config/env.js` — dotenv + zod validation, typed config object, production secret checks.
- `src/config/db.js` — `pg` pool, `query`, `withTransaction`, `ping`.
- `src/middleware/` — `auth`, `authorize`, `validate`, `rateLimit`, `requestId`, `errorHandler`.
- `src/utils/` — `ApiError`, `asyncHandler`, `response`, `pagination`, `money`, `slug`, `id`, `tokens`.
- `src/infra/` — `storage` (S3 + presigning + bootstrap), `mailer` (console/SMTP), `queue` (memory), `payments` (Razorpay/stub).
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
  core/       auth state, interceptors, guards, identity + catalog + cart/order models
  shared/     dumb UI (price pipe, product-card)
  layouts/    storefront, seller, admin shells
  modules/
    home/       live categories + featured products (home.ts|html|css, home.routes.ts)
    catalog/    shop listing + product detail (catalog.ts, product-detail.ts,
                catalog.service.ts, catalog.routes.ts)
    cart/       bag + checkout (cart.*, checkout/, cart.service.ts, cart.routes.ts)
    orders/     order history + detail (orders.*, order-detail.*, orders.service.ts,
                order-status.ts, orders.routes.ts)
    auth/       login + register (auth.routes.ts)
    account/    profile + address CRUD (account.*, account.service.ts, account.routes.ts)
    seller/     seller application + dashboard (seller-apply.*, seller-dashboard.*,
                seller.service.ts, seller.routes.ts)
    admin/      seller moderation queue (admin.*, admin.service.ts, admin.routes.ts)
```

Implemented:

- `src/environments/environment.ts` + `environment.production.ts` with `apiUrl`; production file replacement wired in `angular.json`.
- `src/styles.css` — Tailwind v4 `@theme` tokens for ShopHub colors, fonts, radii, spacing; base typography.
- `src/index.html` — ShopHub title/meta, Google Fonts (Newsreader, Manrope, Source Code Pro) and Material Symbols Outlined.
- `core/auth/auth.service.ts` — signal-based session state, login/register/logout, single-flight refresh, persisted `localStorage` session hint, role home routing.
- `core/auth/auth.interceptor.ts` — adds `Authorization: Bearer` and refreshes/retries once on 401 (skips auth endpoints).
- `core/http/error.interceptor.ts` — coordinates 401 clearing without wiping sessions on failed login/register.
- `core/guards/auth.guard.ts`, `role.guard.ts`, `guest.guard.ts` — functional guards with `returnUrl` handling.
- `core/models/catalog.models.ts` + `core/models/identity.models.ts` — API types mirrored from the backend.
- `core/models/cart.models.ts` + `core/models/order.models.ts` — cart, order, address snapshot, and status types.
- `shared/ui/price.pipe.ts` — paise → INR (`₹14,999`) formatting.
- `shared/ui/product-card/` — reusable catalog card (image, price, discount, sold-out).
- `layouts/storefront-layout/` — header/nav/footer; SSR-safe hydrated account state, live bag count, seller/admin links.
- `layouts/seller-layout/`, `layouts/admin-layout/` — protected console shells.
- `modules/home/` — live categories + featured products; loading/error/empty states.
- `modules/catalog/` — `/shop` listing (category chips, search, price range, featured toggle, sort,
  pagination) and `/product/:slug` detail (gallery, attributes, stock, quantity, add-to-bag, related products).
- `modules/cart/` — public `/cart` with quantity/removal, unavailable-item handling, shipping progress and totals;
  guarded `/checkout` with address selection, inline address creation, order summary and checkout.
- `modules/orders/` — guarded `/orders` history with pagination and `/orders/:id` detail with address snapshot,
  items, totals, payment state and status timeline.
- `modules/auth/`, `modules/account/`, `modules/seller/`, `modules/admin/` — login/register, profile + addresses,
  seller apply/status/dashboard, and admin approve/reject moderation.
- Root `app.routes.ts` — lazy-loads features; storefront routes first, then guarded checkout/orders, `/seller/apply`,
  top-level `/seller` + `/admin` guarded layouts, and a global wildcard last.
- `app.routes.server.ts` — public catalog/home/detail use `RenderMode.Server`; cart/checkout/orders and auth/account/
  seller/admin use `RenderMode.Client` (browser session/cookie state).
- `app.config.ts` — `provideHttpClient(withFetch(), withInterceptors([...]))` and a browser-only auth
  initializer that restores the session before bootstrap when a session hint exists.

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
- `npm run seed:catalog` uploads generated editorial SVG posters to deterministic keys
  (`categories/seed/<slug>.svg`, `products/seed/<slug>-<n>.svg`) and inserts 8 categories + 40 products
  (2 images each) with staggered `created_at`; it refuses production.
- `npm run seed:users` upserts deterministic identity demo accounts (`admin`, approved `seller`, `pending`,
  `rejected`, `customer`) with password `Password123!` when `SEED_PASSWORD` is unset. `npm run seed` runs
  catalog + users together and is destructive for catalog data.

## API conventions

- Versioned base: `/api/v1` (example reference: `/api/v1/examples`).
- Success: `{ "success": true, "data": ... }`; lists add `meta: { page, limit, total, totalPages }`.
- Error: `{ "success": false, "error": { "message": "...", "details"?: ..., "requestId"?: "..." } }`.
- Validation errors come from `validation.js` (zod) via `validate` middleware → 400 with an `issues`-style `details` array.
- `X-Request-Id` is accepted/generated and echoed on responses; `error.requestId` matches it.
- Catalog is **read-only public**; writes and presigned uploads remain Phase 5 admin/seller tooling.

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
- Catalog writes still require seller/admin tooling; presigned upload issuance is deferred to Phase 5.

Identity endpoints:

| Method       | Path                             | Notes                                             |
| ------------ | -------------------------------- | ------------------------------------------------- |
| POST         | `/api/v1/auth/register`          | customer only; sets access + refresh cookies      |
| POST         | `/api/v1/auth/login`             | email/password; rate-limited; sets cookies        |
| POST         | `/api/v1/auth/refresh`           | rotates refresh token, revokes the old hash       |
| POST         | `/api/v1/auth/logout`            | revokes current refresh token, clears cookie      |
| GET          | `/api/v1/auth/me`                | current user + seller profile                     |
| GET/PATCH    | `/api/v1/users/me`               | profile read/update (name, phone, avatar)         |
| GET/POST     | `/api/v1/users/me/addresses`     | list/create shipping addresses                    |
| PATCH/DELETE | `/api/v1/users/me/addresses/:id` | update/delete owned address                       |
| POST         | `/api/v1/sellers/apply`          | apply or re-apply; creates/updates seller profile |
| GET/PATCH    | `/api/v1/sellers/me`             | seller store profile (approved sellers)           |
| GET          | `/api/v1/admin/sellers`          | moderation list (`status`, `page`, `limit`)       |
| PATCH        | `/api/v1/admin/sellers/:id`      | approve/reject; rejection reason required         |

- Passwords use bcrypt. Access/refresh JWTs carry explicit `type` claims; refresh tokens are stored as
  SHA-256 hashes and rotated atomically. Refresh cookie is httpOnly/`SameSite=Lax`/secure in production at
  `config.auth.refreshCookiePath` (`/api/v1/auth`).
- Roles are `customer|seller|admin`; approved sellers get role `seller`; rejection demotes to `customer`.
  Admin seller moderation is implemented; broader admin operations remain Phase 5.

Cart, order & payment endpoints:

| Method | Path                          | Notes                                                                                  |
| ------ | ----------------------------- | -------------------------------------------------------------------------------------- |
| GET    | `/api/v1/cart`                | guest or authenticated cart; merges guest cart on auth access                          |
| DELETE | `/api/v1/cart`                | clear the cart                                                                         |
| POST   | `/api/v1/cart/items`          | add `{ productId, quantity? }`; stock and max-quantity guarded                         |
| PATCH  | `/api/v1/cart/items/:id`      | update quantity                                                                        |
| DELETE | `/api/v1/cart/items/:id`      | remove item                                                                            |
| GET    | `/api/v1/orders`              | authenticated order history with `page`/`limit` and `meta`                             |
| POST   | `/api/v1/orders`              | checkout `{ addressId }`; reserves stock, snapshots order, returns `{ order, payment? }` |
| GET    | `/api/v1/orders/:id`          | owned order with items, address, totals and status history                             |
| POST   | `/api/v1/orders/:id/payments` | create/retry a Razorpay payment session                                                |
| POST   | `/api/v1/orders/:id/cancel`   | cancel unpaid order or full-refund a paid order                                        |
| POST   | `/api/v1/payments/verify`     | verify `razorpayOrderId`/`razorpayPaymentId`/`razorpaySignature` and mark paid          |
| POST   | `/api/v1/payments/webhook`    | raw-body Razorpay webhook; HMAC verified + idempotent                                  |

- Guest carts use an httpOnly `shophub_cart` token cookie scoped to `/api/v1`, `SameSite=Lax`, 30-day expiry,
  secure in production; only the SHA-256 hash is stored in `carts.guest_token_hash`. Authenticated cart access
  merges the guest cart into the user cart, then clears the guest cookie/token.
- Carts are limited to 10 units per line and 50 distinct products. Pricing is tax-inclusive: shipping is free at
  `200000` paise subtotal, otherwise `9900` paise; `total = subtotal + shipping`.
- Checkout reserves stock atomically, snapshots item title/brand/image/price and the delivery address, writes status
  history, and clears cart items in one transaction. With Razorpay enabled the order starts as `pending_payment`
  with a `payment_expires_at` hold (default 15 minutes); with the stub driver it starts as `placed`. Order numbers
  are `SH-` + the first 10 hex characters of a UUID v7.
- Payment attempts live in `payments` (`created|authorized|captured|failed|expired|refunded`), refunds in `refunds`,
  and webhook deliveries in `payment_webhook_events`. Razorpay signature verification uses the stored provider order
  id and validates amount/currency; capture is attempted for authorized payments.
- Expired unpaid orders are cancelled by a 60-second reaper, which expires attempts, restores stock and restores the
  saved cart. Customer cancellation behaves the same for unpaid orders and calls Razorpay full refunds for paid orders.
  Late captures on already-cancelled orders are auto-refunded.

## Roadmap

- ✅ **Phase 0 — Foundations (done)**: env validation, `/api/v1`, middleware, utils, infra adapters, logging, MinIO compose + bootstrap, backend tests, frontend `core/`, `layouts/`, environments, interceptors, Tailwind design tokens, storefront shell.
- ✅ **Phase 1 — Catalog slice (done)**: categories/products/images migration, 8-category/40-product seed with MinIO images, public endpoints, search/category/price/featured filters, sort, pagination, SSR home/list/detail, reusable product card.
- ✅ **Phase 2 — Identity (done)**: single `users` + roles, bcrypt auth, JWT access + rotating refresh cookies, profile/address CRUD, seller onboarding, admin seller moderation, customer/seller/admin layouts and guards.
- ✅ **Phase 3 — Cart → checkout → orders (done)**: guest cart cookie + merge on login, cart/checkout UI,
  address selection/creation, atomic stock reservation, order snapshots, order history/detail, total pricing.
- ✅ **Phase 4 — Payments (done, live smoke pending)**: Razorpay Standard Checkout, payment attempts, signature verification, raw/verified/idempotent webhooks, 15-minute payment hold + expiry reaper, retry, cancellation, full refunds, console/SMTP payment emails, frontend checkout + order-detail retry/cancel.
- **Phase 5 — Seller center + admin operations, reviews, search/filters.**
- **Phase 6 — Infra hardening**: queue, observability, rate limits, production storage.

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

- Backend: Phases 1–4 complete. `example`, `catalog`, `auth`, `users`, `sellers`, `admin`, `cart`, `orders`, and
  `payments` use the layered/validated pattern. 8 categories and 40 products seeded into Postgres with generated SVG
  images in MinIO. Identity migration plus 5 deterministic demo users and 3 seller profiles are seeded. 64 vitest +
  supertest tests pass.
- Frontend: Phases 1–4 complete. Home, `/shop`, and `/product/:slug` SSR from the API; cart, checkout, orders,
  login/register, account profile + addresses, seller apply/dashboard, and admin seller moderation are
  client-rendered with guards. Checkout opens Razorpay Standard Checkout and order detail supports retry/cancel.
  Production build succeeds; 22 vitest tests pass.
- Compose: Postgres + MinIO + backend. Backend auto-runs migrations, storage bootstrap, then hot-reload dev server.
  Seed with `npm run seed` inside `Backend/`.
- MinIO verified for presigned upload, public read, CORS preflight, delete, and seeded catalog images.
- Phase 2 verified through the UI (apply → admin approve → seller dashboard/store edit → refreshed seller
  header/account CTA) and API smoke tests.
- Phase 3 verified through the UI: guest add-to-bag → sign in at checkout → cart merge → address selection →
  order placement → confirmation/history/detail, plus inline address creation for a new customer; API smoke
  verified stock decrement and cart clearing. Test orders/users were cleaned up and stock restored.
- Phase 4 backend verified against Razorpay test mode: order creation returned a real provider order, retry created a
  new provider order, a signed `payment.failed` webhook was accepted once and deduplicated on replay, cancellation
  restored stock/cart, and test rows were cleaned up. Full card capture + public webhook delivery still need a live
  smoke test through Razorpay Checkout and zrok.

## Known gotchas

- Root is a git repo with no commits; `frontend/` is a separate nested git repo — commit it from inside `frontend/`.
- Compose env overrides `Backend/.env`; `DATABASE_URL` wins over `PG*`.
- `node_modules` in the backend container is an anonymous volume. `scripts/docker-start.sh` compares `package-lock.json` hash and runs `npm ci` when needed, so dependency changes apply on container restart.
- Migrations are immutable once applied; add new ones instead of editing old ones.
- Presigned URLs need the browser-reachable public endpoint; MinIO browser uploads need `MINIO_API_CORS_ALLOW_ORIGIN` (the S3 CORS API is not implemented).
- Refresh cookies are scoped to `/api/v1/auth`; frontend requests that need auth use `withCredentials`, and the refresh-and-retry interceptor must skip auth URLs to avoid loops.
- The guest cart cookie is separate from auth, scoped to `/api/v1`, also uses `withCredentials`, and is merged into the user cart on authenticated cart access. API clients must not rely on it for checkout alone; the order service re-merges it inside the checkout transaction.
- Checkout runs in one DB transaction that locks the cart, verifies stock, decrements inventory, snapshots order rows, and clears items. Never move stock changes outside it, or concurrent checkouts can oversell.
- Order history is customer-owned only; there is no admin order-management UI yet.
- `PAYMENT_DRIVER=razorpay` requires `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; the
  webhook secret is generated locally and must match the Razorpay dashboard. Use zrok for a public webhook URL
  (Razorpay blacklists common tunnel domains). Settlement is platform-only; Razorpay Route is deferred.
- The webhook route is mounted before `express.json` so it can verify the HMAC against the raw body; keep that order.
- Docker compose forwards payment/SMTP vars from root `.env`, while local backend runs read `Backend/.env`. Empty
  compose values still override, so configure real values in root `.env` for Docker and `Backend/.env` locally.
- `MAIL_DRIVER=console` is the default. `MAIL_DRIVER=smtp` requires `SMTP_HOST` plus provider credentials; Yopmail
  can receive but cannot send. Payment emails are fire-and-forget and never block the order transaction.
- The payment reaper runs every 60 seconds only when `PAYMENT_DRIVER=razorpay`. It restores the cart for unpaid
  expiries/cancellations but not for paid refunds.
- The frontend only attempts session restore when the `shophub_has_session` localStorage hint exists; guests therefore avoid a noisy 401 on boot. Stale hints clear on failed refresh.
- Auth/protected routes are `RenderMode.Client`; SSR cannot read the browser session. The storefront header gates auth UI until hydration to avoid mismatches, and the auth initializer is browser-only.
- Seed users are deterministic and `npm run seed:users` upserts them; use `SEED_PASSWORD` in non-dev environments and never run seed scripts in production.
- Dynamic SSR routes must not stay `RenderMode.Prerender`; use `Server`/`Client` for DB-backed pages.
- `zod` strips unknown keys by default; use `.strict()` when a payload must be closed.
- `npm run seed:catalog` **deletes and reinserts** all catalog rows, so run it before demoing, not during live use. It refuses `NODE_ENV=production`.
- Seed image keys are deterministic; replacing a seed image reuses the same URL, so hard-refresh/CDN purges may be needed in real deployments.
- Product grid images use native lazy loading; below-the-fold images stay blank until scroll in screenshots.
- SSR calls the absolute `environment.apiUrl` (`http://localhost:3000/api/v1`) from Node; keep the backend reachable while running `ng serve`/`npm run build` with SSR.
