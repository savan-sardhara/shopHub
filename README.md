# ShopHub

ShopHub is a full-stack, multi-vendor marketplace for India. It combines a customer
storefront, a seller centre, and an admin back office in one Angular application, backed by a
modular Express API, PostgreSQL, MinIO object storage, RabbitMQ, SMTP email, and Razorpay.

The project is intentionally built as a **bounded modular monolith**: domain features own their
routes, controllers, services, SQL, and validation, while external providers live behind small
infrastructure adapters. This keeps the codebase understandable without giving up the operational
shape of a larger marketplace.

> **Project status (December 2026):** Marketplace Phase 1 and admin storefront merchandising are
> complete. Marketplace Phase 2 (commission snapshots and broader admin operations) has not
> started. Razorpay test-mode capture and refunds have been verified; a public webhook smoke test
> through a tunnel is still pending.

Mermaid diagrams render directly on GitHub and in editors with Mermaid support. The diagrams in
this README describe the current implementation, not aspirational architecture.

## Contents

- [What the application does](#what-the-application-does)
- [System architecture](#system-architecture)
- [Repository layout](#repository-layout)
- [Quick start](#quick-start)
- [Demo accounts](#demo-accounts)
- [Backend architecture](#backend-architecture)
- [Frontend architecture](#frontend-architecture)
- [Database](#database)
- [Object storage and images](#object-storage-and-images)
- [Orders, inventory, and checkout](#orders-inventory-and-checkout)
- [Payments and refunds](#payments-and-refunds)
- [Returns](#returns)
- [Email and queueing](#email-and-queueing)
- [Reviews, notifications, reports, and messaging](#reviews-notifications-reports-and-messaging)
- [API overview](#api-overview)
- [Security and data rules](#security-and-data-rules)
- [Configuration](#configuration)
- [Development commands](#development-commands)
- [Testing](#testing)
- [Known limitations and roadmap](#known-limitations-and-roadmap)
- [Documentation](#documentation)

## What the application does

| Persona  | Main capabilities                                                                                                                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer | Browse categories and search, filter/sort products, save a local wishlist, use a guest bag, check out with an address, pay with Razorpay, track orders, cancel/retry payments, review delivered purchases, request returns, report products |
| Seller   | Apply for a store, manage products and uploaded images, publish drafts, fulfil paid orders, issue pre-shipment refunds, handle returns/reviews, view payments/refunds, message ShopHub, configure store policies and stock alerts           |
| Admin    | Review seller applications, message approved sellers, review product reports, curate the homepage/categories/featured products, and inspect traffic/order/catalog KPIs                                                                      |

The marketplace currently settles payments at the platform level. Seller payments and refunds are
visibility surfaces, not a payout ledger.

## System architecture

```mermaid
flowchart LR
    subgraph Clients [Customer, seller, and admin clients]
        Browser["Browser<br/>Angular 22 SPA"]
        SSR["Angular SSR renderer<br/>Node / Express"]
    end

    subgraph Platform [ShopHub application]
        API["Express 5 API<br/>/api/v1"]
        Worker["Email worker<br/>in-process consumer"]
        Queue["Queue adapter<br/>memory or RabbitMQ"]
        Mailer["Mailer adapter<br/>console or SMTP"]
    end

    subgraph Infrastructure [Infrastructure]
        PG[("PostgreSQL 16<br/>marketplace data")]
        MinIO[("MinIO / S3<br/>shop-hub bucket")]
        Rabbit[("RabbitMQ<br/>email jobs")]
        SMTP["SMTP provider"]
        Razorpay["Razorpay<br/>orders, payments, refunds, webhooks"]
    end

    Browser -->|"HTML, JS, CSS"| SSR
    SSR -->|"SSR catalog reads"| API
    Browser -->|"JSON /api/v1<br/>Bearer access token + cookies"| API
    Browser -->|"presigned PUT / public GET"| MinIO
    Browser -->|"Checkout.js"| Razorpay

    API -->|"node-postgres pool<br/>SQL transactions"| PG
    API -->|"S3 API<br/>internal endpoint"| MinIO
    API -->|"email.send jobs"| Queue
    Queue -->|"RabbitMQ mode"| Rabbit
    Rabbit --> Worker
    Queue -->|"memory mode"| Worker
    Worker -->|"rendered HBS email"| Mailer
    Mailer --> SMTP
    API -->|"server-to-server"| Razorpay
    Razorpay -->|"signed webhook<br/>raw request body"| API
```

Key boundaries:

- The frontend never writes directly to PostgreSQL.
- Browser uploads go directly to MinIO using presigned PUT URLs; file bytes do not stream through
  the API.
- Catalog image reads use public MinIO URLs. Private assets use short-lived presigned GET URLs.
- Razorpay secrets and webhook verification stay on the backend.
- Auth emails are queued. Payment notices are fire-and-forget mailer calls and do not block payment
  state changes.

### Technology stack

| Layer               | Technology                                                                        |
| ------------------- | --------------------------------------------------------------------------------- |
| Frontend            | Angular 22 standalone components, signals, RxJS, Tailwind CSS v4, SSR via Express |
| Backend             | Node.js CommonJS, Express 5, zod, `pg`, `node-pg-migrate`, pino                   |
| Database            | PostgreSQL 16                                                                     |
| Object storage      | MinIO through AWS SDK v3 S3 clients                                               |
| Queue               | In-memory adapter or RabbitMQ (`amqplib`)                                         |
| Email               | Handlebars templates plus console/SMTP mailer adapters                            |
| Payments            | Razorpay Standard Checkout with a local stub adapter                              |
| Local orchestration | Docker Compose for PostgreSQL, MinIO, RabbitMQ, and the backend                   |

## Repository layout

```text
Shop-Hub/
  Backend/
    src/
      config/          env validation and PostgreSQL pool/transaction helpers
      middleware/      auth, authorization, validation, rate limiting, errors
      modules/         bounded feature modules
      infra/           storage, mailer, queue, payment adapters
      events/          in-process domain event names and bus
      routes/          /api/v1 router composition
    migration/         timestamped node-pg-migrate migrations
    seed/              marketplace, mailbox, and legacy seeds
    scripts/           Docker start, storage bootstrap, seed entrypoints
    index.js           process bootstrap and background workers
    app.js             Express wiring
  frontend/
    src/app/
      core/            auth state, interceptors, guards, models, services
      shared/          reusable UI such as price pipe, product card, dialogs
      layouts/         storefront, account, seller, and admin shells
      modules/         feature modules and lazy routes
    src/environments/  absolute API URLs for SSR and browser use
    src/styles.css     Tailwind v4 theme tokens
  docs/
    ARCHITECTURE.md    source of truth for architecture and decisions
    PHASED-ROADMAP.md  marketplace roadmap
    design/            ShopHub design-system artifacts
  products/            root product dataset used by the marketplace seed
  docker-compose.yml   PostgreSQL, MinIO, RabbitMQ, backend
  .env.example         Compose environment template
  AGENTS.md             contributor/architecture working notes
```

The repository is a **single git repo**. `frontend/` is tracked by the root repository and does
not contain its own `.git`.

## Quick start

### Prerequisites

- Docker Desktop with Docker Compose
- Node.js 22+ and npm 11+ for the Angular app
- A free local port for the frontend (`4200`) and backend (`3000`)

### 1. Configure environment

From the repository root:

```bash
cp .env.example .env
```

For a local run without a real mailbox, set the root `.env` mail driver to console:

```dotenv
MAIL_DRIVER=console
```

If you use SMTP, provide `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and
`SMTP_PASSWORD` instead. Compose overrides `Backend/.env`, and empty Compose values also override
backend values.

### 2. Start infrastructure and the backend

```bash
docker compose up --build -d
```

The backend container waits for dependencies, applies migrations, bootstraps the MinIO bucket,
then starts the development server. Check progress with:

```bash
docker compose ps
docker compose logs -f backend
```

### 3. Start the Angular frontend

The frontend is not containerized.

```bash
cd frontend
npm install
npm start
```

Open <http://localhost:4200>. The API is available at <http://localhost:3000/api/v1> and health
checks are at `/health` and `/health/ready`.

### 4. Seed the marketplace demo (optional, destructive)

The marketplace seed replaces all mutable development data. It is safe only for a disposable
database.

```bash
docker compose exec backend npm run seed
```

This creates the admin, 8 sellers, 20 customers, 8 departments, 169 products, 599 product images,
orders/payments/refunds/returns/reviews, carts, analytics, and homepage configuration. For seed
details and held-back products, see [Backend/seed/marketplace/README.md](Backend/seed/marketplace/README.md).

### Local services

| Service             | URL / port                           |
| ------------------- | ------------------------------------ |
| Storefront          | <http://localhost:4200>              |
| Backend API         | <http://localhost:3000/api/v1>       |
| Backend liveness    | <http://localhost:3000/health>       |
| Backend readiness   | <http://localhost:3000/health/ready> |
| PostgreSQL          | `localhost:5432`                     |
| MinIO S3 API        | <http://localhost:9000>              |
| MinIO console       | <http://localhost:9001>              |
| RabbitMQ AMQP       | `localhost:5672`                     |
| RabbitMQ management | <http://localhost:15672>             |

### Running the backend outside Docker

Use this when you want the backend to hot-reload directly on the host:

```bash
docker compose up -d postgres minio rabbitmq
cd Backend
npm install
npm run migrate:up
npm run storage:bootstrap
npm run dev
```

Set `Backend/.env` for that mode. `DATABASE_URL` takes precedence over individual `PG*` values.

## Demo accounts

The marketplace seed uses `SEED_PASSWORD` or the default `Password123!`.

| Role     | Email                           | Notes                              |
| -------- | ------------------------------- | ---------------------------------- |
| Admin    | `admin@shophub.local`           | Admin console at `/admin`          |
| Seller   | `sanjay.iyer@kitchenalmanac.in` | Kitchen Almanac, approved seller   |
| Customer | `asha.verma@gmail.com`          | Seeded customer with order history |

Additional sellers and customers are listed in the seed README. Yopmail profiles can be created
with `npm run seed:mailbox`; open inboxes at `https://yopmail.com/en/?mohan-sh@yopmail.com`.

## Backend architecture

The backend is a CommonJS modular monolith. `index.js` boots the process and starts workers;
`app.js` wires Express; `src/routes/index.js` mounts feature routers under `/api/v1`.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant R as Express route
    participant V as validate middleware
    participant G as auth / authorize
    participant H as Controller
    participant S as Service
    participant M as Model
    participant DB as PostgreSQL

    C->>R: HTTP request
    R->>V: Parse body/query/params with zod
    V->>G: Validated values
    G->>H: Authenticated request context
    H->>S: Business operation
    S->>M: SQL call
    M->>DB: Parameterized query or transaction
    DB-->>M: Rows
    M-->>S: Data
    S-->>H: Domain result
    H-->>C: { success: true, data, meta? }
```

Layer rules:

- `routes` declare URL, middleware, and controller binding.
- `controller` handles HTTP parsing and status codes.
- `service` owns business rules and throws `ApiError`.
- `model` owns raw SQL. Services must not contain SQL.
- `validation.js` holds zod schemas; controllers read `req.validated.body/query/params`.
- Services may call another module's service, never another module's model.
- External SDKs are imported only through `src/infra`.

### Feature modules

| Module                 | Responsibility                                                              |
| ---------------------- | --------------------------------------------------------------------------- |
| `example`              | Reference CRUD and convention example                                       |
| `auth`                 | Register, login, refresh rotation, logout, verification, password reset     |
| `users`                | Customer profile and address CRUD                                           |
| `sellers`              | Applications, approved store profile/settings, seller/admin message threads |
| `seller-products`      | Approved-seller product CRUD, stock, images, archive/restore                |
| `catalog`              | Public categories/products, filters, related products, stock reservation    |
| `cart`                 | Guest/user carts, guest-cart merge, cart validation                         |
| `orders`               | Transactional checkout, snapshots, order history and status                 |
| `payments`             | Razorpay/stub adapter use, verification, webhooks, expiry, refunds          |
| `reviews`              | Purchase-gated reviews, votes, seller replies                               |
| `returns`              | Post-delivery return requests, seller decisions, refunds                    |
| `seller-orders`        | Seller fulfilment, payments/refunds visibility                              |
| `seller-notifications` | Unread-since-last-visit order/review/return badges                          |
| `product-reports`      | Customer product reports and admin triage                                   |
| `analytics`            | Anonymous first-party page-view ingestion                                   |
| `homepage`             | Public homepage config resolved from admin-managed sections                 |
| `admin`                | Dashboard, seller moderation, storefront/category/product controls          |

### API conventions

- Base path: `/api/v1`
- Success envelope: `{ "success": true, "data": ... }`
- Lists: `meta: { page, limit, total, totalPages }`
- Error envelope: `{ "success": false, "error": { "message", "details"?, "requestId"? } }`
- Request IDs are accepted through `X-Request-Id` and echoed in responses/errors.
- Validation uses zod and returns HTTP 400 with issue details.
- Authentication is a Bearer access token; refresh rotation uses an httpOnly cookie scoped to
  `/api/v1/auth`.
- Protected API calls from the frontend use `withCredentials` where cookies are relevant.
- Catalog reads and homepage reads are public. Seller and admin routes are role-guarded.

Example success response:

```json
{
  "success": true,
  "data": {
    "id": "01a26f3e-9aaf-7c1e-99ab-12c45d67e890"
  }
}
```

### Authentication and roles

There is one `users` table with roles `customer | seller | admin`, plus a one-to-one
`seller_profiles` row for store data.

- Passwords use bcrypt.
- Access tokens are short-lived JWTs; refresh tokens rotate atomically.
- Refresh-token hashes are stored in PostgreSQL; raw tokens are not.
- Reports include explicit JWT `type` claims.
- Approved sellers receive role `seller`; rejected applications are demoted to `customer`.
- `/seller` and `/admin` are guarded layouts in Angular and guarded route groups in Express.
- Email verification and password-reset tokens are random, single-use, SHA-256 hashed, and TTL
  bounded.

## Frontend architecture

The Angular application is feature-based and uses standalone components, lazy `loadChildren`
routes, signals, and route-level guards.

```text
src/app/
  core/
    auth/          auth state, interceptor, refresh handling
    guards/        auth, guest, role guards
    http/          error interceptor
    models/        API-aligned TypeScript models
    analytics/     browser-only anonymous traffic tracking
    wishlist/      local-storage saved products
    payments/      Razorpay Checkout.js wrapper
  shared/ui/       price pipe, product card, confirm/reason dialog
  layouts/
    storefront-layout/
    account-layout/
    seller-layout/
    admin-layout/
  modules/
    home/ catalog/ search/ wishlist/ cart/ orders/ auth/ account/
    reviews/ returns/ seller/ admin/
```

### Main routes

| Area              | Routes                                                                                                                                                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storefront        | `/`, `/shop`, `/search`, `/product/:slug`                                                                                                                                                                                                    |
| Shopping          | `/cart`, `/checkout`, `/wishlist`                                                                                                                                                                                                            |
| Auth              | `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`                                                                                                                                                                |
| Customer account  | `/account`, `/orders`, `/orders/:id`                                                                                                                                                                                                         |
| Seller onboarding | `/seller/apply`                                                                                                                                                                                                                              |
| Seller console    | `/seller`, `/seller/products`, `/seller/products/new`, `/seller/products/:id/edit`, `/seller/orders`, `/seller/returns`, `/seller/reviews`, `/seller/payments`, `/seller/refunds`, `/seller/reports`, `/seller/messages`, `/seller/settings` |
| Admin console     | `/admin`, `/admin/homepage`, `/admin/categories`, `/admin/products`, `/admin/sellers`, `/admin/sellers/:id`, `/admin/reports`                                                                                                                |

Public home, catalog, search, and product detail use `RenderMode.Server`. Browser-session-dependent
pages use `RenderMode.Client`: auth pages, cart/checkout/orders/wishlist, account, seller, and admin.
SSR calls the absolute `environment.apiUrl`, so the backend must be reachable while running
`ng serve` or the SSR build.

### State and HTTP behavior

- Auth state is signal-based with a small `localStorage` hint; session restore is skipped unless
  the hint exists.
- The auth interceptor attaches the Bearer token only to `environment.apiUrl` requests. This is
  required so presigned MinIO uploads remain unsigned.
- A 401 triggers one single-flight refresh and one retry.
- The storefront header waits for hydration before showing session-dependent UI to avoid SSR
  mismatches.
- The guest cart uses an httpOnly cookie and is merged into the authenticated cart on login.
- Wishlist is browser-local (`shophub_wishlist`) and is not synced to the account.
- Analytics is browser-only, skips `/admin` and `/seller`, strips query/hash, and batches page
  views with `keepalive`.

### Design system

The UI follows the **ShopHub — Editorial Commerce** design system:

- Display font: Newsreader
- UI/body font: Manrope
- SKU/order reference font: Source Code Pro
- Warm canvas, deep forest primary, terracotta accent, citrus highlight
- Hairline borders, restrained shadows, 8px spacing rhythm
- INR formatting with Indian digit grouping

Tokens are mapped into Tailwind v4 `@theme` in `frontend/src/styles.css`.

## Database

PostgreSQL is the only application database. The backend connects through a `pg` connection pool
in `Backend/src/config/db.js`; there is no ORM.

- `DATABASE_URL` wins when configured. Otherwise `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, and
  `PGDATABASE` are used.
- Compose connects the backend to `postgres:5432`; host-based development uses `localhost:5432`.
- Transactions use the `withTransaction` helper: `BEGIN`, handler, `COMMIT`; any error triggers
  `ROLLBACK` and releases the client.
- Migrations are managed by `node-pg-migrate` in `Backend/migration/` and tracked in
  `pgmigrations`.
- Migrations are immutable once applied. Add a new timestamped migration instead of editing an
  old one.
- Application IDs are UUID v7 generated in app code. PostgreSQL 16 does not provide native
  `uuidv7()`, so migration-only backfills use `gen_random_uuid()` where necessary.
- Money is stored as integer paise plus an ISO currency column; no floating-point money.

### Schema overview

The application has 25 domain tables plus the `pgmigrations` ledger:

| Area                   | Tables                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------- |
| Reference              | `examples`                                                                              |
| Identity               | `users`, `seller_profiles`, `addresses`, `refresh_tokens`, `auth_action_tokens`         |
| Catalog                | `categories`, `products`, `product_images`                                              |
| Commerce               | `carts`, `cart_items`, `orders`, `order_items`, `order_status_history`                  |
| Money                  | `payments`, `refunds`, `payment_webhook_events`                                         |
| Engagement             | `product_reviews`, `review_votes`, `return_requests`, `product_reports`                 |
| Marketplace operations | `seller_messages`, `seller_notification_views`, `analytics_events`, `homepage_settings` |

### Identity and catalog relationships

```mermaid
erDiagram
    users ||--o| seller_profiles : owns
    users ||--o{ addresses : has
    users ||--o{ refresh_tokens : receives
    users ||--o{ auth_action_tokens : requests

    categories ||--o{ categories : parent_of
    categories ||--o{ products : contains
    seller_profiles |o--o{ products : lists
    products ||--o{ product_images : has

    users {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar role
        varchar status
        timestamptz email_verified_at
        timestamptz created_at
    }

    seller_profiles {
        uuid id PK
        uuid user_id FK
        varchar store_name
        varchar store_slug UK
        varchar status
        int order_processing_days
        int return_window_days
        boolean notify_new_orders
        boolean notify_low_stock
    }

    addresses {
        uuid id PK
        uuid user_id FK
        varchar full_name
        varchar phone
        varchar line1
        varchar city
        varchar state
        varchar postal_code
        boolean is_default
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        char token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
    }

    auth_action_tokens {
        uuid id PK
        uuid user_id FK
        varchar type
        char token_hash UK
        timestamptz expires_at
        timestamptz consumed_at
    }

    categories {
        uuid id PK
        uuid parent_id FK
        varchar name
        varchar slug UK
        varchar image_key
        int position
        boolean is_active
    }

    products {
        uuid id PK
        uuid category_id FK
        uuid seller_id FK
        varchar brand
        varchar title
        varchar slug UK
        text description
        int price_paise
        int compare_at_price_paise
        char currency
        int stock_quantity
        varchar status
        boolean is_featured
        jsonb attributes
    }

    product_images {
        uuid id PK
        uuid product_id FK
        varchar storage_key
        varchar alt_text
        int position
    }
```

### Commerce and payment relationships

```mermaid
erDiagram
    users ||--o{ carts : owns
    users ||--o{ orders : places
    carts ||--o{ cart_items : contains
    products ||--o{ cart_items : added_as
    orders |o--o| carts : originated_from
    orders ||--o{ order_items : contains
    products ||--o{ order_items : snapshotted_as
    orders ||--o{ order_status_history : records
    orders ||--o{ payments : attempts
    payments ||--o{ refunds : has
    orders ||--o{ return_requests : may_have
    order_items |o--o| return_requests : returned_by
    users ||--o{ return_requests : requests
    seller_profiles |o--o{ return_requests : fulfils
    refunds |o--o| return_requests : settles

    carts {
        uuid id PK
        uuid user_id FK
        char guest_token_hash UK
        timestamptz expires_at
    }

    cart_items {
        uuid id PK
        uuid cart_id FK
        uuid product_id FK
        int quantity
    }

    orders {
        uuid id PK
        varchar order_number UK
        uuid user_id FK
        uuid cart_id FK
        varchar status
        varchar payment_status
        char currency
        int subtotal_paise
        int shipping_paise
        int total_paise
        int item_count
        jsonb shipping_address
        timestamptz payment_expires_at
        timestamptz placed_at
    }

    order_items {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        varchar product_slug
        varchar title
        varchar brand
        varchar image_key
        int unit_price_paise
        int quantity
        int line_total_paise
    }

    order_status_history {
        uuid id PK
        uuid order_id FK
        varchar from_status
        varchar to_status
        varchar note
        uuid created_by FK
    }

    payments {
        uuid id PK
        uuid order_id FK
        varchar provider
        varchar provider_order_id UK
        varchar provider_payment_id UK
        int amount_paise
        char currency
        varchar status
        varchar method
        timestamptz expires_at
        timestamptz captured_at
    }

    refunds {
        uuid id PK
        uuid payment_id FK
        varchar provider_refund_id UK
        int amount_paise
        varchar status
        varchar reason
        uuid created_by FK
        timestamptz processed_at
    }

    return_requests {
        uuid id PK
        varchar return_number UK
        uuid order_id FK
        uuid order_item_id FK
        uuid user_id FK
        uuid seller_id FK
        uuid product_id FK
        int quantity
        varchar reason
        varchar status
        varchar resolution_note
        int refund_amount_paise
        uuid refund_id FK
    }
```

`payment_webhook_events` is independent of the relationship graph: it stores `event_id` uniquely,
the event type, and the raw provider payload for idempotency and replay safety.

### Reviews, messages, reports, and analytics relationships

```mermaid
erDiagram
    products ||--o{ product_reviews : receives
    users ||--o{ product_reviews : writes
    order_items |o--o| product_reviews : unlocks
    product_reviews ||--o{ review_votes : voted_on
    users ||--o{ review_votes : casts

    products ||--o{ product_reports : reported
    users ||--o{ product_reports : reports
    seller_profiles |o--o{ product_reports : attributed

    seller_profiles ||--o{ seller_messages : thread
    users |o--o{ seller_messages : sends
    seller_profiles ||--o{ seller_notification_views : tracks
    users |o--o{ analytics_events : actor

    product_reviews {
        uuid id PK
        uuid product_id FK
        uuid user_id FK
        uuid order_item_id FK
        int rating
        varchar title
        text body
        varchar status
        text seller_reply
        timestamptz seller_replied_at
    }

    review_votes {
        uuid id PK
        uuid review_id FK
        uuid user_id FK
        smallint vote
    }

    product_reports {
        uuid id PK
        uuid product_id FK
        uuid reporter_user_id FK
        uuid seller_id FK
        varchar reason
        text details
        varchar status
        text admin_note
    }

    seller_messages {
        uuid id PK
        uuid seller_id FK
        uuid sender_id FK
        varchar sender_role
        text body
        timestamptz created_at
    }

    seller_notification_views {
        uuid seller_id PK
        varchar kind PK
        timestamptz last_seen_at
    }

    analytics_events {
        uuid id PK
        varchar event_type
        uuid visitor_id
        uuid session_id
        uuid user_id FK
        varchar path
        varchar referrer
        timestamptz occurred_at
    }

    homepage_settings {
        boolean id PK
        jsonb config
        timestamptz updated_at
    }
```

### Important database constraints

- Emails are stored lowercase and unique.
- One default address per user is enforced with a partial unique index.
- A cart has exactly one owner: a user or a hashed guest token.
- A cart line is unique per cart/product and limited to 1–10 units.
- Order totals must equal subtotal plus shipping.
- Order line totals must equal unit price multiplied by quantity.
- One review per product/customer; one vote per review/customer.
- One return per order item.
- Review status changes do not delete reviews.
- Product status is constrained to `draft | active | archived`; order status is constrained by the
  payment migration to include `pending_payment`.
- `products.seller_id` is nullable: seeded/platform-owned products coexist with seller-owned
  products. Seller deletion or rejection does not delete catalog rows because the FK is
  `ON DELETE SET NULL`.

### Status values

| Domain          | Values                                                                                  |
| --------------- | --------------------------------------------------------------------------------------- |
| Seller profile  | `pending`, `approved`, `rejected`, `suspended`                                          |
| Product         | `draft`, `active`, `archived`                                                           |
| Order           | `pending_payment`, `placed`, `confirmed`, `packed`, `shipped`, `delivered`, `cancelled` |
| Order payment   | `pending`, `paid`, `failed`, `refunded`                                                 |
| Payment attempt | `created`, `authorized`, `captured`, `failed`, `expired`, `refunded`                    |
| Refund          | `pending`, `processed`, `failed`                                                        |
| Return          | `requested`, `approved`, `rejected`, `refunded`                                         |
| Review          | `published`, `hidden`                                                                   |
| Product report  | `open`, `reviewing`, `resolved`, `dismissed`                                            |

## Object storage and images

MinIO is used through the AWS SDK v3 S3 API. The database stores **object keys**, not permanent
URLs. Public URLs are resolved when presenting API responses.

### Bucket and prefixes

Single bucket: `shop-hub`

| Prefix         | Public read | Used for                                        |
| -------------- | ----------- | ----------------------------------------------- |
| `products/`    | Yes         | Seller product images and seeded catalog images |
| `categories/`  | Yes         | Admin-uploaded category imagery                 |
| `homepage/`    | Yes         | Admin-uploaded homepage hero imagery            |
| `avatars/`     | No          | Reserved for private profile images             |
| `seller-docs/` | No          | Reserved for private seller documents           |
| `orders/`      | No          | Reserved for private order assets               |

Public prefixes are configured in `Backend/src/infra/storage/keys.js`; bootstrap applies a
public-read bucket policy only to those prefixes. Private assets must be read with a presigned GET
URL.

### Two S3 clients

- `S3_ENDPOINT` is the internal endpoint used by the backend for bucket operations
  (`http://minio:9000` in Compose).
- `S3_PUBLIC_ENDPOINT` is the browser-reachable endpoint used when signing URLs
  (`http://localhost:9000` in local development).

Signing with the internal Docker hostname would produce a URL the browser cannot open.

### Presigned upload flow

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant A as ShopHub API
    participant M as MinIO
    participant DB as PostgreSQL

    B->>A: POST /seller/uploads or /admin/uploads<br/>{ filename, contentType }
    A->>A: Validate MIME type, size, and prefix
    A->>M: Sign PutObject with public S3 client
    A-->>B: { key, url, publicUrl, expiresIn }
    B->>M: PUT file bytes directly to presigned URL
    Note over B,M: File bytes never pass through the API
    B->>A: Save product/category/homepage with returned key
    A->>DB: Persist the object key
    A-->>B: Public URL resolved from the key
    B->>M: GET public URL for catalog imagery
```

Rules:

- Upload URLs expire after `S3_UPLOAD_TTL_SECONDS` (default 600 seconds).
- Private read URLs expire after `S3_READ_TTL_SECONDS` (default 900 seconds).
- Product creation accepts 1–4 images; the first image is the cover.
- Product/category/homepage images allow JPEG, PNG, WebP, and AVIF up to 5 MB.
- MinIO CORS is configured with `MINIO_API_CORS_ALLOW_ORIGIN`. This MinIO build returns 501 for
  the S3 `PutBucketCors` API, so it must not be configured that way.
- The marketplace seed uploads images under `products/marketplace/`, `categories/marketplace/`,
  and `homepage/marketplace/`, then prunes stale objects in public prefixes.

## Orders, inventory, and checkout

### Cart behavior

- Adding to cart validates availability but **does not reserve stock**.
- A cart line is limited to 10 units; a cart is limited to 50 distinct products.
- Guest carts use the httpOnly `shophub_cart` cookie scoped to `/api/v1` for 30 days.
- Only the SHA-256 hash of the guest token is stored in `carts.guest_token_hash`.
- Authenticated cart access merges the guest cart into the user cart and clears the guest cart.
- Checkout re-merges the guest cart inside its transaction, so a client cannot rely on an earlier
  header refresh alone.
- Partial checkout accepts `itemIds`; only those lines are ordered and cleared. Remaining lines
  stay in the bag.
- Buy now uses `?buy=<productId>` so the selected guest line survives sign-in and cart merge.

### Checkout transaction

Stock is reserved only when the order is created. The entire critical section runs in one database
transaction.

```mermaid
sequenceDiagram
    autonumber
    participant C as Customer browser
    participant O as Orders API
    participant DB as PostgreSQL
    participant P as Payment service
    participant R as Razorpay

    C->>O: POST /orders { addressId, itemIds? }
    O->>DB: BEGIN
    O->>DB: Lock cart and read selected items
    O->>DB: Validate address, product status, and stock
    O->>DB: Atomic stock decrement (stock >= quantity)
    O->>DB: Insert order, order items, status history
    O->>DB: Clear selected cart lines
    O->>DB: COMMIT

    alt PAYMENT_DRIVER=razorpay
        O->>P: Create payment attempt
        P->>R: Create provider order
        P->>DB: Store attempt + payment expiry
        O-->>C: Order + Razorpay checkout session
        C->>R: Complete Checkout.js
        C->>O: POST /payments/verify
        O->>R: Fetch / capture if authorized
        O->>DB: Mark payment captured and order placed/paid
    else PAYMENT_DRIVER=stub
        O-->>C: Order placed immediately
    end
```

Stock is decremented with a conditional update (`WHERE stock_quantity >= quantity`). If any line
fails, the transaction rolls back, so concurrent checkouts cannot oversell. Product rows are
processed in sorted product-id order to reduce deadlock risk.

Order snapshots preserve the title, brand, slug, image key, unit price, line total, and shipping
address at purchase time. Later catalog edits do not rewrite historical orders.

Order numbers are `SH-` plus the first 10 hexadecimal characters of the order UUID.

### Pricing

Pricing is tax-inclusive and computed on the server:

| Rule                    | Value                      |
| ----------------------- | -------------------------- |
| Free shipping threshold | `200000` paise (INR 2,000) |
| Standard shipping       | `9900` paise (INR 99)      |
| Currency                | INR                        |
| Total                   | Subtotal + shipping        |

### Order lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending_payment : Razorpay order created
    [*] --> placed : Stub payment / no gateway
    pending_payment --> placed : Payment captured
    pending_payment --> cancelled : Hold expired or customer cancels
    placed --> confirmed : Seller confirms
    confirmed --> packed : Seller packs
    packed --> shipped : Seller ships
    shipped --> delivered : Seller marks delivered
    placed --> cancelled : Cancel / refund before shipment
    confirmed --> cancelled : Cancel / refund before shipment
    packed --> cancelled : Cancel / refund before shipment
    delivered --> [*]
    cancelled --> [*]
```

- Sellers may move only paid orders forward: `placed -> confirmed -> packed -> shipped -> delivered`.
- Sellers need full ownership of every order line for status actions and refunds. Mixed-seller
  orders are visible, but ShopHub support coordinates cross-seller actions.
- Shipped/delivered orders cannot be cancelled; use the return flow instead.
- Delivered orders can accept return requests inside the seller’s return window.
- Every transition is recorded in `order_status_history` with an optional note and actor.

### Payment hold and expiry

With Razorpay enabled:

- An order is created as `pending_payment` with `payment_expires_at` (default 15 minutes).
- A 60-second reaper cancels expired unpaid orders, expires attempts, restores stock, and restores
  the saved cart.
- Starting payment again expires the previous attempt and marks the order pending payment again.
- A late capture on an already-cancelled order is automatically refunded.
- With the stub driver, orders start as `placed` and the reaper does not run.

## Payments and refunds

Razorpay is accessed only through `Backend/src/infra/payments/`. The local stub adapter lets the
rest of the application run without provider credentials.

### Verification path

1. Checkout calls `POST /orders/:id/payments` (or receives a payment session during order
   creation).
2. The backend creates a Razorpay provider order and stores a `payments` attempt.
3. The browser opens Razorpay Standard Checkout.
4. On success, the frontend posts `razorpayOrderId`, `razorpayPaymentId`, and
   `razorpaySignature` to `POST /payments/verify`.
5. The backend verifies the signature against the stored provider order ID, fetches the payment,
   validates order/amount/currency, captures if necessary, and marks the attempt captured.
6. The order becomes `placed` and `paid`, and an order-paid notification is sent.

Payment attempts are not cards or credentials; they contain provider IDs, amount, currency, status,
method, and failure details.

### Webhooks

- The webhook route is mounted before `express.json` so HMAC verification sees the raw body.
- `payment_webhook_events.event_id` is unique; duplicate deliveries are ignored.
- Webhooks reconcile payment capture and failure and cover cases where the browser closes after
  the provider succeeded.
- Keep `RAZORPAY_WEBHOOK_SECRET` in sync with the Razorpay dashboard.
- Use a public tunnel for local webhook tests. Razorpay blacklists common tunnel domains, so the
  project notes zrok as the tested option.

### Refunds

- Customer cancellation of an unpaid order restores stock and the saved cart.
- Customer cancellation of a paid order calls a full Razorpay refund, restores stock, and marks the
  order/payment refunded.
- Seller pre-shipment refunds call the same cancellation/refund path.
- Return refunds are line-scoped: the return line amount is refunded, stock is restored, and the
  payment/order becomes refunded only when the captured amount is fully refunded.
- Partial refunds leave the order paid.
- A return refund does not change a delivered order into a cancelled order.
- All amounts remain integer paise.

### Razorpay amount guard

`RAZORPAY_MAX_ORDER_AMOUNT_PAISE` defaults to `50000000` (INR 5,00,000). Orders above the limit
are rejected before stock changes or order creation. Provider max-amount errors are mapped to the
same 400 response. Checkout refreshes the bag after a failed payment start so restored cart item IDs
do not become stale.

## Returns

Returns are post-delivery and seller-owned.

```mermaid
stateDiagram-v2
    [*] --> requested : Customer requests return
    requested --> approved : Seller approves with note
    requested --> rejected : Seller declines with reason
    approved --> refunded : Seller issues Razorpay refund
    rejected --> [*]
    refunded --> [*]
```

Rules:

- One return per order item.
- Always the full order line, not a partial quantity.
- Only after an order is delivered.
- Only within the seller’s `return_window_days` from delivery.
- A reason and optional comment are captured.
- Approval/decline can include a resolution note; declining requires a reason.
- Refund is available only after approval.
- The refund amount is the line unit price multiplied by quantity.
- Refunds cannot exceed the original captured payment amount.
- ShopHub support coordination is not required for seller-owned return decisions; admin review and
  return oversight was retired.

## Email and queueing

Auth email is queued. Payment notices use the mailer directly and are fire-and-forget.

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant A as Auth service
    participant DB as PostgreSQL
    participant Q as Queue adapter
    participant W as Email worker
    participant M as Mailer
    participant S as SMTP provider

    U->>A: Register / forgot password / reset password
    A->>DB: Store SHA-256 action token with TTL
    A->>Q: enqueue("email.send", payload)
    A-->>U: HTTP response, no SMTP wait
    Q->>W: Deliver job
    W->>W: Render Handlebars layout + text
    W->>M: sendMail(...)
    M->>S: SMTP delivery
    S-->>U: Email arrives
```

### Queue adapters

- `QUEUE_DRIVER=memory` is the backend default. Jobs are handled in process.
- `QUEUE_DRIVER=rabbitmq` is the Compose default. The broker URL is derived from
  `RABBITMQ_URL`.
- RabbitMQ jobs are persistent. Failed jobs retry up to 3 attempts.
- The adapter retries broker connections every 5 seconds and re-binds email consumers after a
  restart.
- The email worker starts with the backend process (`Backend/index.js`).
- Normal shutdown closes channels quietly.

### Mail adapters

- `MAIL_DRIVER=console` prints messages locally and is useful without provider credentials.
- `MAIL_DRIVER=smtp` uses Nodemailer; `SMTP_HOST` is required.
- Gmail SMTP and Yopmail receiving have been verified.
- Yopmail can receive but cannot send.

### Templates and notifications

Handlebars templates in `Backend/src/modules/email/templates/`:

- `verify-email`
- `password-reset`
- `password-changed`
- `welcome`
- shared `layout`

Each has an HTML template and, except the layout, a text variant. Verification and reset links use
`FRONTEND_URL`.

Payment notifications (order paid, payment failed, order cancelled/refunded) are sent directly via
the mailer adapter. They are best-effort and do not block order/payment transactions.

### Email verification behavior

- Registration creates a verification token and queues the email; it does not require verification
  to create a session unless `EMAIL_VERIFICATION_REQUIRED=true`.
- Opening a verification link confirms the token’s account. It does not sign in the browser.
- The UI either continues with the matching signed-in account or offers sign-in/switch-account.
- Seed users are pre-verified.
- Email changes currently apply immediately without re-verification.

## Reviews, notifications, reports, and messaging

### Product reviews

- Only customers with a delivered purchase can review a product.
- One review per product/customer, rating 1–5, optional title, body of at least 10 characters.
- Public product pages show the rating summary and paginated reviews.
- Product detail loads 3 reviews initially; **Show more reviews** appends the next 3.
- Helpful votes are unique per customer and use `-1 | 0 | 1`; self-voting is blocked.
- Sellers can publish or edit one reply per review.
- Catalog cards expose published-review rating averages and counts.
- Moderation changes status; reviews are not deleted.

### Seller notifications

`GET /seller/notifications` returns unread-since-last-visit counts for:

- new paid, non-cancelled orders
- published unanswered reviews
- requested returns

Entering `/seller/orders*`, `/seller/reviews`, or `/seller/returns` marks that category seen through
`POST /seller/notifications/seen`. New activity after the visit raises the badge again. These are
visit badges, not an outstanding-work queue.

### Product reports

Customers can report a product with a reason and details. Sellers see reports attributed to their
products; admins triage all reports with status and an optional admin note. Statuses are `open`,
`reviewing`, `resolved`, and `dismissed`.

### Seller messages

- Approved sellers and admins share one chat-style thread in `seller_messages`.
- Sender role is `admin` or `seller`; sender snapshots use `users` where available.
- Pending/rejected applications cannot use message threads and receive `409 Conflict`.
- The seller UI is at `/seller/messages`; admin uses the seller detail view.
- There is no realtime transport or unread-message badge yet; refresh/reload shows new messages.

### First-party analytics

- `analytics_events` stores `page_view`, `login`, and `register`.
- Stores visitor ID, session ID, optional user ID, path, referrer, and timestamps.
- Does not store raw IP or user-agent.
- Public ingestion accepts 1–20 page views and returns `202`.
- Auth events are recorded server-side.
- The browser tracker runs after hydration, normalizes dynamic paths, strips query/hash, skips
  `/admin` and `/seller`, and uses `keepalive`.
- Admin dashboard traffic is aggregated in `Asia/Kolkata`.

## API overview

All routes below are relative to `/api/v1`.

| Area                 | Representative endpoints                                                                                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health               | `GET /health`, `GET /health/ready` (mounted at server root)                                                                                                                                               |
| Auth                 | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email`, `/auth/resend-verification`, `GET /auth/me`                 |
| Users                | `GET/PATCH /users/me`, `GET/POST /users/me/addresses`, `PATCH/DELETE /users/me/addresses/:id`                                                                                                             |
| Catalog              | `GET /categories`, `GET /categories/:slug`, `GET /products`, `GET /products/:slug`                                                                                                                        |
| Homepage             | `GET /homepage`                                                                                                                                                                                           |
| Cart                 | `GET/DELETE /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:id`                                                                                                                                    |
| Orders               | `GET/POST /orders`, `GET /orders/:id`, `POST /orders/:id/payments`, `POST /orders/:id/cancel`                                                                                                             |
| Reviews              | `GET/POST /products/:slug/reviews`, `PATCH /reviews/:id/vote`                                                                                                                                             |
| Returns              | `GET/POST /orders/:id/returns`                                                                                                                                                                            |
| Payments             | `POST /payments/verify`, `POST /payments/webhook`                                                                                                                                                         |
| Reports              | `POST /products/:slug/reports`, `GET /seller/reports`, `GET /admin/reports`, `PATCH /admin/reports/:id`                                                                                                   |
| Seller profile       | `POST /sellers/apply`, `GET/PATCH /sellers/me`, `GET/POST /sellers/me/messages`                                                                                                                           |
| Seller products      | `GET/POST /seller/products`, `GET /seller/products/stats`, `GET/PATCH/DELETE /seller/products/:id`, `POST /seller/uploads`                                                                                |
| Seller orders        | `GET /seller/orders`, `GET /seller/orders/stats`, `GET /seller/orders/:id`, `PATCH /seller/orders/:id/status`, `POST /seller/orders/:id/refund`                                                           |
| Seller finance       | `GET /seller/payments`, `GET /seller/refunds`                                                                                                                                                             |
| Seller returns       | `GET /seller/returns`, `PATCH /seller/returns/:id/status`, `POST /seller/returns/:id/refund`                                                                                                              |
| Seller reviews       | `GET /seller/reviews`, `GET /seller/reviews/stats`, `POST /seller/reviews/:id/reply`                                                                                                                      |
| Seller notifications | `GET /seller/notifications`, `POST /seller/notifications/seen`                                                                                                                                            |
| Admin sellers        | `GET /admin/sellers`, `GET /admin/sellers/:id`, `PATCH /admin/sellers/:id`, `GET/POST /admin/sellers/:id/messages`                                                                                        |
| Admin storefront     | `GET /admin/dashboard`, `GET/POST/PATCH /admin/categories`, `GET /admin/products`, `PATCH /admin/products/:id/featured`, `DELETE /admin/products/:id`, `GET/PATCH /admin/homepage`, `POST /admin/uploads` |
| Analytics            | `POST /analytics/events`                                                                                                                                                                                  |

Catalog filters:

- `category` category slug
- `q` title/description search
- `min_price`, `max_price` INR rupees (converted to paise by validation)
- `sort` `featured | newest | price_asc | price_desc | name`
- `featured` `true | false`
- `page` default 1
- `limit` default 24, maximum 100

## Security and data rules

- Password hashing with bcrypt; refresh rotation stores only SHA-256 hashes.
- Access and refresh JWTs are explicitly typed and issuer/audience constrained.
- Refresh cookies are httpOnly, `SameSite=Lax`, secure in production, and scoped to
  `/api/v1/auth`.
- Auth rate limiting applies to login/register/password endpoints.
- zod validates request bodies, query strings, and params; unknown keys are stripped unless a
  schema is strict.
- SQL is parameterized and isolated in model modules.
- Every seller/admin operation checks authentication and role; seller writes and actions also check
  product, order-line, or record ownership.
- Presigned MinIO uploads are unsigned with respect to ShopHub auth; the interceptor therefore
  attaches Bearer tokens only to `environment.apiUrl` requests.
- Razorpay webhooks are HMAC verified against the raw body and deduplicated by event ID.
- Upload requests validate declared MIME type and size, and storage keys must use allowed prefixes.
- Catalog images are public; private assets are short-lived presigned GETs.
- Analytics stores no raw IP or user-agent.
- Production environment validation rejects default JWT secrets and missing `DATABASE_URL`.
- Secrets belong in gitignored root `.env` or `Backend/.env`, never in source.

## Configuration

Compose reads root `.env`. A host-run backend reads `Backend/.env`. Compose values override backend
values, including empty values.

| Group         | Important variables                                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App           | `NODE_ENV`, `PORT`, `CORS_ORIGIN`, `FRONTEND_URL`, `LOG_LEVEL`                                                                                                                                   |
| Database      | `DATABASE_URL`, `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`                                                                                                                         |
| Auth          | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `BCRYPT_ROUNDS`                                                                                                  |
| Rate limiting | `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`                                                                                                                                                         |
| Storage       | `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_REGION`, `S3_UPLOAD_TTL_SECONDS`, `S3_READ_TTL_SECONDS`                                                  |
| MinIO         | `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_PORT`, `MINIO_CONSOLE_PORT`, `MINIO_API_CORS_ALLOW_ORIGIN`                                                                                      |
| Mail          | `MAIL_DRIVER`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_VERIFICATION_REQUIRED`, `EMAIL_VERIFICATION_TTL_MINUTES`, `PASSWORD_RESET_TTL_MINUTES` |
| Queue         | `QUEUE_DRIVER`, `RABBITMQ_URL`, `RABBITMQ_EMAIL_QUEUE`, `RABBITMQ_USER`, `RABBITMQ_PASSWORD`                                                                                                     |
| Payments      | `PAYMENT_DRIVER`, `PAYMENT_HOLD_MINUTES`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_MAX_ORDER_AMOUNT_PAISE`                                                 |
| Seed          | `SEED_PASSWORD`, `MARKETPLACE_DATASET_DIR`, `SEED_RANDOM_SEED`                                                                                                                                   |

Mail and queue changes require a backend restart so the worker reconnects.

## Development commands

### Backend

Run inside `Backend/`:

| Command                             | Purpose                                            |
| ----------------------------------- | -------------------------------------------------- |
| `npm run dev`                       | Nodemon hot reload                                 |
| `npm start`                         | Plain Node server                                  |
| `npm test`                          | Vitest + Supertest                                 |
| `npm run migrate:up`                | Apply migrations                                   |
| `npm run migrate:down`              | Roll back one migration                            |
| `npm run migrate`                   | Apply migrations                                   |
| `npm run migrate:create <name>`     | Create a timestamped `.cjs` migration              |
| `npm run storage:bootstrap`         | Create bucket, apply public policy, wait for MinIO |
| `npm run seed` / `seed:marketplace` | Destructive marketplace reseed                     |
| `npm run seed:mailbox`              | Idempotent Yopmail demo profiles                   |
| `npm run seed:catalog`              | Legacy catalog seed                                |
| `npm run seed:users`                | Legacy identity seed                               |

### Frontend

Run inside `frontend/`:

| Command                  | Purpose                                       |
| ------------------------ | --------------------------------------------- |
| `npm start`              | Angular dev server at `http://localhost:4200` |
| `npm run build`          | Production build with SSR bundle              |
| `npm test`               | Vitest through `ng test`                      |
| `npx prettier --write .` | Format frontend with `frontend/.prettierrc`   |

There is no frontend lint script. For backend formatting, explicitly use
`frontend/.prettierrc` rather than relying on repository defaults.

### Docker

| Command                                    | Purpose                                         |
| ------------------------------------------ | ----------------------------------------------- |
| `docker compose up --build`                | Start Postgres, MinIO, RabbitMQ, backend        |
| `docker compose up -d postgres`            | Database only                                   |
| `docker compose up -d minio`               | MinIO only                                      |
| `docker compose up -d rabbitmq`            | RabbitMQ only                                   |
| `docker compose down`                      | Stop services                                   |
| `docker compose down -v`                   | Stop and wipe Postgres, MinIO, RabbitMQ volumes |
| `docker compose exec backend npm run seed` | Destructive demo reseed                         |

The backend container runs `scripts/docker-start.sh`: dependency check, migrations, storage
bootstrap, then `npm run dev`.

## Testing

The repository currently reports:

- Backend: **129 tests** passing (`npm test`), no database required.
- Frontend: **30 tests** passing (`npm test -- --watch=false`).
- Frontend production build: passing.

Verify after changes:

```bash
cd Backend
npm test
```

```bash
cd frontend
npm test -- --watch=false
npm run build
```

Payment, storage, email, and browser flows also have integration verification notes in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). A public Razorpay webhook smoke test remains pending.

## Known limitations and roadmap

Implemented boundaries and current limitations:

- Marketplace Phase 1 is complete; Phase 2 (commission snapshots, commission editing, admin
  marketplace operations, audit log) has not started.
- There is no commission snapshot or seller payout ledger. Seller payments/refunds are read-only
  visibility surfaces; settlement is platform-level.
- Admin does not operate seller review/return queues and does not have a general order-management
  UI.
- Mixed-seller orders are visible to sellers but status actions/refunds require full ownership.
- Shipments are order-level; per-line shipments and split fulfilment are deferred.
- Product public seller-store pages and seller attribution are deferred to Phase 3.
- Shipped/delivered orders use returns rather than cancellation.
- Email changes are not re-verified; they apply immediately.
- Wishlist is local-only and does not sync to an account.
- Seller messaging is not realtime and has no unread-message badge.
- The Razorpay webhook path has been verified with signed local/test deliveries, but public tunnel
  delivery still needs a live smoke test.
- Queue/observability/rate-limit hardening and production storage operations remain deferred.
- No frontend container is provided; the frontend runs via `ng serve` or a separately deployed
  SSR server.

## Documentation

- [Architecture and decisions](docs/ARCHITECTURE.md)
- [Phased marketplace roadmap](docs/PHASED-ROADMAP.md)
- [Marketplace seed details](Backend/seed/marketplace/README.md)
- [Design-system artifacts](docs/design/)
- [Contributor and coding notes](AGENTS.md)

For schema changes, add a new migration in `Backend/migration/`, update the relevant model,
validation, service, and API tests, and keep the ER diagrams in this README in sync when
relationships change.
