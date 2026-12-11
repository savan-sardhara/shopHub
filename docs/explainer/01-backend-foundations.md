# 01 - Backend Foundations (Q1-Q6)

This file covers the backend startup/configuration layer, infrastructure adapters, middleware,
first-party analytics, the admin module, and authentication. File references are relative to the
repository root.

## Q1. What is the `config` folder, and what happens in it?

### Short answer

`Backend/src/config/` is not a feature module. It is the backend's composition/startup layer. It has
two responsibilities:

1. Load, validate, normalize, and group environment configuration.
2. Own the PostgreSQL pool and transaction primitive used by models and services.

Only two files exist:

- `Backend/src/config/env.js`
- `Backend/src/config/db.js`

### `env.js` - environment contract

`Backend/src/config/env.js` does more than call `dotenv`:

- It loads `Backend/.env` relative to the file itself:

  ```js
  dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
  ```

  This is why the backend can be started from a different working directory and still find the
  expected file. `dotenv` does not overwrite values already supplied by the process environment, so
  Docker Compose variables take precedence over `Backend/.env`.

- It validates `process.env` with zod (`Backend/src/config/env.js:20-174`). This is an
  intentional fail-fast boundary. A missing production database URL or a default JWT secret stops
  boot instead of producing a half-working process.

- It defines defaults for local development: database credentials, JWT secrets, MinIO endpoints,
  Razorpay amount limits, seed password, and so on.

- It maps aliases so newer names do not break older env files:
  - `MAIL_DRIVER` falls back to `EMAIL_TRANSPORT`.
  - `SMTP_*` falls back to `EMAIL_*`.
  - `MAIL_FROM` falls back to `EMAIL_FROM`.

- It performs cross-field checks in `superRefine` (`env.js:105-174`):
  - Razorpay driver requires key id, key secret, and webhook secret.
  - SMTP driver requires a host.
  - RabbitMQ queue driver requires a URL.
  - Production requires `DATABASE_URL` and non-default JWT secrets.

- It exports one normalized `config` object (`env.js:191-271`) grouped into `db`, `app`, `auth`,
  `rateLimit`, `storage`, `mail`, `queue`, and `payments`. Feature code imports this object rather
  than reading `process.env` directly.

Important derived values live here too:

- Refresh cookie name and path (`shophub_refresh`, `/api/v1/auth`).
- JWT issuer/audience (`shophub`, `shophub-api`).
- Queue prefetch (`5`).
- Razorpay default cap of `50_000_000` paise (INR 5,00,000).
- Comma-separated `CORS_ORIGIN` split into an array.

### `db.js` - database connection and transaction boundary

`Backend/src/config/db.js` creates one `pg.Pool` and exports four things:

- `pool` - the raw pool, used by process shutdown.
- `query(text, params)` - one-off pooled queries.
- `withTransaction(handler)` - acquires a client, runs `BEGIN`, calls `handler(client)`, commits,
  rolls back on throw, and releases the client in `finally` (`db.js:22-35`).
- `ping()` - `SELECT 1` for the readiness endpoint.

The layering convention is:

- Models call `query()` for ordinary reads/writes.
- Services call `withTransaction()` when multiple writes must be atomic.
- Models accept an optional `client` so they can participate in a service-owned transaction.

Example: authentication creates a user, reads the profile, and inserts a refresh token in one
transaction (`Backend/src/modules/auth/service.js:83-103`).

### What uses these files

- `Backend/app.js` uses `env.js` for CORS, logging, rate limits, and health responses.
- `Backend/index.js` uses `env.js` for port/payment expiry and `db.js` for pool shutdown.
- Every SQL model imports `../../config/db`.
- `utils/tokens.js`, `utils/password.js`, `middleware/rateLimit.js`, every infrastructure adapter,
  and feature services read `config` from `env.js`.
- `storage/bootstrap.js` and `scripts/storage-bootstrap.js` use the same config.

### Design notes and limits

- The production guard is useful but not complete. It requires `DATABASE_URL` and changed JWT
  secrets, but it does not force `MAIL_DRIVER=smtp`, `QUEUE_DRIVER=rabbitmq`,
  `PAYMENT_DRIVER=razorpay`, or production MinIO credentials. A production boot could therefore
  still use console mail or the stub payment adapter unless deployment configuration is reviewed.
- `dotenv` loading happens before zod validation, which is correct, but values injected by Compose
  still win because `dotenv` does not overwrite existing process env.
- `withTransaction` has no retry and no custom isolation level. That is acceptable for the current
  use cases, but serialization failures or deadlocks would surface to the caller and need a retry
  policy at a higher layer if the system grows.
- `env.js` is a process-wide singleton. A runtime driver change requires a restart; this is normal
  for this architecture and is not a hot-reload configuration system.

## Q2. Why does `src/infra/` exist, and what do its adapters do?

### Short answer

`config` answers "what values does the process run with?" `infra` answers "how do we talk to the
outside world?" Those are separate concerns. Putting SDK clients, network connections, retries,
and presigning logic in `config` would turn a pure configuration module into an I/O module.

The `infra` boundary gives feature modules a small stable interface:

- Mail: `sendMail(...)`, not Nodemailer directly.
- Queue: `enqueue(...)` / `startWorker(...)`, not `amqplib` directly.
- Payments: `createPaymentOrder(...)`, `refundPayment(...)`, not Razorpay directly.
- Storage: `getPublicUrl(...)`, `createPresignedUpload(...)`, not the AWS SDK directly.

This is the practical benefit: a feature module can be tested with a stub adapter, a console mailer,
or the in-memory queue without knowing the provider.

### Directory map and runtime role

#### `Backend/src/infra/mailer/`

- `index.js` selects the adapter from `config.mail.driver`: `console` or `smtp`.
- `console.js` logs the recipient/subject and returns a fake message id. It does not deliver mail.
- `smtp.js` creates one Nodemailer transport at module load and sends HTML/text email.

Used by:

- `Backend/src/modules/email/worker.js` to deliver queued auth email.
- `Backend/src/modules/payments/notifications.js` for payment-related notices. Payment notices are
  intentionally not queued; they use the mailer directly and are fire-and-forget.

#### `Backend/src/infra/queue/`

- `index.js` selects `memory` or `rabbitmq`.
- `memory.js` keeps handlers in a `Map` and runs jobs on the next tick with `setTimeout(..., 0)`.
  It publishes to the in-process event bus as well. It is a development fallback, not durable.
- `rabbitmq.js` is the production-shaped adapter:
  - durable queue, persistent messages;
  - `prefetch` of 5;
  - manual acknowledgements;
  - invalid JSON is dropped with `nack`;
  - failed jobs are republished with an `x-attempts` header up to 3 attempts;
  - after a connection/channel close, it resets state and retries every 5 seconds;
  - `close()` clears timers, closes the channel, and closes the connection.

Used by:

- `Backend/src/modules/email/service.js` to enqueue `email.send`;
- `Backend/src/modules/email/worker.js` to start the consumer;
- `Backend/index.js` to close the queue on shutdown.

This is **at-least-once**, not exactly-once. If SMTP accepts a message but the process fails before
`ack`, the job can be retried and the recipient can receive a duplicate. That is a deliberate
tradeoff for a simple email queue. There is no dead-letter queue; the third failed attempt is
nacked and effectively dropped.

#### `Backend/src/infra/payments/`

- `index.js` selects `stub` or `razorpay` from `config.payments.driver`.
- `stub.js` creates fake payment orders and throws for signature/capture/refund operations. It is
  useful for local order-flow work but cannot verify a real payment.
- `razorpay.js` wraps the Razorpay SDK:
  - creates provider orders and returns a normalized shape;
  - verifies checkout signatures;
  - verifies webhook HMACs;
  - fetches/captures payments;
  - issues refunds.

Used by:

- `Backend/src/modules/payments/service.js`;
- `Backend/src/modules/returns/service.js`.

The point is that payment business rules live in the payments/returns services. Razorpay-specific
field names, SDK calls, and signature utilities stay in the adapter.

#### `Backend/src/infra/storage/`

- `index.js` is a facade that re-exports keys, S3 functions, and bootstrap.
- `keys.js` owns the allowed prefixes, public-prefix list, filename sanitization, and object-key
  construction.
- `s3.js` owns two S3 clients:
  - `internalClient` uses `S3_ENDPOINT` for backend writes/deletes/head operations;
  - `publicClient` uses `S3_PUBLIC_ENDPOINT` for signing browser-visible URLs.
- `bootstrap.js` creates the bucket, waits for MinIO, and applies the public-read bucket policy.

The key insight is why there are two clients. In Docker:

- The backend reaches MinIO at `http://minio:9000`.
- The browser cannot resolve `minio`; it needs `http://localhost:9000`.

A presigned URL contains the endpoint that signed it. If the backend signed with the internal host,
the browser would receive an unusable URL. Therefore writes use the internal client, while signing
and public URL construction use the public client. This is the reason for
`S3_PUBLIC_ENDPOINT` and `Backend/src/infra/storage/s3.js:22-34`.

### The presigned upload path and public image flow

The upload flow is:

1. Admin/seller calls `POST /admin/uploads` or `POST /seller/uploads`.
2. Validation checks `contentType` and declared `size`.
3. The service builds a key with `buildObjectKey(prefix, filename)`.
4. `createPresignedUpload` signs a `PutObjectCommand` with the public S3 client and a 600-second
   default TTL.
5. The browser PUTs the file bytes directly to MinIO. The API never receives the file bytes.
6. The database stores only the object key, for example `products/019...-mug.webp`.
7. A presenter resolves the key with `getPublicUrl(key)` when returning product/cart/order data.

`keys.js` restricts prefixes to `products`, `categories`, `homepage`, `avatars`, `seller-docs`, and
`orders`. Only the first three are in `PUBLIC_PREFIXES` (`keys.js:3-12`). The bucket policy grants
anonymous `s3:GetObject` only for those public prefixes (`bootstrap.js:63-87`). The other prefixes
remain private and would need presigned GETs.

`buildObjectKey` also normalizes and sanitizes filenames (`keys.js:14-29`), removing accents,
lowercasing, replacing unsafe characters, and appending a UUID v7. It prevents raw user filenames
from becoming arbitrary object paths.

### "Indexable" / public accessibility

There is no separate search-indexing system in storage. What exists is anonymous read access:

- public prefixes are readable via the bucket policy;
- `getPublicUrl` returns a stable MinIO/S3 URL;
- public catalog pages are rendered server-side, so crawlers can receive HTML;
- image URLs are returned in catalog/product API responses.

That makes images web-accessible. It does **not** automatically mean Google will index them. Search
indexing depends on deployment domain, crawlability, page metadata, links, and robots/sitemap
policy, none of which is implemented by the storage adapter itself. If the question is "how are
images publicly available?", the answer is the public prefix policy plus `getPublicUrl`. If the
question is "how are pages SEO-indexable?", the answer belongs to the Angular SSR/routing layer,
not MinIO.

### Configuration facts worth remembering

- `S3_UPLOAD_TTL_SECONDS` defaults to 600; `S3_READ_TTL_SECONDS` defaults to 900.
- `forcePathStyle: true` is required for this MinIO setup.
- `requestChecksumCalculation` and `responseChecksumValidation` are set to `WHEN_REQUIRED` in
  `s3.js:18-19`. This avoids the AWS SDK adding checksum behavior that the local MinIO setup does
  not need.
- CORS for MinIO is configured with `MINIO_API_CORS_ALLOW_ORIGIN`; this MinIO build returns 501 for
  the S3 `PutBucketCors` API. Do not add a `PutBucketCors` call to `bootstrap.js`.
- `bootstrapStorage()` is called by `scripts/storage-bootstrap.js`, the marketplace seed, and the
  catalog seed, not on every API request. Docker Compose runs `npm run storage:bootstrap` at
  startup.
- The upload validator checks the **declared** size. The presigned PUT itself does not enforce a
  content-length constraint. The frontend is expected to enforce the file size, and the storage
  policy/client must be trusted. If hard server-side size enforcement is required, use a POST
  policy with a content-length range or proxy the upload.

### Why not put adapters in `config`?

If `env.js` imported S3, Nodemailer, amqplib, and Razorpay, then:

- every config import would create network clients/side effects;
- tests could not select a stub without loading provider code;
- feature modules would still need to know provider-specific APIs;
- swapping providers would mean editing config parsing instead of one adapter boundary.

The current split is a normal hexagonal/ports-and-adapters shape inside a modular monolith. It is
not over-engineering; it is the minimum separation that keeps vendor details out of business
services.

### Weak points in the current implementation

- Adapter selection happens at module load. That is fine for process-level configuration, but it
  makes changing drivers in tests harder unless test env is set before requiring modules.
- The memory queue loses jobs on restart and does not retry. That is expected for dev, but it must
  never be used for production auth email.
- RabbitMQ retries are implemented manually. There is no dead-letter queue or operator visibility
  beyond logs.
- There is no storage CORS setup in code because of the MinIO limitation; deployment must set the
  environment variable correctly.

## Q3. What is in `middleware`, and what is `requestId.js`?

`Backend/src/middleware/` contains cross-cutting HTTP concerns. It is applied in
`Backend/app.js`, not called manually by controllers.

### `requestId.js`

This is the file the question calls `requested.js`. It is `requestId.js`.

`Backend/src/middleware/requestId.js`:

- reads an incoming `x-request-id` header if present;
- otherwise generates a UUID v4 with `crypto.randomUUID()`;
- stores it as `req.id`;
- writes it back as `X-Request-Id`;
- lets `pino-http` use it as the log request id;
- lets `errorHandler` include it in the error envelope.

This gives one correlation id across the response header, server logs, and API error body. The ID is
not a database UUID v7; it is an operational request id and does not need to be time-sortable.

### `auth.js`

Two middlewares:

- `authenticate` requires a bearer access token, verifies it, and sets `req.user`.
- `optionalAuth` does the same only when a bearer token exists. It is used by cart and review routes
  so a guest can use the route, while a signed-in user gets personalized behavior.

`auth.js` validates the JWT only. It does not query the database on every request. That is why a
suspended or role-changed user can retain an already-issued access token until it expires (15
minutes by default). Refresh re-loads the user and enforces status. This is a standard tradeoff:
stateless access tokens are fast but revocation is delayed.

### `authorize.js`

`authorize(...roles)` checks `req.user.role`. It does not check record ownership. Ownership checks
belong in services because they require SQL context, for example a seller can only modify a product
whose `seller_id` matches the authenticated user. Do not claim that `authorize` enforces ownership;
it does not.

### `validate.js`

This is a zod bridge:

- accepts `{ params, query, body }` schemas;
- runs `safeParse` for each supplied part;
- aggregates all issues;
- stores successful output on `req.validated`;
- does not mutate `req.body`/`req.query`/`req.params`;
- controllers deliberately read `req.validated.*`.

This separation avoids Express query/body mutation surprises and makes validation output explicit.

### `errorHandler.js`

Two exports:

- `notFound` turns unknown routes into a 404 `ApiError`;
- `errorHandler` normalizes:
  - `ApiError`;
  - `ZodError`;
  - JWT expiry/invalid errors;
  - malformed JSON body;
  - common PostgreSQL error codes (`23505` unique, `23503` FK, `23502` not-null, `22P02` invalid
    text, `23514` check violation).

Server errors are logged and returned as a generic `Internal server error`; internal details are not
leaked. If headers are already sent, it delegates to Express's default error path.

### `rateLimit.js`

- Global API limiter: 300 requests per 15 minutes per IP by default.
- Auth limiter: 30 requests per 15 minutes per IP.
- Both use `express-rate-limit`'s in-memory store by default and are skipped in tests.
- The handlers convert rate-limit errors into the project's `ApiError` envelope.

The in-memory store is process-local. If the backend is scaled to multiple instances, each instance
has its own counters. For real multi-instance enforcement, use a shared store such as Redis.

### Middleware order in `app.js`

The order matters:

1. `requestId` so every later log/error has an id.
2. `pino-http` with redaction of `authorization` and `cookie`.
3. `helmet`.
4. CORS with credentials.
5. Raw-body webhook route **before** `express.json`, because Razorpay HMAC verification needs the
   exact raw bytes.
6. JSON and URL-encoded body parsers.
7. `cookie-parser`.
8. Health routes.
9. API rate limiter.
10. `/api/v1` router.
11. `notFound`.
12. `errorHandler`.

If the JSON parser ran before the webhook raw parser, the signature check would see a re-serialized
body and fail. That is why `Backend/app.js:48-58` is ordered the way it is.

## Q4. How does analytics work?

Analytics is first-party and intentionally small. There is no Google Analytics, no IP storage, and
no user-agent storage.

### Client side

`frontend/src/app/core/analytics/analytics.service.ts` is started by
`frontend/src/app/app.config.ts:33-39` in a browser-only app initializer.

`AnalyticsService.start()` subscribes to Angular `NavigationEnd`, so it records route transitions,
not raw HTTP requests. `track()` does the following:

- Normalizes the URL with `normalizeAnalyticsPath()` (`analytics.service.ts:18-33`):
  - strips query strings and hashes;
  - skips `/admin` and `/seller`;
  - maps `/product/:slug` to `/product/:slug`;
  - maps `/orders/:id` to `/orders/:id`;
  - maps `/store/:slug` to `/store/:slug`.
- Uses a visitor ID from `localStorage` (`shophub_analytics_visitor`).
- Uses a session ID from `sessionStorage` (`shophub_analytics_session`) with a rolling 30-minute
  TTL.
- Reads the external referrer hostname, not the full referrer URL.
- Sends one event per navigation with `fetch(..., { keepalive: true })`, which helps the request
  survive a page unload.
- Avoids counting the same normalized path twice in a row (`lastPath`).

### Server side

`Backend/src/modules/analytics/routes.js` exposes public `POST /api/v1/analytics/events`. It accepts
1-20 page-view events. `service.recordPageViews()` maps and validates them, then `model.insertEvents`
does a single multi-row `INSERT` into `analytics_events`.

Auth events are recorded server-side:

- `Backend/src/modules/auth/service.js:105-109` records `register`.
- `Backend/src/modules/auth/service.js:142` records `login`.

Those events set only `event_type` and `user_id`. Page views set visitor/session/path/referrer and
leave `user_id` null.

### Database

`Backend/migration/1796980000000_create-analytics-events.cjs` creates:

- `id`;
- `event_type` constrained to `page_view`, `login`, `register`;
- `visitor_id`, `session_id`;
- nullable `user_id` referencing `users` with `ON DELETE SET NULL`;
- `path`, `referrer`;
- `occurred_at`, `created_at`.

Indexes cover `occurred_at`, `(event_type, occurred_at)`, `(visitor_id, occurred_at)`, and
`(session_id, occurred_at)`. Those indexes match the admin dashboard's time-window aggregations.

### How the admin dashboard counts things

`Backend/src/modules/admin/dashboard.model.js:8-18` computes:

- visitors = distinct `visitor_id` among `page_view`;
- sessions = distinct `session_id` among `page_view`;
- page views = count of `page_view`;
- logins = count of `login`;
- signups = count of `register`.

The daily series uses `Asia/Kolkata` dates (`dashboard.model.js:51-100`). Orders/GMV come from the
`orders` table, not analytics.

### Facts and limits

- Visitors are visitor IDs, not guaranteed humans. Clearing localStorage creates a new visitor.
- A private/incognito session gets a new visitor ID.
- A browser with JavaScript disabled sends no page views.
- A bot that executes JavaScript can be counted.
- A page refresh counts as another page view; consecutive identical routes are suppressed only
  within one SPA lifetime.
- Query strings are removed, so campaign/UTM attribution is not preserved in `path`; only external
  referrer hostname is stored.
- Page views are not linked to `user_id`, even for signed-in users. Only login/register events carry
  a user id.
- There is no retention job, consent management, bot filtering, or IP-based geo/device data.
- The public analytics endpoint relies on UUID validation and the global rate limiter; it is not
  authenticated.
- `insertEvents` batches rows, but the frontend currently sends one event per navigation rather
  than filling the 20-event batch.

For an interview, the crisp version is: **client-side route tracking with persistent visitor and
rolling session IDs, an unauthenticated batched insert endpoint, and SQL aggregations over an
indexed event table. No third-party analytics and no IP/user-agent collection.**

## Q5. What is in the backend `admin` module, and what should be remembered?

`Backend/src/modules/admin/` is the admin API surface, not the seller API. All routes are protected
at router level with `authenticate` + `authorize('admin')` (`routes.js:27`).

### Files

- `routes.js` - all admin endpoints.
- `controller.js` - HTTP parsing/status and response envelopes.
- `validation.js` - dashboard query validation.
- `catalog.validation.js` - category, product, homepage, and upload validation.
- `catalog.service.js` - category/product/homepage operations and image presigning.
- `catalog.model.js` - SQL for categories, product lists, seller product stats, archive, featuring.
- `dashboard.service.js` - maps raw dashboard metrics into API shape.
- `dashboard.model.js` - six analytics/sales/catalog SQL queries.
- `seller.service.js` - admin-side seller detail and message wrappers.

### Cross-module reuse

The admin module deliberately reuses the sellers domain:

- `routes.js` imports `listQuery`, `sellerParams`, `sellerMessageBody`, and `moderateBody` from
  `Backend/src/modules/sellers/validation.js`.
- `controller.js` uses `Backend/src/modules/sellers/service.js` for seller list/moderate and
  `Backend/src/modules/admin/seller.service.js` for detail/messages.
- `admin/seller.service.js` uses `sellers/model.js`, `sellers/presenter.js`, and
  `sellers/message.service.js`.

This avoids duplicating seller application rules just because an admin is the caller. The cost is
that the admin module is coupled to the sellers module's validation and presenter contracts.

### Admin behaviors worth knowing

- Dashboard accepts only `days=7|30|90` (`validation.js:3-11`).
- Dashboard runs traffic, orders, sellers, catalog, daily series, and top products in parallel
  (`dashboard.model.js:6-130`).
- Top products are based on paid, non-cancelled orders and grouped by product snapshot fields.
- Categories are ordered by `position`, then name.
- Category slug generation retries suffixes `-2` through `-50` and then uses a short id fallback.
- Admin category image keys must start with `categories/` (`catalog.validation.js:10-19`).
- Admin upload usage is `category` or `homepage`; the prefix is chosen in
  `catalog.service.js:29-38`.
- Product archive sets `status='archived'` and `is_featured=false`.
- Only active products can be featured; `setProductFeatured` returns a `blocked` marker if the
  condition fails (`catalog.model.js:209-222`).
- Admin seller detail returns the store plus SQL stats, while the product rows are fetched
  separately through `GET /admin/products?sellerId=...&page&limit` to avoid loading a large catalog
  in one response.
- Admin dashboard does not include review/return moderation queues; those were intentionally
  retired and are seller-owned.
- There is no admin order-management UI/API. This is a scope decision, not an accidental omission.

### Design findings

- The module has two validation files because dashboard validation and merchandising validation
  grew separately. That is understandable, but it breaks the otherwise consistent "one
  validation.js per module" convention. A future cleanup could either name them
  `dashboard.validation.js` and `catalog.validation.js` explicitly or keep one file with clear
  sections.
- `admin/seller.service.js` is an admin-facing orchestration layer, while seller listing and
  moderation still live in `sellers/service.js`. This is pragmatic reuse, but the boundary is not
  perfectly symmetric.
- The admin product list uses a correlated subquery for the primary image key. For 20 rows per page
  it is fine; for large exports it would be better as a lateral join or a dedicated cover-image
  column/index.
- The upload endpoint validates the declared size only. It does not prove the browser uploaded that
  many bytes.

### Likely questions

- Why is `authorize('admin')` enough here? Because every admin route is global admin, not
  record-owned. Seller ownership checks are a seller-domain concern.
- Why does admin reuse seller validation? To keep approval/message rules defined once.
- Why is the dashboard query in a model? To keep SQL out of controllers/services.
- Why is GMV based on `payment_status='paid' AND status<>'cancelled'`? To exclude unpaid holds and
  cancelled orders from revenue.

## Q6. Why are `auth-action-token.model.js` and `refresh-token.model.js` separate, and how does auth work?

### The naming

`auth-action-token.model.js` models the `auth_action_tokens` table. The name is generic because the
table stores one-time tokens that authorize a specific account action. Today there are exactly two
types:

- `email_verification`;
- `password_reset`.

It is not named `email-verification-token.model.js` because it also owns password-reset tokens. The
`type` column and its check constraint keep the two flows distinct.

`refresh-token.model.js` models `refresh_tokens`, which are session credentials, not one-time
actions.

### Why not one table?

They have different lifecycles and different security semantics.

| Concern                 | Refresh token                             | Auth action token                                                        |
| ----------------------- | ----------------------------------------- | ------------------------------------------------------------------------ |
| Purpose                 | Keep a signed-in session alive            | Prove control of an email / authorize a reset                            |
| Lifetime                | 7 days by default                         | 24 hours for verification; 60 minutes for reset                          |
| Reuse                   | Rotated on every refresh                  | One-time consume                                                         |
| Storage                 | SHA-256 hash in `refresh_tokens`          | SHA-256 hash in `auth_action_tokens`                                     |
| Revocation              | Individual logout and revoke-all on reset | Mark consumed; new token invalidates older ones                          |
| Device/session metadata | User agent and IP stored                  | Not stored                                                               |
| Unique constraints      | Token hash unique; many sessions per user | Token hash unique; one active token per user/type (application-enforced) |
| Delivery                | httpOnly cookie                           | Link in an email                                                         |
| Rotation                | Yes, atomic claim-and-replace             | No rotation; consume and replace on a new request                        |

Combining them would force nullable columns, mixed retention, and conflated constraints. It would
also make it easier to accidentally accept a refresh token where an action token is expected. The
current design keeps the security model obvious. Separate JWT secrets and `type` claims add another
barrier.

### Auth data model

From `Backend/migration/1796732160689_create-identity-tables.cjs`:

- `users` has email, password hash, role (`customer|seller|admin`), status (`active|suspended`),
  `email_verified_at`, `last_login_at`.
- `refresh_tokens` stores the token id (`jti`), user, SHA-256 hash, user agent, IP, expiry, and
  revocation timestamp. The token id is the same UUID used in the JWT `jti`.
- `seller_profiles` and `addresses` are also created here but are separate identity concerns.

From `Backend/migration/1797010000000_create-auth-action-tokens.cjs`:

- `auth_action_tokens` stores id, user, type, SHA-256 hash, expiry, and consumed timestamp.
- Only `email_verification` and `password_reset` are allowed.
- The token hash is unique.

### Token utilities

`Backend/src/utils/tokens.js`:

- signs access and refresh JWTs with different secrets;
- adds `type: 'access'` or `type: 'refresh'` and verifies that claim (`verifyTypedToken`);
- sets issuer/audience;
- derives refresh expiry from TTL, default 7 days;
- creates the httpOnly, `SameSite=Lax`, production-secure refresh cookie scoped to
  `/api/v1/auth`;
- maps JWT payload to `{ id, role, email }`.

Access token default: 15 minutes. Refresh token default: 7 days.

### Registration flow

`Backend/src/modules/auth/service.js:79-117`:

1. Validate body with zod.
2. Hash the password with bcrypt.
3. Open a transaction:
   - check for an existing email;
   - create the user;
   - read the profile;
   - issue access + refresh tokens;
   - store the refresh token hash.
4. Commit and return the session.
5. Fire-and-forget a verification email and a `register` analytics event.

The controller (`controller.js:23-27`) sets the refresh token as an httpOnly cookie and returns the
user plus access token. The refresh token is never returned in the JSON body.

### Login flow

`service.js:119-144`:

1. Look up the user by email.
2. Run bcrypt comparison when the user exists; use `false` immediately when the user is absent. The
   response message is deliberately generic, but login timing is not fully constant-time and can
   still differ for unknown accounts.
3. Reject bad credentials with the same message.
4. Reject suspended accounts.
5. If `EMAIL_VERIFICATION_REQUIRED=true`, reject unverified accounts.
6. Touch `last_login_at`.
7. Issue a new access + refresh pair and record a login event.

Registration itself still issues a session even when verification is required; the login gate is
the enforcement point. That is a real behavioral nuance: enabling verification does not prevent the
registration response from containing tokens. If strict "no session until verified" is required,
registration would need to skip token issuance or the frontend would need to ignore the session.

### Access authentication

`Backend/src/middleware/auth.js` extracts `Bearer <token>`, verifies the access JWT, and sets
`req.user`. It does not hit the database. Consequences:

- Fast and stateless.
- Role/email claims are snapshots from token issue time.
- Suspension or role changes are not enforced until the access token expires or the client
  refreshes.
- Only endpoints that require it use `authenticate`; public endpoints can use `optionalAuth`.

### Refresh flow and rotation

`service.js:146-198`:

1. Read the refresh cookie.
2. Verify the refresh JWT and type; require `jti`.
3. In a transaction, `claimForRotation` updates the old row only if:
   - id matches `jti`;
   - user matches `sub`;
   - token hash matches;
   - it is not revoked;
   - it has not expired.
4. Because the update is atomic, only one concurrent refresh can claim the old token.
5. Re-load the user and reject missing/suspended accounts.
6. Issue a new refresh token and access token, inserting a new refresh row.
7. Commit. The controller sets the new cookie.

There is no refresh-token family/reuse detection. If a rotated token is replayed, it is rejected
because it is revoked, but the system does not automatically revoke the descendant session. That is
a hardening opportunity, not a current feature.

### Logout

`service.js:200-218` verifies the cookie if possible, revokes the matching refresh row, and the
controller clears the cookie even if the token is already expired or malformed. This is a
single-session logout, not "log out all devices."

### Email verification

1. Register (or resend) creates a random 32-byte token with `crypto.randomBytes(32)`.
2. Only the SHA-256 hash is stored.
3. `createActionToken` invalidates any previous active token of the same user/type and inserts the
   new one in a transaction (`service.js:23-40`).
4. The email contains a frontend URL: `/verify-email?token=...`
5. The frontend posts the token to `POST /auth/verify-email`.
6. `consume` atomically marks the token consumed only if it is unused and unexpired
   (`auth-action-token.model.js:26-39`).
7. `markEmailVerified` runs in the same transaction.
8. A welcome email is queued fire-and-forget.

Verification does not create an auth session. The UI either continues with the matching signed-in
account or asks the user to sign in. Expired links are rejected with `invalid_action_token`.

### Forgot/reset password

`forgotPassword` (`service.js:265-286`) always returns `{ sent: true }`, even for unknown/inactive
accounts. That prevents account enumeration. For an active account it:

- creates a `password_reset` action token (60-minute default);
- invalidates the previous reset token;
- queues a reset email linking to `/reset-password?token=...`.

`resetPassword` (`service.js:288-320`):

1. Hashes the new password before opening the transaction.
2. Consumes the reset token atomically.
3. Updates the password.
4. Marks the email verified as a side effect.
5. Revokes all refresh tokens for the user, forcing other sessions to sign in again.
6. Queues a "password changed" email.

### TTL and configuration

- `EMAIL_VERIFICATION_REQUIRED` defaults to `false`.
- `EMAIL_VERIFICATION_TTL_MINUTES` defaults to `1440` (24 hours).
- `PASSWORD_RESET_TTL_MINUTES` defaults to `60`.
- Refresh TTL defaults to `7d`.
- Access TTL defaults to `15m`.
- Cookies are `httpOnly`, `SameSite=Lax`, and `secure` only in production, with path
  `/api/v1/auth`.

### Code-level findings

- `authActionTokenModel.deleteExpired()` exists but is not called anywhere in `Backend/src`.
  Expired/consumed action tokens therefore accumulate until manual cleanup or a future job. Refresh
  tokens also have no cleanup job.
- `resetPassword` marks the email verified. This is convenient but couples password reset to email
  verification; make sure that is intentional.
- `resendVerification` returns success for unknown/verified/inactive accounts, which is good for
  enumeration resistance but means the caller cannot distinguish "sent" from "no action needed."
- The access token is stateless, so role changes are delayed until refresh. This is normal but must
  be stated honestly.
- `claimForRotation` is race-safe for a single token. It does not implement family-wide replay
  detection.
- Registration issues tokens even when verification is required. The login gate is the only
  enforcement point.
- Email sending failures are caught and logged; registration/login/password reset do not fail
  because the mail provider is down. For verification-required accounts, that can leave a user
  unable to log in until resend works.

### Likely questions

- Why hash refresh tokens instead of storing raw JWTs? A database leak then does not expose usable
  session tokens.
- Why use JWT access tokens but opaque hashed refresh tokens? Access is stateless and fast; refresh
  needs revocation/rotation and is checked against the database.
- Why random action tokens instead of JWTs? They must be one-time, revocable, and consumed in SQL.
  A self-contained JWT cannot be marked consumed without a database anyway.
- Why are access and refresh secrets separate? A token type confusion or one-secret leak should not
  let a refresh token be accepted as an access token.
- Why does refresh use a transaction? The old token claim and new token insertion must be atomic.
- Why does `authenticate` not query the user table? To keep requests stateless; the tradeoff is
  delayed revocation.
- What happens if two tabs refresh at once? One atomic claim wins; the other gets
  `invalid_refresh_token` and should recover by retrying/redirecting to login. The frontend's
  single-flight refresh is designed to avoid this in normal use.

## Verification checklist for Q1-Q6

- `env.js` loads, validates, and normalizes env; `db.js` owns pool/query/transaction.
- Infrastructure is provider code; config is values.
- Presigned PUT goes browser -> MinIO; database stores only keys; public prefixes are readable;
  the API never proxies file bytes.
- `requestId` is the file; middleware order matters for the raw Razorpay webhook.
- Analytics is first-party route tracking plus SQL aggregation, not a third-party product.
- Admin routes are globally admin-guarded and reuse seller/catalog domains.
- Refresh tokens and action tokens are separate because they have different lifecycles,
  constraints, and security models.
