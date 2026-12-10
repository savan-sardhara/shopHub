# AGENTS.md

Shop-Hub e-commerce app: Angular 22 SSR frontend + Node backend + Postgres + MinIO, run via Docker Compose.

## Project scope & source of truth

- Goal: Amazon-like **multi-vendor marketplace** for India/INR — customer storefront, seller center, admin back office. Built to scale without bloat via bounded feature modules + infra adapters.
- **Read `docs/ARCHITECTURE.md` first** for the full plan, decisions, roadmap, MinIO/presigning details, and known gotchas.
- **Status: Phases 1–4 plus the customer storefront UX, seller product tools, seller orders/payments/refunds/settings, product reviews/ratings, customer returns with seller-handled partial refunds, seller sidebar badges, and admin review/return oversight implemented on 2026-12-10.** Razorpay test-mode card capture, full cancellation refunds, return refunds, seller fulfilment, and the seller/admin operations UI are verified; a public webhook smoke test is still pending. Next focus is remaining seller/admin polish, storefront seller attribution, richer home/product actions, and production hardening.
- Locked conventions: backend modules include **`validation.js`** (zod, not `schema.js`); API is **`/api/v1`**; **UUID v7** IDs; money as **integer paise** + currency; **JWT access + refresh**; single `users` + roles + `seller_profiles`; guest cart, auth at checkout; one Angular app with `/admin` + `/seller`.
- Object storage: MinIO via **AWS SDK v3**; single bucket `shop-hub` with prefixes; public catalog images; presigned **PUT** uploads + presigned **GET** private assets; use internal `minio:9000` for ops but public `localhost:9000` for signing.
- MinIO CORS uses `MINIO_API_CORS_ALLOW_ORIGIN` — this MinIO build returns 501 for the S3 `PutBucketCors` API.
- Design system: **ShopHub** (Stitch "Editorial commerce", project `13734692878847197533`); artifacts in `docs/design/`. Tokens are mapped into Tailwind v4 `@theme` in `frontend/src/styles.css`.

## Repo layout & git gotchas

- Root is a single git repo and **tracks `frontend/` too**; there is no nested `frontend/.git`. Use `git status` / `git diff` from the repo root and include frontend files in root commits.
- `Backend/` is a **CommonJS modular monolith**: `index.js` (boot) → `app.js` (Express wiring) → `src/routes/index.js` (mounts `/api/v1`) → `src/modules/<name>/{routes,controller,service,model,validation}.js`, plus shared `src/config`, `src/middleware`, `src/utils`, `src/infra`, `src/events`.
- DB migrations live in `Backend/migration/` (timestamped `.cjs`, `node-pg-migrate`, tracked in `pgmigrations`). They are NOT Postgres init scripts.
- `Backend/node_modules` and `Backend/.env` are gitignored; `Backend/.env.example` is the committed template. Root `.env` is for Compose and is also gitignored.

## Commands

Frontend (run inside `frontend/`):

- `npm install`
- `npm start` (`ng serve`) → http://localhost:4200
- `npm run build`
- `npm test` (Vitest via `ng test`) — 27 tests currently
- `npx prettier --write .` — 100 cols, single quotes, Angular HTML parser
- No lint script exists.

Backend (inside `Backend/`):

- `npm run dev` — `nodemon --legacy-watch index.js` (hot reload)
- `npm start` — `node index.js`
- `npm test` — Vitest + Supertest (110 tests, no DB required)
- `npm run migrate:up` / `migrate:down` / `migrate` — run `node-pg-migrate` against `DATABASE_URL`
- `npm run migrate:create <name>` — create a `.cjs` migration in `migration/`
- `npm run storage:bootstrap` — create bucket, apply public policy, wait for MinIO
- `npm run seed` / `seed:catalog` — **destructive** catalog reseed: 8 categories + 40 products + generated SVG images; refuses production
- `npm run seed:users` — upsert deterministic demo users/seller profiles (password `Password123!` unless `SEED_PASSWORD` is set)

Docker (from repo root):

- `docker compose up --build` — Postgres + MinIO + backend; backend runs `scripts/docker-start.sh` (dependency check → `migrate:up` → `storage:bootstrap` → `npm run dev`)
- `docker compose up -d postgres` — DB only (use for local backend `npm run dev`)
- `docker compose up -d minio` — MinIO only; console at http://localhost:9001
- `docker compose down` — stop; `docker compose down -v` wipes `pgdata` + `minio_data`
- Dependency changes: `docker-start.sh` compares the `package-lock.json` hash and runs `npm ci` when needed, so a container restart is enough (no blind rebuild required).
- DB: `localhost:5432`, MinIO: `localhost:9000` (console `9001`), creds from root `.env` (gitignored; `.env.example` committed)
- Backend container listens on `3000`; compose injects `DATABASE_URL`, `PG*`, `S3_*`, `PAYMENT_*`, and `RAZORPAY_*` with container hosts (compose env overrides `Backend/.env`).
- For Docker payments/SMTP, set values in root `.env`; empty `${VAR:-}` compose values also override `Backend/.env`, so local-only values do not reach the container.
- Reseed catalog inside Compose: `docker compose exec backend npm run seed` (destructive; dev only).

## Architecture notes

- Frontend: Angular 22 standalone components, SSR via Express (`src/server.ts`), Tailwind v4 through PostCSS (`@import 'tailwindcss'` + `@theme` in `src/styles.css`). Put global styles only in `src/styles.css`.
- Public home/shop/detail use `RenderMode.Server` in `src/app/app.routes.server.ts`; cart/checkout/orders, wishlist, login/register/account/seller/admin use `RenderMode.Client` because they read browser session/cookie state.
- Frontend is **not** containerized — run `ng serve` locally against the dockerized backend.
- Frontend is **feature-based**: `src/app/modules/<feature>/` holds `<feature>.ts|.html|.css`, `<feature>.service.ts` (`providedIn: 'root'`), and `<feature>.routes.ts`. Root `app.routes.ts` wraps storefront features in `StorefrontLayout` and lazy-loads via `loadChildren`; `/seller/apply` sits in the storefront, while `/seller` and `/admin` are top-level guarded layouts; wildcard is last.
- Frontend now also has `src/app/core/` (auth state, interceptors, guards, identity + catalog + cart/order/payment + seller-product/order + review/return models, pricing utils, local wishlist, Razorpay checkout service), `src/app/shared/ui/` (price pipe, product card with quick add/save, global confirm/reason dialog), and `src/app/layouts/{storefront,account,seller,admin}-layout/`.
- `layouts/account-layout/` is the shared customer account shell for `/account`, `/orders`, and `/wishlist`; it keeps the section nav visible and marks Overview/Orders/Saved/Addresses/Profile active from the current URL/fragment. `/wishlist` remains public, so guests get the saved page without the account nav.
- Identity frontend: `modules/auth/` login/register; `modules/account/` overview + editable profile (name/email/phone) + address CRUD; `modules/seller/` apply/status/dashboard (product, order and refund summaries) + product list/create/edit (`seller-products.*`, `seller-product-form.*`) with 4-image cover-first presigned upload, archive, restore-to-draft, and status deep links (`?status=active|draft|archived`), plus seller orders (`seller-orders.*`, `seller-order-detail.*`), returns (`seller-returns.*`), reviews (`seller-reviews.*`), payments (`seller-payments.*`), refunds (`seller-refunds.*`), and store settings (`seller-settings.*`); `modules/admin/` seller moderation plus review and return oversight (`admin-reviews.*`, `admin-returns.*`). Seller notifications (`seller-notifications.service.ts`) drive sidebar badges for new orders, unanswered reviews, and pending returns. Auth state uses signals + a `localStorage` session hint; refresh is single-flight and the interceptor retries once. Session restore is skipped unless `shophub_has_session` exists, and the storefront header waits for hydration before showing auth UI. The auth interceptor attaches the bearer token only to `environment.apiUrl` requests so presigned MinIO uploads stay unsigned.
- Catalog frontend: `modules/catalog/catalog.*` is `/shop` (horizontal mobile filters, search, price range, featured toggle, sort, pagination); `product-detail.*` is `/product/:slug` (gallery, attributes, quantity, add-to-bag, buy now, save, rating summary, paginated reviews/votes, review form, related); `modules/search/` is `/search`; `modules/wishlist/` is `/wishlist`. Wishlist state lives in `core/wishlist/wishlist.service.ts` (`shophub_wishlist`, local-only).
- Cart/order/payment frontend: `modules/cart/cart.*` is public `/cart` with compact mobile rows and per-item buy now; `modules/cart/checkout/` is guarded `/checkout` with address selection, inline address creation, Razorpay Standard Checkout, and `?buy=<productId>` partial checkout; `modules/orders/` serves guarded `/orders` + `/orders/:id` with retry-payment, reason-capturing cancellation/refund, return requests, and return/refund status. `modules/reviews/` holds the shared review API client and embedded product-review UI; `modules/returns/` holds the shared returns API client. `core/payments/razorpay-checkout.service.ts` lazy-loads Checkout.js and wraps modal success/failure/dismiss. `cart.service.ts` holds signal cart state with a queued refresh so a login-time refresh is not lost during the initial GET; the storefront header loads the cart after hydration and refreshes on auth changes.
- Storefront shell: desktop header search + active nav, wishlist count, account avatar; fixed mobile bottom nav Home/Explore/Search/Bag/Profile. `app.config.ts` uses `withInMemoryScrolling` for top scroll restoration.
- Seller shell (`layouts/seller-layout/`): persistent desktop sidebar + mobile drawer, active route states, Add product CTA, store/account/marketplace links, and live badges for new orders, unanswered reviews, and pending returns; Marketplace stays last.
- Feature services read the API base URL from `src/environments/environment*.ts` (absolute URL, e.g. `http://localhost:3000/api/v1`) so SSR works; no dev proxy. Production file replacement is wired in `angular.json`.
- `app.config.ts` uses `provideHttpClient(withFetch(), withInterceptors([authInterceptor, errorInterceptor]))`, in-memory scroll restoration, and a browser-only auth initializer.
- Backend hot reload relies on nodemon legacy watch + `CHOKIDAR_USEPOLLING=true` for Windows bind mounts; keep both when editing the compose/Dockerfile.
- Payment reaper, webhook raw-body middleware, and Docker env precedence are Phase 4 gotchas; see `docs/ARCHITECTURE.md` Known gotchas before changing checkout or Compose.
- Backend layer flow: `routes` (Express Router) → `controller` (HTTP parsing/status) → `service` (business rules, throws `ApiError`) → `model` (raw SQL via `src/config/db.js` pool). Do not put SQL in services or business rules in controllers.
- Add a feature by creating `src/modules/<name>/` with the 5 files, mounting its router in `Backend/src/routes/index.js` under `/api/v1`, and keeping `validation.js` zod schemas. `example` (writes) and `catalog` (public reads/filters) are the references.
- Catalog module: `GET /categories`, `/categories/:slug`, `/products` (category/q/min_price/max_price/sort/featured/page/limit), `/products/:slug` → `{ product, related }`; `min_price`/`max_price` are **rupees** converted to paise in validation; presenter maps paise + image URLs.
- Identity modules: `auth` (`POST /auth/register|login|refresh|logout`, `GET /auth/me`), `users` (`GET/PATCH /users/me` including direct email update with duplicate check, address CRUD under `/users/me/addresses`), `sellers` (`POST /sellers/apply`, `GET/PATCH /sellers/me`), `admin` (`GET /admin/sellers`, `PATCH /admin/sellers/:id` approve/reject). Approval sets role `seller`; rejection requires a reason, demotes to `customer`, and archives that seller's listed products. Email edits are not re-verified yet.
- Seller product module: `seller-products` (`GET/POST /seller/products`, `GET /seller/products/stats`, `GET/PATCH/DELETE /seller/products/:id`, `POST /seller/uploads`, all approved-seller only), mounted at `/api/v1/seller`. `DELETE` archives; `PATCH { status: 'draft' }` restores an archived product. Writes are scoped by `products.seller_id`; images reference `products/` storage keys uploaded via presigned MinIO PUT (1–4 images, JPEG/PNG/WebP/AVIF, max 5 MB; first image is cover). Migration `1796850000000_add-seller-ownership-to-products.cjs` adds the nullable FK (`ON DELETE SET NULL`) and a `(seller_id, status, created_at)` index. Seed products remain platform-owned with `seller_id = NULL`. `GET /seller/products/stats` returns status counts, active stock units, `lowStockThreshold` (5), out-of-stock/low-stock counts, and up to 4 low-stock summaries for the dashboard.
- Seller operations module: `seller-orders` (`GET /seller/orders`, `GET /seller/orders/stats`, `GET /seller/orders/:id`, `PATCH /seller/orders/:id/status`, `POST /seller/orders/:id/refund`, `GET /seller/payments`, `GET /seller/refunds`, all approved-seller only), mounted under `/api/v1/seller`. Ownership is derived by joining `order_items.product_id -> products.seller_id`; no seller snapshot was added to order items. Mixed-seller orders are visible but status actions/refunds require full ownership. Transitions are `placed → confirmed → packed → shipped → delivered` for paid orders; pre-shipment refunds call the Razorpay cancellation path and restore stock; shipped/delivered returns use the dedicated returns flow instead of cancelling the order. Payments/refunds are visibility-only, not a payout ledger.
- Seller settings: migration `1796900000000_add-seller-settings.cjs` adds support email/phone, processing days (default 2), return window (default 7), shipping/return policy text, and new-order/low-stock notification flags to `seller_profiles`; `GET/PATCH /sellers/me` expose and update them. `requireApprovedSeller` is shared in `sellers/service.js`.
- Reviews: migration `1796950000000_create-product-reviews.cjs` adds `product_reviews` (published/hidden, one per product/customer, verified delivered purchase, 1–5 rating, optional title, body ≥10 chars, public seller reply) and `review_votes` (unique per reviewer, `-1|0|1`). Public/customer routes are `GET/POST /products/:slug/reviews` and `PATCH /reviews/:id/vote`; seller routes are `GET /seller/reviews`, `GET /seller/reviews/stats`, `POST /seller/reviews/:id/reply`; admin routes are `GET /admin/reviews`, `PATCH /admin/reviews/:id`. The list response returns `summary`, paginated `items`, `meta`, and `viewer: { canReview, hasPurchased, hasReviewed, reviewId }`. Catalog summaries now expose `ratingAverage` and `reviewCount` from published reviews.
- Returns: migration `1796960000000_create-return-requests.cjs` adds `return_requests` (statuses `requested|approved|rejected|refunded`, unique order item, seller snapshot, full-line quantity, reason/comment, resolution note, refund amount, optional refund row). Customers request returns after delivery within the seller's return window (`GET/POST /orders/:id/returns`); sellers list/approve/decline/refund at `/seller/returns`; admins use `/admin/returns`. Refunds are partial-safe: `payments.refundPayment` is called for the line amount, a `refunds` row is created, stock is restored, and the order/payment is only marked refunded when the captured amount is fully refunded.
- Seller notifications: `GET /seller/notifications` returns `{ counts: { newOrders, unansweredReviews, pendingReturns } }` for approved sellers and drives sidebar badges.
- Shared modal: `ConfirmDialogService.confirm(options)` and `.requestReason(options)` back the global `<app-confirm-dialog />`. Use it instead of `window.confirm`/`alert`; reason dialogs support quick options, min length, danger tone, Escape/backdrop/focus handling. Customer cancellation, seller return decisions/refunds, product archive, address delete, and admin moderation use it.
- Cart/order modules: `cart` (`GET/DELETE /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:id`) and `orders` (`GET/POST /orders`, `GET /orders/:id`, `POST /orders/:id/payments`, `POST /orders/:id/cancel`, auth required). Guest carts use the httpOnly `shophub_cart` cookie scoped to `/api/v1` and hash only the token in `carts.guest_token_hash`; authenticated cart access merges and clears the guest cart. Checkout accepts optional `itemIds` for partial checkout, locks the cart, verifies/decrements stock, snapshots items + shipping address, writes status history, and clears only the ordered lines in one transaction; Razorpay orders start as `pending_payment`, while the stub driver starts as `placed`. Order numbers are `SH-` + first 10 UUID hex chars.
- Payment module: `payments` (`POST /payments/verify`, `POST /payments/webhook`), plus order payment/cancel routes above. Payment attempts live in `payments` (`created|authorized|captured|failed|expired|refunded`), refunds in `refunds`, webhook deliveries in `payment_webhook_events`. Signature verification uses the stored provider order id and validates amount/currency; authorization is captured when needed. Unpaid orders have a 15-minute `payment_expires_at` hold; a 60-second reaper cancels expired orders, restores stock and cart. Paid cancellation does a full Razorpay refund; late captures on cancelled orders are auto-refunded. All money remains integer paise.
- Pricing: tax-inclusive; free shipping at `200000` paise subtotal, otherwise `9900` paise; cart line max 10, max 50 distinct products.
- Auth uses bcrypt, JWT access + refresh with explicit `type` claims, SHA-256 refresh-token hashes, atomic rotation, and an httpOnly refresh cookie scoped to `/api/v1/auth`. Role/access guards run after a browser-only session restore.
- Guest cart cookies are separate from auth and scoped to `/api/v1`; cart/order API calls use `withCredentials`. Checkout re-merges the guest cart inside its transaction, so clients cannot rely on a prior header refresh alone. Buy now uses `?buy=<productId>` so the selected guest line survives sign-in and cart merge.
- Saved pieces are local-only (`shophub_wishlist`); clearing browser storage clears them. Account email edits apply immediately with no verification step.
- The auth interceptor must attach the bearer token only to `environment.apiUrl` requests; presigned MinIO PUTs are unsigned and external.
- Refresh cookies are `SameSite=Lax`; use `http://localhost:4200` to match `CORS_ORIGIN` (add `http://127.0.0.1:4200` only if testing that origin). `frontend/angular.json` SSR `security.allowedHosts` permits both `localhost` and `127.0.0.1`; restart `ng serve` after changing it.
- Archived seller products are read-only until `PATCH { status: 'draft' }` restores them; they are then editable and can be reactivated.
- Reviews are purchase-gated: only a delivered order item unlocks one review per product/customer; votes are unique per customer and cannot be self-voted. Reviews are moderated by status, not deleted.
- Returns are one-per-order-item and always full-line; the seller can approve/decline with a note, then refund. A return refund restores stock but does not change a delivered order to cancelled; full refunds update payment status, partial refunds leave it paid.
- Request validation: `validate({ body, query, params })` middleware parses with zod and exposes values on `req.validated`. Controllers read `req.validated.body` / `.query` / `.params`.
- API envelope: success `{ success: true, data, meta? }`; error `{ success: false, error: { message, details?, requestId? } }`. Controllers use `sendSuccess`; errors go through `src/middleware/errorHandler.js`. Wrap async handlers with `asyncHandler`.
- Backend config: `src/config/env.js` loads `Backend/.env` via dotenv, validates with zod, and fails fast. `DATABASE_URL` wins over individual `PG*` values. Production requires real `DATABASE_URL` + JWT secrets. Payment config adds `PAYMENT_DRIVER` (`stub|razorpay`), `PAYMENT_HOLD_MINUTES` (default 15), Razorpay keys, and SMTP settings.
- Health: `GET /health` (liveness) and `GET /health/ready` (DB ping, 503 when down).
- Infra adapters live in `src/infra/` (`storage`, `mailer` console/SMTP, `queue`, `payments` Razorpay/stub) and the in-process event bus in `src/events/`. Features must not import MinIO/Razorpay directly.
- Razorpay: `PAYMENT_DRIVER=razorpay` requires `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; keep the secret in gitignored env only. The webhook route is mounted before `express.json` so HMAC verification sees the raw body. Use zrok for the public webhook URL (Razorpay blacklists common tunnel domains). Settlement is platform-only; Route is deferred. `MAIL_DRIVER=console` is default; `smtp` requires `SMTP_HOST` plus credentials (Yopmail can receive but cannot send).
- Storage: `src/infra/storage/` exposes `buildObjectKey`, `getPublicUrl`, `putObject`, `deleteObject`, `createPresignedUpload`, `createPresignedDownload`, and `bootstrapStorage`. Always sign with the public endpoint.
- Catalog seed: `Backend/seed/catalog.js` + `Backend/scripts/seed-catalog.js` generate SVG posters, upload deterministic keys (`products/seed/<slug>-<n>.svg`, `categories/seed/<slug>.svg`), then replace all catalog rows (`seller_id = NULL`). Identity seed: `Backend/seed/users.js` + `Backend/scripts/seed-users.js` upsert 5 demo accounts (`admin@`, `seller@`, `pending@`, `rejected@`, `customer@shophub.local`; password `Password123!`). Both are dev-only; catalog seed is destructive.

## Conventions

- Prettier: 100 col width, single quotes; 2-space indent, UTF-8, final newline (`.editorconfig`).
- TS is strict-ish: `noImplicitReturns`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`. Use bracket access for index signatures (`obj['key']`).
- Do not create files/comments just to explain; keep modules bounded.

## Maintain this file

- After each prompt, update this file if new architecture, commands, env vars, or gotchas were introduced.
