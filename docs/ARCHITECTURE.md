# Shop-Hub — Architecture & Decisions

> Status: **Phase 1 (catalog slice) implemented and verified on 2026-12-08.** Phase 2 (identity) not started.
> This file is the source of truth for scope and conventions.

## Product goal

An Amazon-like **multi-vendor marketplace** for India (INR): a customer storefront, a seller center, and an admin back office. It must scale to many features (payments, media, queues, email, seller payouts) for years without turning into a bloated codebase.

Core principle: **bounded feature modules + infrastructure adapters**. Features own their domain; external services (MinIO, email, queues, Razorpay) are hidden behind adapters so they can be swapped or deferred without rewriting features.

## Confirmed decisions

| Area | Decision |
| --- | --- |
| Backend | CommonJS modular monolith, Express 5, raw `pg` SQL, `node-pg-migrate` |
| Backend module shape | `routes.js`, `controller.js`, `service.js`, `model.js`, **`validation.js`** (zod) |
| API | Versioned `/api/v1`, envelope `{ success, data, meta? }` / `{ success:false, error }` |
| IDs | **UUID v7** generated in app code (`src/utils/id.js`) |
| Money | **Integer minor units** (paise) + ISO currency column (INR) |
| Auth | JWT **access + refresh** (refresh in httpOnly cookie), roles customer/seller/admin |
| Accounts | Single `users` table + `roles` + `seller_profiles` |
| Cart | Guest cart; authentication required at checkout |
| Admin/seller UI | Same Angular app under `/admin` and `/seller` with separate layouts/guards |
| Product variants | Simple products now; schema designed so variants can be added later |
| Object storage | MinIO via **AWS SDK v3** (`@aws-sdk/client-s3` + `s3-request-presigner`) |
| Bucket layout | Single bucket `shop-hub`, prefixes `products/`, `categories/`, `avatars/`, `seller-docs/`, `orders/` |
| Catalog images | Public-read prefix (direct URL, cache/CDN friendly) |
| Private assets | Presigned GET URLs |
| Uploads | Browser → **presigned PUT** → MinIO (files never stream through the API) |
| Presigned URL TTL | Upload ~10 min, private read ~15 min |
| Frontend | Angular 22 standalone, feature modules, signals, Tailwind CSS v4 |
| Design system | **ShopHub — Editorial Commerce** (from Stitch project "Editorial commerce") |

## Backend module map

| Module | Responsibility | Status |
| --- | --- | --- |
| `example` | Reference CRUD, validates conventions | Implemented |
| `auth` | register/login/refresh/logout, tokens | Phase 2 |
| `users` | profile, addresses | Phase 2 |
| `sellers` | seller profiles, onboarding, store settings | Phase 2/5 |
| `catalog` (`categories`, `products`, `product_images`) | public read-only catalog; seller/admin writes later | Implemented (public read) |
| `cart` | guest + user carts, cart items | Phase 3 |
| `orders` | checkout, order lifecycle, status history | Phase 3 |
| `payments` | Razorpay integration via adapter, webhooks, refunds | Phase 4 |
| `reviews` | product ratings/reviews | Phase 5 |
| `admin` | moderation, users/sellers/orders, reports | Phase 5 |
| `uploads` | presigned upload URL issuance | Phase 5 (needs seller/admin auth) |
| `notifications` | email via mailer adapter, domain events | Phase 4 |

Shared infrastructure implemented in Phase 0:

- `src/config/env.js` — dotenv + zod validation, typed config object, production secret checks.
- `src/config/db.js` — `pg` pool, `query`, `withTransaction`, `ping`.
- `src/middleware/` — `auth`, `authorize`, `validate`, `rateLimit`, `requestId`, `errorHandler`.
- `src/utils/` — `ApiError`, `asyncHandler`, `response`, `pagination`, `money`, `slug`, `id`, `tokens`.
- `src/infra/` — `storage` (S3 + presigning + bootstrap), `mailer` (console), `queue` (memory), `payments` (stub).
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
  core/       auth state, interceptors, guards, shared models + catalog models
  shared/     dumb UI (price pipe, product-card)
  layouts/    storefront shell (account/admin/seller shells later)
  modules/
    home/       live categories + featured products (home.ts|html|css, home.routes.ts)
    catalog/    shop listing + product detail (catalog.ts, product-detail.ts,
                catalog.service.ts, catalog.routes.ts)
    cart/ checkout/ orders/ auth/ account/ admin/ seller/ ... (later)
```

Implemented:

- `src/environments/environment.ts` + `environment.production.ts` with `apiUrl`; production file replacement wired in `angular.json`.
- `src/styles.css` — Tailwind v4 `@theme` tokens for ShopHub colors, fonts, radii, spacing; base typography.
- `src/index.html` — ShopHub title/meta, Google Fonts (Newsreader, Manrope, Source Code Pro) and Material Symbols Outlined.
- `core/auth/auth.service.ts` — signal-based session state (memory only until Phase 2).
- `core/auth/auth.interceptor.ts` — adds `Authorization: Bearer` when a token exists.
- `core/http/error.interceptor.ts` — clears session on 401.
- `core/guards/auth.guard.ts`, `core/guards/role.guard.ts` — functional guards.
- `core/models/catalog.models.ts` — category/product/filter/result types mirrored from the API.
- `shared/ui/price.pipe.ts` — paise → INR (`₹14,999`) formatting.
- `shared/ui/product-card/` — reusable catalog card (image, price, discount, sold-out).
- `layouts/storefront-layout/` — header/nav/footer shell; Explore/New arrivals/Featured/search point at `/shop`.
- `modules/home/` — live categories + featured products; loading/error/empty states.
- `modules/catalog/` — `/shop` listing (category chips, search, price range, featured toggle, sort,
  pagination) and `/product/:slug` detail (gallery, attributes, stock, related products).
- Root `app.routes.ts` — lazy-loads `home` and `catalog` inside the storefront layout.
- `app.routes.server.ts` — all routes use `RenderMode.Server` (DB-backed SSR, no prerender).
- `app.config.ts` — `provideHttpClient(withFetch(), withInterceptors([...]))`.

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
- `npm run seed:catalog` (wrapped by `npm run seed`) uploads generated editorial SVG posters to
  deterministic keys (`categories/seed/<slug>.svg`, `products/seed/<slug>-<n>.svg`), then inserts
  8 categories + 40 products (2 images each) with staggered `created_at`. It refuses to run in production.

## API conventions

- Versioned base: `/api/v1` (example reference: `/api/v1/examples`).
- Success: `{ "success": true, "data": ... }`; lists add `meta: { page, limit, total, totalPages }`.
- Error: `{ "success": false, "error": { "message": "...", "details"?: ..., "requestId"?: "..." } }`.
- Validation errors come from `validation.js` (zod) via `validate` middleware → 400 with an `issues`-style `details` array.
- `X-Request-Id` is accepted/generated and echoed on responses; `error.requestId` matches it.
- Catalog is **read-only public** until auth/admin lands; writes are admin/seller-only later.

Catalog endpoints (all public, no auth):

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/categories` | active categories with `productCount`, ordered by `position` |
| GET | `/api/v1/categories/:slug` | one active category |
| GET | `/api/v1/products` | list + `meta`; filters below |
| GET | `/api/v1/products/:slug` | `{ product, related }` (4 related products) |

- List query: `category` (slug), `q` (title/description ILIKE), `min_price`/`max_price` (INR rupees → paise),
  `sort` (`featured|newest|price_asc|price_desc|name`), `featured` (`true|false`), `page` (default 1),
  `limit` (default 24, max 100).
- Product DTO: integer paise `price`/`compareAtPrice`, `discountPercent`, `inStock`, `stockQuantity`,
  uploaded image URLs, ordered `attributes` (`{label, value}`), category summary, timestamps.
- Catalog writes still require Phase 2 auth; presigned upload issuance is deferred to Phase 5.

## Roadmap

- ✅ **Phase 0 — Foundations (done)**: env validation, `/api/v1`, middleware, utils, infra adapters, logging, MinIO compose + bootstrap, backend tests, frontend `core/`, `layouts/`, environments, interceptors, Tailwind design tokens, storefront shell.
- ✅ **Phase 1 — Catalog slice (done)**: categories/products/images migration, 8-category/40-product seed with MinIO images, public endpoints, search/category/price/featured filters, sort, pagination, SSR home/list/detail, reusable product card.
- **Phase 2 — Identity**: customer auth, roles, seller onboarding, admin moderation.
- **Phase 3 — Cart → checkout → orders** (guest cart, login at checkout).
- **Phase 4 — Payments (Razorpay adapter), order lifecycle, email.**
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

- Backend: Phase 1 complete. `example` + `catalog` modules use the layered/validated pattern. 8 categories and 40 products seeded into Postgres, with generated SVG images in MinIO. Catalog list filters convert rupee query values to paise. 30 vitest + supertest tests pass.
- Frontend: Phase 1 complete. Home, `/shop` listing, and `/product/:slug` detail render from the API with SSR. Production build succeeds; 6 vitest tests pass.
- Compose: Postgres + MinIO + backend. Backend auto-runs migrations, storage bootstrap, then hot-reload dev server. Seed with `npm run seed` inside `Backend/`.
- MinIO verified for presigned upload, public read, CORS preflight, delete, and seeded catalog images.
- Phase 2 has **not** been started.

## Known gotchas

- Root is a git repo with no commits; `frontend/` is a separate nested git repo — commit it from inside `frontend/`.
- Compose env overrides `Backend/.env`; `DATABASE_URL` wins over `PG*`.
- `node_modules` in the backend container is an anonymous volume. `scripts/docker-start.sh` compares `package-lock.json` hash and runs `npm ci` when needed, so dependency changes apply on container restart.
- Migrations are immutable once applied; add new ones instead of editing old ones.
- Presigned URLs need the browser-reachable public endpoint; MinIO browser uploads need `MINIO_API_CORS_ALLOW_ORIGIN` (the S3 CORS API is not implemented).
- Dynamic SSR routes must not stay `RenderMode.Prerender`; use `Server`/`Client` for DB-backed pages.
- `zod` strips unknown keys by default; use `.strict()` when a payload must be closed.
- `npm run seed:catalog` **deletes and reinserts** all catalog rows, so run it before demoing, not during live use. It refuses `NODE_ENV=production`.
- Seed image keys are deterministic; replacing a seed image reuses the same URL, so hard-refresh/CDN purges may be needed in real deployments.
- Product grid images use native lazy loading; below-the-fold images stay blank until scroll in screenshots.
- SSR calls the absolute `environment.apiUrl` (`http://localhost:3000/api/v1`) from Node; keep the backend reachable while running `ng serve`/`npm run build` with SSR.
