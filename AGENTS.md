# AGENTS.md

Shop-Hub e-commerce app: Angular 22 SSR frontend + Node backend + Postgres + MinIO, run via Docker Compose.

## Project scope & source of truth

- Goal: Amazon-like **multi-vendor marketplace** for India/INR — customer storefront, seller center, admin back office. Built to scale without bloat via bounded feature modules + infra adapters.
- **Read `docs/ARCHITECTURE.md` first** for the full plan, decisions, roadmap, MinIO/presigning details, and known gotchas.
- **Status: Phases 1–4 implemented on 2026-12-09 (catalog + identity + cart/checkout/orders + Razorpay payments).** Backend payment flow was integration-tested against Razorpay test mode; a live card capture + public webhook smoke test is still pending.
- Locked conventions: backend modules include **`validation.js`** (zod, not `schema.js`); API is **`/api/v1`**; **UUID v7** IDs; money as **integer paise** + currency; **JWT access + refresh**; single `users` + roles + `seller_profiles`; guest cart, auth at checkout; one Angular app with `/admin` + `/seller`.
- Object storage: MinIO via **AWS SDK v3**; single bucket `shop-hub` with prefixes; public catalog images; presigned **PUT** uploads + presigned **GET** private assets; use internal `minio:9000` for ops but public `localhost:9000` for signing.
- MinIO CORS uses `MINIO_API_CORS_ALLOW_ORIGIN` — this MinIO build returns 501 for the S3 `PutBucketCors` API.
- Design system: **ShopHub** (Stitch "Editorial commerce", project `13734692878847197533`); artifacts in `docs/design/`. Tokens are mapped into Tailwind v4 `@theme` in `frontend/src/styles.css`.

## Repo layout & git gotchas

- Root is a git repo with **no commits yet**; `frontend/` is a **separate nested git repo** (has its own initial commit). Root `git status` shows `frontend/` as untracked and root commits will NOT include frontend files. Commit frontend work from inside `frontend/`.
- `Backend/` is a **CommonJS modular monolith**: `index.js` (boot) → `app.js` (Express wiring) → `src/routes/index.js` (mounts `/api/v1`) → `src/modules/<name>/{routes,controller,service,model,validation}.js`, plus shared `src/config`, `src/middleware`, `src/utils`, `src/infra`, `src/events`.
- DB migrations live in `Backend/migration/` (timestamped `.cjs`, `node-pg-migrate`, tracked in `pgmigrations`). They are NOT Postgres init scripts.
- `Backend/node_modules` and `Backend/.env` are gitignored; `Backend/.env.example` is the committed template. Root `.env` is for Compose and is also gitignored.

## Commands

Frontend (run inside `frontend/`):

- `npm install`
- `npm start` (`ng serve`) → http://localhost:4200
- `npm run build`
- `npm test` (Vitest via `ng test`) — 22 tests currently
- `npx prettier --write .` — 100 cols, single quotes, Angular HTML parser
- No lint script exists.

Backend (inside `Backend/`):

- `npm run dev` — `nodemon --legacy-watch index.js` (hot reload)
- `npm start` — `node index.js`
- `npm test` — Vitest + Supertest (64 tests, no DB required)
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
- Public home/shop/detail use `RenderMode.Server` in `src/app/app.routes.server.ts`; cart/checkout/orders, login/register/account/seller/admin use `RenderMode.Client` because they read browser session/cookie state.
- Frontend is **not** containerized — run `ng serve` locally against the dockerized backend.
- Frontend is **feature-based**: `src/app/modules/<feature>/` holds `<feature>.ts|.html|.css`, `<feature>.service.ts` (`providedIn: 'root'`), and `<feature>.routes.ts`. Root `app.routes.ts` wraps storefront features in `StorefrontLayout` and lazy-loads via `loadChildren`; `/seller/apply` sits in the storefront, while `/seller` and `/admin` are top-level guarded layouts; wildcard is last.
- Frontend now also has `src/app/core/` (auth state, interceptors, guards, identity + catalog + cart/order/payment models, Razorpay checkout service), `src/app/shared/ui/` (price pipe + product card), and `src/app/layouts/{storefront,seller,admin}-layout/`.
- Identity frontend: `modules/auth/` login/register; `modules/account/` profile + address CRUD; `modules/seller/` apply/status/dashboard + store edit; `modules/admin/` seller moderation. Auth state uses signals + a `localStorage` session hint; refresh is single-flight and the interceptor retries once. Session restore is skipped unless `shophub_has_session` exists, and the storefront header waits for hydration before showing auth UI.
- Catalog frontend: `modules/catalog/catalog.*` is `/shop` (category chips, search, price range, featured toggle, sort, pagination); `product-detail.*` is `/product/:slug` (gallery, attributes, quantity, add-to-bag, related); `catalog.service.ts` wraps `/categories` and `/products`; home also reads categories + featured products.
- Cart/order/payment frontend: `modules/cart/cart.*` is public `/cart`; `modules/cart/checkout/` is guarded `/checkout` with address selection, inline address creation, and Razorpay Standard Checkout; `modules/orders/` serves guarded `/orders` + `/orders/:id` with retry-payment and cancel/refund actions. `core/payments/razorpay-checkout.service.ts` lazy-loads Checkout.js and wraps modal success/failure/dismiss. `cart.service.ts` holds signal cart state with a queued refresh so a login-time refresh is not lost during the initial GET; the storefront header loads the cart after hydration and refreshes on auth changes. Product detail adds to bag directly.
- Feature services read the API base URL from `src/environments/environment*.ts` (absolute URL, e.g. `http://localhost:3000/api/v1`) so SSR works; no dev proxy. Production file replacement is wired in `angular.json`.
- `app.config.ts` uses `provideHttpClient(withFetch(), withInterceptors([authInterceptor, errorInterceptor]))` and a browser-only auth initializer.
- Backend hot reload relies on nodemon legacy watch + `CHOKIDAR_USEPOLLING=true` for Windows bind mounts; keep both when editing the compose/Dockerfile.
- Payment reaper, webhook raw-body middleware, and Docker env precedence are Phase 4 gotchas; see `docs/ARCHITECTURE.md` Known gotchas before changing checkout or Compose.
- Backend layer flow: `routes` (Express Router) → `controller` (HTTP parsing/status) → `service` (business rules, throws `ApiError`) → `model` (raw SQL via `src/config/db.js` pool). Do not put SQL in services or business rules in controllers.
- Add a feature by creating `src/modules/<name>/` with the 5 files, mounting its router in `Backend/src/routes/index.js` under `/api/v1`, and keeping `validation.js` zod schemas. `example` (writes) and `catalog` (public reads/filters) are the references.
- Catalog module: `GET /categories`, `/categories/:slug`, `/products` (category/q/min_price/max_price/sort/featured/page/limit), `/products/:slug` → `{ product, related }`; `min_price`/`max_price` are **rupees** converted to paise in validation; presenter maps paise + image URLs.
- Identity modules: `auth` (`POST /auth/register|login|refresh|logout`, `GET /auth/me`), `users` (`GET/PATCH /users/me`, address CRUD under `/users/me/addresses`), `sellers` (`POST /sellers/apply`, `GET/PATCH /sellers/me`), `admin` (`GET /admin/sellers`, `PATCH /admin/sellers/:id` approve/reject). Approval sets role `seller`; rejection requires a reason and demotes to `customer`.
- Cart/order modules: `cart` (`GET/DELETE /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:id`) and `orders` (`GET/POST /orders`, `GET /orders/:id`, `POST /orders/:id/payments`, `POST /orders/:id/cancel`, auth required). Guest carts use the httpOnly `shophub_cart` cookie scoped to `/api/v1` and hash only the token in `carts.guest_token_hash`; authenticated cart access merges and clears the guest cart. Checkout locks the cart, verifies/decrements stock, snapshots items + shipping address, writes status history, and clears items in one transaction; Razorpay orders start as `pending_payment`, while the stub driver starts as `placed`. Order numbers are `SH-` + first 10 UUID hex chars.
- Payment module: `payments` (`POST /payments/verify`, `POST /payments/webhook`), plus order payment/cancel routes above. Payment attempts live in `payments` (`created|authorized|captured|failed|expired|refunded`), refunds in `refunds`, webhook deliveries in `payment_webhook_events`. Signature verification uses the stored provider order id and validates amount/currency; authorization is captured when needed. Unpaid orders have a 15-minute `payment_expires_at` hold; a 60-second reaper cancels expired orders, restores stock and cart. Paid cancellation does a full Razorpay refund; late captures on cancelled orders are auto-refunded. All money remains integer paise.
- Pricing: tax-inclusive; free shipping at `200000` paise subtotal, otherwise `9900` paise; cart line max 10, max 50 distinct products.
- Auth uses bcrypt, JWT access + refresh with explicit `type` claims, SHA-256 refresh-token hashes, atomic rotation, and an httpOnly refresh cookie scoped to `/api/v1/auth`. Role/access guards run after a browser-only session restore.
- Guest cart cookies are separate from auth and scoped to `/api/v1`; cart/order API calls use `withCredentials`. Checkout re-merges the guest cart inside its transaction, so clients cannot rely on a prior header refresh alone.
- Request validation: `validate({ body, query, params })` middleware parses with zod and exposes values on `req.validated`. Controllers read `req.validated.body` / `.query` / `.params`.
- API envelope: success `{ success: true, data, meta? }`; error `{ success: false, error: { message, details?, requestId? } }`. Controllers use `sendSuccess`; errors go through `src/middleware/errorHandler.js`. Wrap async handlers with `asyncHandler`.
- Backend config: `src/config/env.js` loads `Backend/.env` via dotenv, validates with zod, and fails fast. `DATABASE_URL` wins over individual `PG*` values. Production requires real `DATABASE_URL` + JWT secrets. Payment config adds `PAYMENT_DRIVER` (`stub|razorpay`), `PAYMENT_HOLD_MINUTES` (default 15), Razorpay keys, and SMTP settings.
- Health: `GET /health` (liveness) and `GET /health/ready` (DB ping, 503 when down).
- Infra adapters live in `src/infra/` (`storage`, `mailer` console/SMTP, `queue`, `payments` Razorpay/stub) and the in-process event bus in `src/events/`. Features must not import MinIO/Razorpay directly.
- Razorpay: `PAYMENT_DRIVER=razorpay` requires `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`; keep the secret in gitignored env only. The webhook route is mounted before `express.json` so HMAC verification sees the raw body. Use zrok for the public webhook URL (Razorpay blacklists common tunnel domains). Settlement is platform-only; Route is deferred. `MAIL_DRIVER=console` is default; `smtp` requires `SMTP_HOST` plus credentials (Yopmail can receive but cannot send).
- Storage: `src/infra/storage/` exposes `buildObjectKey`, `getPublicUrl`, `putObject`, `deleteObject`, `createPresignedUpload`, `createPresignedDownload`, and `bootstrapStorage`. Always sign with the public endpoint.
- Catalog seed: `Backend/seed/catalog.js` + `Backend/scripts/seed-catalog.js` generate SVG posters, upload deterministic keys (`products/seed/<slug>-<n>.svg`, `categories/seed/<slug>.svg`), then replace all catalog rows. Identity seed: `Backend/seed/users.js` + `Backend/scripts/seed-users.js` upsert 5 demo accounts (`admin@`, `seller@`, `pending@`, `rejected@`, `customer@shophub.local`; password `Password123!`). Both are dev-only; catalog seed is destructive.

## Conventions

- Prettier: 100 col width, single quotes; 2-space indent, UTF-8, final newline (`.editorconfig`).
- TS is strict-ish: `noImplicitReturns`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`. Use bracket access for index signatures (`obj['key']`).
- Do not create files/comments just to explain; keep modules bounded.

## Maintain this file

- After each prompt, update this file if new architecture, commands, env vars, or gotchas were introduced.
