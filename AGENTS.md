# AGENTS.md

Shop-Hub e-commerce app: Angular 22 SSR frontend + Node backend + Postgres + MinIO, run via Docker Compose.

## Project scope & source of truth
- Goal: Amazon-like **multi-vendor marketplace** for India/INR — customer storefront, seller center, admin back office. Built to scale without bloat via bounded feature modules + infra adapters.
- **Read `docs/ARCHITECTURE.md` first** for the full plan, decisions, roadmap, MinIO/presigning details, and known gotchas.
- **Status: Phase 1 (catalog) implemented and verified; Phase 2 (identity) NOT started.** Do not begin Phase 2 until instructed.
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
- `npm test` (Vitest via `ng test`) — 6 tests currently
- `npx prettier --write .` — 100 cols, single quotes, Angular HTML parser
- No lint script exists.

Backend (inside `Backend/`):
- `npm run dev` — `nodemon --legacy-watch index.js` (hot reload)
- `npm start` — `node index.js`
- `npm test` — Vitest + Supertest (30 tests, no DB required)
- `npm run migrate:up` / `migrate:down` / `migrate` — run `node-pg-migrate` against `DATABASE_URL`
- `npm run migrate:create <name>` — create a `.cjs` migration in `migration/`
- `npm run storage:bootstrap` — create bucket, apply public policy, wait for MinIO
- `npm run seed` / `seed:catalog` — **destructive** reseed: 8 categories + 40 products + generated SVG images; refuses production

Docker (from repo root):
- `docker compose up --build` — Postgres + MinIO + backend; backend runs `scripts/docker-start.sh` (dependency check → `migrate:up` → `storage:bootstrap` → `npm run dev`)
- `docker compose up -d postgres` — DB only (use for local backend `npm run dev`)
- `docker compose up -d minio` — MinIO only; console at http://localhost:9001
- `docker compose down` — stop; `docker compose down -v` wipes `pgdata` + `minio_data`
- Dependency changes: `docker-start.sh` compares the `package-lock.json` hash and runs `npm ci` when needed, so a container restart is enough (no blind rebuild required).
- DB: `localhost:5432`, MinIO: `localhost:9000` (console `9001`), creds from root `.env` (gitignored; `.env.example` committed)
- Backend container listens on `3000`; compose injects `DATABASE_URL`, `PG*`, and `S3_*` with container hosts (compose env overrides `Backend/.env`).
- Reseed catalog inside Compose: `docker compose exec backend npm run seed` (destructive; dev only).

## Architecture notes
- Frontend: Angular 22 standalone components, SSR via Express (`src/server.ts`), Tailwind v4 through PostCSS (`@import 'tailwindcss'` + `@theme` in `src/styles.css`). Put global styles only in `src/styles.css`.
- All routes currently use `RenderMode.Server` in `src/app/app.routes.server.ts` because home/shop/detail read the DB-backed catalog at request time.
- Frontend is **not** containerized — run `ng serve` locally against the dockerized backend.
- Frontend is **feature-based**: `src/app/modules/<feature>/` holds `<feature>.ts|.html|.css`, `<feature>.service.ts` (`providedIn: 'root'`), and `<feature>.routes.ts`. Root `app.routes.ts` wraps features in `StorefrontLayout` and lazy-loads via `loadChildren`; `modules/home/` is the working reference shell.
- Frontend now also has `src/app/core/` (auth state, interceptors, guards, models), `src/app/shared/ui/` (price pipe + product card), and `src/app/layouts/storefront-layout/`.
- Catalog frontend: `modules/catalog/catalog.*` is `/shop` (category chips, search, price range, featured toggle, sort, pagination); `product-detail.*` is `/product/:slug` (gallery, attributes, related); `catalog.service.ts` wraps `/categories` and `/products`; home also reads categories + featured products.
- Feature services read the API base URL from `src/environments/environment*.ts` (absolute URL, e.g. `http://localhost:3000/api/v1`) so SSR works; no dev proxy. Production file replacement is wired in `angular.json`.
- `app.config.ts` uses `provideHttpClient(withFetch(), withInterceptors([authInterceptor, errorInterceptor]))`.
- Backend hot reload relies on nodemon legacy watch + `CHOKIDAR_USEPOLLING=true` for Windows bind mounts; keep both when editing the compose/Dockerfile.
- Backend layer flow: `routes` (Express Router) → `controller` (HTTP parsing/status) → `service` (business rules, throws `ApiError`) → `model` (raw SQL via `src/config/db.js` pool). Do not put SQL in services or business rules in controllers.
- Add a feature by creating `src/modules/<name>/` with the 5 files, mounting its router in `Backend/src/routes/index.js` under `/api/v1`, and keeping `validation.js` zod schemas. `example` (writes) and `catalog` (public reads/filters) are the references.
- Catalog module: `GET /categories`, `/categories/:slug`, `/products` (category/q/min_price/max_price/sort/featured/page/limit), `/products/:slug` → `{ product, related }`; `min_price`/`max_price` are **rupees** converted to paise in validation; read-only until Phase 2 auth; presenter maps paise + image URLs.
- Request validation: `validate({ body, query, params })` middleware parses with zod and exposes values on `req.validated`. Controllers read `req.validated.body` / `.query` / `.params`.
- API envelope: success `{ success: true, data, meta? }`; error `{ success: false, error: { message, details?, requestId? } }`. Controllers use `sendSuccess`; errors go through `src/middleware/errorHandler.js`. Wrap async handlers with `asyncHandler`.
- Backend config: `src/config/env.js` loads `Backend/.env` via dotenv, validates with zod, and fails fast. `DATABASE_URL` wins over individual `PG*` values. Production requires real `DATABASE_URL` + JWT secrets.
- Health: `GET /health` (liveness) and `GET /health/ready` (DB ping, 503 when down).
- Infra adapters live in `src/infra/` (`storage`, `mailer`, `queue`, `payments`) and the in-process event bus in `src/events/`. Features must not import MinIO/Razorpay directly.
- Storage: `src/infra/storage/` exposes `buildObjectKey`, `getPublicUrl`, `putObject`, `deleteObject`, `createPresignedUpload`, `createPresignedDownload`, and `bootstrapStorage`. Always sign with the public endpoint.
- Catalog seed: `Backend/seed/catalog.js` + `Backend/scripts/seed-catalog.js` generate SVG posters, upload deterministic keys (`products/seed/<slug>-<n>.svg`, `categories/seed/<slug>.svg`), then replace all catalog rows. It is dev-only and destructive; run it before demos.

## Conventions
- Prettier: 100 col width, single quotes; 2-space indent, UTF-8, final newline (`.editorconfig`).
- TS is strict-ish: `noImplicitReturns`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`. Use bracket access for index signatures (`obj['key']`).
- Do not create files/comments just to explain; keep modules bounded.

## Maintain this file
- After each prompt, update this file if new architecture, commands, env vars, or gotchas were introduced.
