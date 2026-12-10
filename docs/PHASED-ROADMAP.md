# Shop-Hub Phased Roadmap

Status: Phase 1 plus admin storefront merchandising complete on 2026-12-10. Phase 2 not started.

## Product direction

Shop-Hub is a multi-vendor marketplace. The customer storefront, seller centre, and admin back
office must share one operational model:

- Customers browse products, see seller attribution, buy, review, and request returns.
- Sellers manage products, fulfil orders, handle returns/reviews, and see earnings and commission.
- Admins run the marketplace: seller onboarding, commission contracts, storefront merchandising,
  catalog/homepage controls, platform settings, audit history, and site-wide analytics. Reviews,
  returns, and seller-owned order finance stay in the seller console.

Money is always integer paise and INR. IDs are UUID v7. API is `/api/v1`. The backend is a
CommonJS modular monolith (`routes -> controller -> service -> model`).

## Scope decisions

- Per-seller commission rate, default **1500 bps (15%)**, editable by an admin.
- Commission is snapshot onto order items at checkout. Historical orders keep their snapshot.
- Commission is reporting only. This roadmap does not add a payout ledger or bank transfers.
- Traffic analytics are first-party and anonymous: visitor/session IDs, no raw IP, no third-party
  scripts.
- Seller notification badges mean "new activity since the seller last opened that page", not
  "outstanding work". New activity re-badges the item.
- Admin can progress/cancel platform-owned and mixed-seller orders as exceptions. Sellers retain
  normal ownership rules. Mixed/platform orders are handled at order level; per-line shipments are
  deferred. Admin does not operate seller review/return queues or expose per-seller
  payment/refund ledgers.
- Admin never links to the customer storefront/marketplace from its console shell.

---

## Phase 1 — Notification fix, admin shell, analytics foundation

### 1A. Seller notification seen state

Data:

- `seller_notification_views(seller_id, kind, last_seen_at)`.
- `kind` is `orders|reviews|returns`; composite primary key; cascade with seller profile.

Backend:

- Counts return activity newer than `last_seen_at`:
  - orders: paid orders placed after last seen.
  - reviews: published unanswered reviews created after last seen.
  - returns: requested returns created after last seen.
- `POST /seller/notifications/seen` accepts `{ kind }` and returns fresh counts.
- First visit (no row) shows all current activity in that category.

Frontend:

- Seller layout marks the matching category seen when navigating to:
  - `/seller/orders` or `/seller/orders/:id` -> `orders`
  - `/seller/reviews` -> `reviews`
  - `/seller/returns` -> `returns`
- Refresh counts after marking seen. New activity re-badges.

Acceptance:

- Badge clears on entering the page, not only after completing work.
- A new order/review/return after the visit raises the badge again.
- Tests cover count filtering, seen upsert, and invalid kind.

### 1B. Admin shell and dashboard

Backend:

- Add admin dashboard API under `/admin`.
- Return traffic, auth, order, seller, and catalog/storefront metrics.

Frontend:

- Replace the current admin header with a seller-style console shell:
  - persistent desktop sidebar, mobile drawer, sticky header, footer.
  - no Storefront, Account, or Marketplace links.
  - admin-only nav and sign out.
- Move seller moderation from `/admin` to `/admin/sellers`.
- Make `/admin` the dashboard.
- Retire admin review/return oversight; sellers own those queues. Fix the `/seller/orders` dead
  link.
- Add dashboard KPI cards, compact bar/line visuals using inline SVG/CSS, storefront controls, and
  top products. No chart dependency.

Acceptance:

- Admin sees a dashboard at `/admin`.
- Seller applications live at `/admin/sellers`.
- Admin layout has no marketplace links and no dead seller links.
- Admin has no review/return moderation screens.
- Dashboard metrics load from the API without review/return queues or recent-order finance.

### 1C. First-party analytics

Data:

- `analytics_events(id, event_type, visitor_id, session_id, user_id, path, referrer,
  occurred_at, created_at)`.
- Event types: `page_view|login|register`.
- No raw IP or user-agent storage.

Backend:

- Public `POST /analytics/events` accepts a small batch of page views only.
- Auth service records login/register events server-side.
- Admin dashboard aggregates traffic and auth metrics in `Asia/Kolkata`.

Frontend:

- Browser-only analytics service:
  - anonymous visitor ID in `localStorage`
  - session ID in `sessionStorage` with expiry
  - track router `NavigationEnd`
  - strip query strings and normalize dynamic paths
  - skip `/admin` and `/seller`
- Initialize after hydration; never run during SSR.

Acceptance:

- Visiting storefront pages increments visitors/sessions/page views.
- Logins/signups are recorded exactly once.
- Admin pages and seller pages are excluded.
- Tests cover validation, event writes, aggregation, and SSR exclusion.

### Phase 1 verification

- Backend `npm test -- --run` — 124 tests / 12 files pass.
- Frontend `npm test -- --watch=false` — 30 tests / 9 files pass.
- `npm run build` in `frontend/` — production build passes.
- Browser smoke: seller badge clear/re-badge, admin dashboard, analytics counters,
  admin homepage/category/featured-product controls, public homepage render.
- Migrations `1796970000000_create-seller-notification-views.cjs`,
  `1796980000000_create-analytics-events.cjs`,
  `1796990000000_add-storefront-merchandising.cjs`, and
  `1797000000000_drop-category-image-url.cjs` applied locally.
- Update `AGENTS.md` and `docs/ARCHITECTURE.md` after completion.

### Phase 1.5 — Admin storefront merchandising

Data:

- `categories.image_key` for uploaded category imagery (public `categories/` prefix).
- `homepage_settings` singleton JSON config; hero uploads use the public `homepage/` prefix via `hero.imageKey`.

Backend:

- Public `GET /homepage` returns hero plus visible sections, resolving categories and featured
  products live from the catalog.
- Admin category CRUD with slug generation, uploaded image, position, and visibility.
- `POST /admin/uploads` issues presigned category or homepage image PUTs (JPEG/PNG/WebP/AVIF, ≤5 MB).
- Admin product search plus featured-product promote/demote controls.
- Admin homepage read/update for hero copy/links/image and categories/featured/promo sections.

Frontend:

- `/admin/homepage`, `/admin/categories` (image upload with drag/drop), and `/admin/products`.
- Admin nav grouped as Overview, Storefront, and Sellers; review/return screens removed.
- Dashboard focused on traffic, orders, sellers, active/featured products, and categories.
- Storefront home renders the saved hero and section order.

Acceptance:

- Admin can curate the homepage, categories, and featured products without touching seller queues, including
  drag-and-drop category and hero image uploads.
- Storefront home renders the saved config and live catalog data.
- Seller-owned reviews/returns remain in the seller console.

---

## Phase 2 — Commission truth and admin marketplace operations

### 2A. Commission data model

Data:

- `platform_settings` singleton with `default_commission_rate_bps` default `1500`.
- `seller_profiles.commission_rate_bps` default `1500`, range `0–10000`.
- `order_items.seller_id`, `seller_name`, `commission_rate_bps`, `commission_paise`.
- Backfill existing order items from current product seller/rate; label historical values as
  approximate.

Backend:

- Cart/checkout joins seller profile to snapshot seller and commission.
- Commission calculation: `round(line_total_paise * rate_bps / 10000)`.
- Seller order ownership uses `order_items.seller_id` instead of live product joins.
- Admin seller commission editing.
- Seller earnings/commission summary.

Acceptance:

- New orders snapshot seller and commission.
- Seller order lists still work after products change ownership/status.
- Admin can change a seller rate; future orders use it.
- Seller/admin earnings and commission reconcile for paid orders and refunded return lines.

### 2B. Admin marketplace operations

Endpoints:

- `GET /admin/sellers/:id`
- `PATCH /admin/sellers/:id/commission`
- `GET /admin/orders`, `GET /admin/orders/:id` limited to platform-owned/mixed exceptions
- `PATCH /admin/orders/:id/status`, `POST /admin/orders/:id/cancel` for those exceptions
- `GET/PATCH /admin/settings`
- `GET /admin/audit`
- Enhanced `/admin` dashboard with platform commission and platform-owned order exceptions.
- No admin payments/refunds ledger and no seller review/return queues.

UI:

- Admin Seller detail, Settings, Audit, and platform/mixed-order exception pages.
- Admin order detail is limited to platform-owned/mixed exceptions and shows the platform split.
- Admin can advance/cancel platform-owned and mixed orders.
- Admin badges only for pending seller applications.
- Audit log records all admin mutations.

Data:

- `admin_audit_log(id, admin_user_id, action, entity_type, entity_id, metadata, created_at)`.

Acceptance:

- Admin can inspect and operate platform-owned and mixed-order exceptions; seller-owned order
  payment/refund activity stays seller-side.
- Platform-owned and mixed orders are no longer stranded.
- Suspensions, moderation, commission, order actions, and settings are audited.
- Dashboard commission is derived from snapshots; refund detail stays seller-owned.

---

## Phase 3 — Marketplace connectivity and polish

Storefront:

- Public seller store page: `GET /sellers/store/:slug`, frontend `/store/:slug`.
- Product summary/detail includes seller attribution and "Sold by ..." links.
- Public store page shows seller policies, support details, and active products.

Seller:

- Remove stale seller-apply copy about product tools arriving later.
- Remove duplicated store-details form from the seller dashboard; use settings.
- Link seller settings to the live public store page.
- Connect seller earnings/commission summaries to orders and payments.

Customer:

- Finish remaining customer dead ends and richer home/product actions.
- Ensure review/return status and seller policies are visible where decisions are made.

Admin:

- Final admin polish and any remaining operational links.
- No customer marketplace navigation in the admin console.

Acceptance:

- Products identify their seller.
- Each approved seller has a public store page.
- Seller tools no longer duplicate settings or promise unfinished features.
- Remaining customer/seller/admin navigation gaps are closed.

---

## Deferred / explicitly out of scope

- Payout ledger, bank transfers, Razorpay Route, and seller settlements.
- Per-order-item/per-seller shipment state for mixed orders.
- Third-party analytics, raw IP storage, or fingerprinting.
- Advanced BI, exports, and scheduled reports.
