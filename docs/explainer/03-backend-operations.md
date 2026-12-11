# Backend operations, identity, utilities, and application shell: Q16-Q19

> **Status:** answers for Q16-Q19.
>
> **Scope:** seller notifications, the seller-facing module split, the users/profile/address module,
> the shared utility layer, and the Express application/process shell.
>
> **Primary files:** `Backend/src/modules/{seller-notifications,sellers,seller-products,seller-orders,users}/`,
> seller routes inside `reviews`, `returns`, and `product-reports`, everything in
> `Backend/src/utils/`, plus `Backend/app.js` and `Backend/index.js`.

These four questions sit at different layers:

- Q16 is about a **derived read model** and about how seller work is divided into bounded modules.
- Q17 is about **identity data and addresses** shared by auth, checkout, and seller approval.
- Q18 is about **small reusable primitives** that keep money, IDs, errors, pagination, and tokens
  consistent.
- Q19 is about the **HTTP/process composition layer**: middleware order, logging, libraries,
  security defaults, shutdown, and the backend's practical conventions.

---

## Q16. Seller notifications and why seller features are split up

### Short answer

Seller features are not one module because a URL prefix is not an architecture boundary. The code
is split by the thing that owns the data and the workflow:

| Module                    | Owns                                                             |
| ------------------------- | ---------------------------------------------------------------- |
| `sellers`                 | seller application, store profile/settings, admin conversation   |
| `seller-products`         | seller-owned product CRUD, stock edits, image upload             |
| `seller-orders`           | seller fulfilment view, status transitions, pre-shipment refunds |
| `returns` + seller routes | return requests, seller decisions, return refunds                |
| `reviews` + seller routes | seller review queue and public replies                           |
| `product-reports`         | customer reports, seller read-only view, admin resolution        |
| `seller-notifications`    | unread-count read model across orders, reviews, and returns      |

All of those routes are still mounted under the same public URL prefix, `/api/v1/seller` (plus
`/api/v1/sellers` for the seller's own application/profile and `/api/v1/admin/sellers` for admin
review). The frontend also presents them as one seller feature module. The split is backend domain
ownership, not a claim that the UI should have seven unrelated menus.

### Where the code lives

`Backend/src/routes/index.js:26-31` mounts several routers on `/seller`:

```js
router.use('/sellers', sellersRoutes);
router.use('/seller', sellerProductsRoutes);
router.use('/seller', sellerOrdersRoutes);
router.use('/seller', reviewsSellerRoutes);
router.use('/seller', returnsSellerRoutes);
router.use('/seller', sellerNotificationsRoutes);
```

Each router has non-overlapping paths:

| Route file                               | Seller paths                                                       |
| ---------------------------------------- | ------------------------------------------------------------------ |
| `modules/seller-products/routes.js`      | `/products`, `/products/stats`, `/products/:id`, `/uploads`        |
| `modules/seller-orders/routes.js`        | `/orders`, `/orders/stats`, `/orders/:id`, `/payments`, `/refunds` |
| `modules/reviews/seller-routes.js`       | `/reviews`, `/reviews/stats`, `/reviews/products`, reply           |
| `modules/returns/seller-routes.js`       | `/returns`, return status, return refund                           |
| `modules/seller-notifications/routes.js` | `/notifications`, `/notifications/seen`                            |
| `modules/product-reports/routes.js`      | `/seller/reports` as an absolute path in its own router            |
| `modules/sellers/routes.js`              | `/sellers/apply`, `/sellers/me`, `/sellers/me/messages`            |

This is deliberately not one `seller` module with one controller and one service. That alternative
would put product SQL, order state transitions, provider refunds, review replies, return decisions,
notification queries, store settings, and admin messages into one service. Those workflows have
different tables, permissions, failure modes, and test surfaces.

### Why the split is defensible

1. **Different aggregate roots.** A product, an order, a return, a review, and a seller profile are
   separate business objects. Their invariants do not belong in one service.
2. **Shared customer and seller logic.** Reviews and returns are not seller-only domains. The
   customer routes and seller routes share the same service, model, and state machine. Keeping those
   modules whole avoids duplicating the return/review rules in a second seller-only module.
3. **Different data ownership.** `seller-products` writes `products` and `product_images`.
   `seller-orders` mostly reads `orders`, `order_items`, `payments`, and `refunds`, and writes order
   status/history. `seller-notifications` owns only a read watermark. Combining them would hide very
   different query and transaction shapes behind one service.
4. **Blast-radius control.** A change to product image validation should not touch refund code. A
   broken notification query should not prevent order fulfilment routes from booting.
5. **Permission reuse without duplicated rules.** Most seller routes use the same middleware pair:

   ```js
   router.use(authenticate, authorize('seller'));
   ```

   The service then calls `requireApprovedSeller()` from
   `Backend/src/modules/sellers/service.js:28`. The token role says "this is a seller account"; the
   seller profile says "this store is actually approved". A rejected or suspended seller can still
   hold an old access token until it expires, so the service-level approval check matters.

6. **Frontend organization is a separate concern.** The Angular app has one
   `frontend/src/app/modules/seller/` feature with subfolders (`products`, `orders`, `returns`,
   `reviews`, `reports`, `payments`, `refunds`, `messages`, `settings`). That is the right UI
   grouping because it is one seller console. It does not require the backend to put every SQL query
   in one module.

### Where the split is awkward

- There is no single `seller` route index. `Backend/src/routes/index.js` repeats
  `router.use('/seller', ...)` six times. It works because the paths do not overlap, but the
  composition is harder to scan than one seller router that mounts sub-routers.
- `product-reports/routes.js` mixes customer, seller, and admin routes in one router with absolute
  paths. That is inconsistent with the other seller modules, which use dedicated router files.
- `requireApprovedSeller()` is reused widely, but `sellers/message.service.js` has its own
  `requireApproved()` helper with a different error (`409 Conflict` rather than `403 Forbidden`).
  The rule is the same; the error semantics are not.
- Seller order queries determine ownership by joining `order_items.product_id -> products.seller_id`.
  There is no seller snapshot on the order item. If a product changes seller, historical order
  visibility can change. Q11 covers that business tradeoff.
- Seller payments/refunds are visibility-only. There is no payout ledger or seller settlement
  balance.

These are acceptable current-phase tradeoffs, but they are the places to clean up before the seller
surface grows further.

### Notification storage

Seller notifications are not event rows. There is no `notifications` table with one row per order,
review, or return. The implementation is a **watermark**:

`Backend/migration/1796970000000_create-seller-notification-views.cjs` creates:

```text
seller_notification_views
  seller_id     uuid    references seller_profiles, cascade
  kind          varchar  orders | reviews | returns
  last_seen_at  timestamptz
  created_at    timestamptz
  updated_at    timestamptz
  primary key (seller_id, kind)
```

The composite primary key means at most one watermark per seller and category. There is no per-user
row because the seller profile is the store identity; two devices signed into the same seller account
share the same seen state.

### How the counts are computed

`getSellerNotificationCounts()` in
`Backend/src/modules/seller-notifications/model.js:3` runs one SQL statement with three scalar
subqueries.

**New orders**

```sql
SELECT count(DISTINCT o.id)
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
WHERE p.seller_id = $1
  AND o.payment_status = 'paid'
  AND o.status <> 'cancelled'
  AND o.placed_at > COALESCE(
    (SELECT last_seen_at FROM seller_notification_views
     WHERE seller_id = $1 AND kind = 'orders'),
    '-infinity'
  )
```

Consequences:

- It counts **paid, non-cancelled orders**, not "orders in a new status". A delivered order still
  counts until it is older than the seller's watermark.
- It uses `count(DISTINCT o.id)`, so a mixed-seller order is one notification per seller, not one
  per line.
- Ownership is live: it joins the current product seller. It does not use a seller snapshot.
- `placed_at` is the order's placement timestamp; for Razorpay orders it is reset when payment is
  captured, so an order becomes "new" when it is actually paid.
- With no watermark row, `COALESCE(..., '-infinity')` means all current activity is counted.

**Unanswered reviews**

```sql
SELECT count(*)
FROM product_reviews r
JOIN products p ON p.id = r.product_id
WHERE p.seller_id = $1
  AND r.status = 'published'
  AND r.seller_reply IS NULL
  AND r.created_at > COALESCE(watermark, '-infinity')
```

This counts published reviews without a seller reply, newer than the watermark. `hidden` reviews do
not count. There is no row per reviewer or per product; it is just the total unanswered count.

**Pending returns**

```sql
SELECT count(*)
FROM return_requests
WHERE seller_id = $1
  AND status = 'requested'
  AND created_at > COALESCE(watermark, '-infinity')
```

Only `requested` returns count. Once a seller approves, rejects, or refunds a return, it stops
counting. The seller is the **snapshotted** `return_requests.seller_id`, not a live product join.

The service normalizes the database row to camelCase in
`Backend/src/modules/seller-notifications/service.js:4-9`.

### Mark-seen behavior

`POST /seller/notifications/seen` accepts only:

```json
{ "kind": "orders" }
```

`markSeen()` calls `requireApprovedSeller()`, then `markNotificationSeen()` in the model:

```sql
INSERT INTO seller_notification_views (seller_id, kind, last_seen_at)
VALUES ($1, $2, now())
ON CONFLICT (seller_id, kind)
DO UPDATE SET last_seen_at = now(), updated_at = now()
```

Then it recomputes and returns **all three counts**. Marking orders seen does not clear reviews or
returns; their watermarks are unchanged.

There is no "mark this specific order read" endpoint. Entering the category marks the whole category
seen.

### Frontend flow

`frontend/src/app/modules/seller/seller-notifications.service.ts` is a thin HTTP client:

- `getCounts()` maps `data.counts`.
- `markSeen(kind)` posts the kind and maps the returned counts.

`frontend/src/app/layouts/seller-layout/seller-layout.ts` owns the live badge state:

1. The layout calls `loadNotifications()` once in its constructor.
2. It subscribes to router `NavigationEnd`.
3. On every navigation it closes the mobile menu and calls
   `loadNotifications(notificationKindFor(url))`.
4. If the URL is `/seller/orders` or `/seller/orders/...`, it marks `orders` seen.
5. If the URL is `/seller/reviews`, it marks `reviews` seen.
6. If the URL is `/seller/returns`, it marks `returns` seen.
7. Otherwise it only fetches counts.
8. The response replaces the signal, and `badgeFor(path)` supplies the badge for the orders,
   reviews, and returns nav items.

```mermaid
flowchart LR
    Layout[SellerLayout constructor + NavigationEnd] --> Client[SellerNotificationsService]
    Client --> Get[GET /seller/notifications]
    Client --> Seen[POST /seller/notifications/seen]
    Get --> Guard[authenticate + authorize seller]
    Seen --> Guard
    Guard --> Approved[requireApprovedSeller]
    Approved --> Model[seller-notifications/model.js]
    Model --> Views[(seller_notification_views)]
    Model --> Orders[(orders + order_items + products)]
    Model --> Reviews[(product_reviews + products)]
    Model --> Returns[(return_requests)]
    Model --> Counts[newOrders, unansweredReviews, pendingReturns]
    Counts --> Badges[sidebar badge signal]
```

The badge is capped visually at `99+` in the template, but the API count itself is unbounded.

### What works well

- The read model is cheap: one query, no background job, no duplicated event rows.
- The three categories are independent watermarks, so opening orders does not hide review work.
- Seller scoping is in SQL, not only in the UI.
- The endpoint requires an approved seller at the service layer, not just the `seller` role.
- The frontend refreshes on navigation, which is enough for a console used in normal page-style work.
- Unanswered reviews are defined by `seller_reply IS NULL`, which matches the actual seller action.

### Weaknesses and things to know

- **It is a watermark, not a notification log.** There is no history, no per-item read state, and no
  way to say "I saw order A but not order B". The count is derived from current rows.
- **Counts can move backward for reasons other than being seen.** If an order is cancelled, a
  review gets a reply, a return is resolved, or ownership changes, the count drops without a
  mark-seen event. That is usually acceptable, but it is not an append-only notification feed.
- **Ownership changes can move counts between sellers.** Orders and reviews use the current product
  seller. Returns use the request-time seller snapshot. The same business event therefore has
  different ownership semantics across categories.
- **Marking a category seen clears all items in it.** There is no per-order or per-review
  acknowledgement.
- **The badges are per store, not per device or per user.** Multiple devices signed into the same
  seller account share the watermark.
- **The frontend only refreshes on navigation.** It does not poll, use websockets, or refresh after a
  seller action on the same page. A new order can sit unseen until the next navigation.
- **There is no notification for seller messages.** `/seller/messages` has no badge count. There is
  also no badge for product reports or low stock.
- **Seller settings `notifyNewOrders` and `notifyLowStock` do not control these badges.** Those
  flags are stored on `seller_profiles` and shown in settings, but the notification query does not
  read them. A seller who turns new-order notifications off still sees the orders badge.
- **Navigation inside an already-open category marks it seen again.** Every `NavigationEnd` matching
  `/seller/orders` updates the timestamp, even if the seller only moved between order detail pages.
  This is harmless but noisy.
- **There is no cleanup policy.** The table has at most one row per seller/category, so growth is
  bounded, but deleted seller profiles cascade their rows.
- **The query assumes useful indexes exist** for `orders.payment_status/placed_at`,
  `order_items.order_id`, `products.seller_id`, `product_reviews.seller_reply/created_at`, and
  `return_requests.seller_id/status/created_at`. Some of those indexes exist; the exact plan should
  be checked before scale.

### Likely interview questions for seller notifications

- Why is this a watermark table instead of a notifications table?
- What does "new order" mean here, and why is it paid-only?
- Why does a mixed-seller order count once per seller?
- What happens to a count when a return is approved or a review is replied to?
- How would you add per-item read state or a push notification?
- Why does the service call `requireApprovedSeller()` after `authorize('seller')`?
- Why are seller features split across modules when the UI is one seller console?

---

## Q17. The users module and its responsibilities

### Short answer

`Backend/src/modules/users/` owns the **account profile and delivery addresses** for the
authenticated user. It does not own registration, login, refresh tokens, seller applications, or
orders. Those belong to `auth`, `sellers`, and `orders` respectively.

Its model is also the shared identity repository: auth reads/writes users for registration, login,
verification, password reset, and session lookup; seller approval updates the user's role; checkout
reads one scoped address. The module is therefore both a feature module (`/users/me`) and a reusable
identity data layer.

### Where the code lives

| File            | Responsibility                                                                |
| --------------- | ----------------------------------------------------------------------------- |
| `routes.js`     | Authenticated `/users/me` profile and address routes                          |
| `controller.js` | HTTP parsing/status, delegates to service                                     |
| `service.js`    | Profile composition, duplicate email check, address default rules             |
| `model.js`      | SQL for `users` and `addresses`, also used by auth, sellers, and orders       |
| `presenter.js`  | Removes password hash, maps snake_case/timestamps to API fields               |
| `validation.js` | No local file; routes reuse profile/address schemas from `auth/validation.js` |

The reuse of auth validation is intentional: registration, profile update, and address creation all
need the same email, phone, and postal-code rules. It does mean address validation is not owned by
the users module.

### The `users` table

From `Backend/migration/1796732160689_create-identity-tables.cjs:2-32`:

- `id` UUID primary key, application-generated UUID v7.
- `email` varchar(254), unique, lower-case check `email = lower(email)`.
- `password_hash` varchar(255), required.
- `full_name` varchar(160), required.
- `phone` varchar(20), optional.
- `role` `customer | seller | admin`, default `customer`.
- `status` `active | suspended`, default `active`.
- `email_verified_at`, `last_login_at`, `created_at`, `updated_at`.

Indexes exist on `(role, status)` and `created_at`.

The model returns `password_hash` because auth needs it for bcrypt verification. Every API presenter
must strip it. `presentUser()` in `users/presenter.js:8` does that explicitly.

### Profile read

`GET /users/me` is authenticated and calls `getProfile()` in
`Backend/src/modules/users/service.js:9`:

1. Finds the user by ID.
2. Throws `401` if the row is gone.
3. Reads the seller profile by user ID.
4. Returns `presentUser(user)` plus `sellerProfile` or `null`.

The returned user shape is:

```text
id, email, fullName, phone, role, status, emailVerifiedAt, lastLoginAt, createdAt
```

The seller profile is the full approved/pending/rejected profile shape from
`sellers/presenter.js`, including store name/slug, status, support fields, processing days, return
window, policies, notification flags, and timestamps. That is why the frontend can render seller
navigation/account information from the same `/users/me` response.

### Profile update

`PATCH /users/me` accepts at least one of:

- `fullName` (2–160 characters)
- `email` (valid, normalized to lower-case, max 254)
- `phone` (7–20 characters, `+`/digits/spaces/hyphens, or `null`)

`updateProfile()` in `users/service.js:23`:

1. If an email is supplied, checks whether another user already owns it.
2. Updates only the mapped columns through `usersModel.updateUser()`.
3. Returns the fresh composed profile.

Important behavior:

- **Email changes are immediate and do not reset verification.** There is no re-verification and no
  `email_verified_at = NULL`. A user who was verified with the old address remains "verified" after
  changing to a new unverified address. This is a real security/product gap acknowledged in the
  project notes.
- **No password change here.** Password changes go through the forgot/reset-password auth flow.
- **No account deletion route.** Users cannot delete their own account through the API.
- **`status` and `role` are not editable here.** Seller approval and suspension workflows change
  them through other modules.
- **Duplicate email races are still safe.** The service check is followed by the unique database
  constraint; the generic error handler maps `23505` to `409`.
- **The update is not wrapped in a transaction.** The duplicate check and update are two statements,
  but the unique constraint is the actual authority.
- **Access tokens are not invalidated.** Changing email does not revoke refresh tokens or force
  re-login. The JWT still carries the old email in its payload until refresh/access expiry.

### Address model and rules

The `addresses` table is in the same migration:

- `user_id` FK to `users` with `ON DELETE CASCADE`.
- `label` default `Home`.
- Required: `full_name`, `phone`, `line1`, `city`, `state`, `postal_code`.
- Optional: `line2`.
- `country` char(2), default `IN`.
- `is_default` boolean, default false.
- `created_at`, `updated_at`.
- Index on `(user_id, created_at)` and a **partial unique index**:
  `addresses_one_default_per_user` on `user_id WHERE is_default = true`.

That partial index is the critical database guarantee: even under concurrent requests, a user cannot
end up with two default addresses. A losing request will get a `23505` and the generic `409`.

Validation is shared from `auth/validation.js`:

- `postalCode` must match `^[1-9][0-9]{5}$` — a six-digit Indian PIN code.
- `country` must be exactly two letters and is upper-cased.
- The PIN rule is India-specific, while `country` accepts any two-letter value. A non-India address
  can therefore fail the PIN rule or pass an invalid local format. This is a consistency gap if the
  marketplace expands beyond India.
- `isDefault` is optional; create defaults the first address to default even if the client does not
  send `isDefault`.

### Address flows

**Create** (`users/service.js:51`):

1. Opens a transaction.
2. Counts the user's addresses.
3. Sets `isDefault = true` if requested or if this is the first address.
4. If it will be default, clears every other default for the user.
5. Inserts the address.
6. Returns the presented address.

The transaction prevents a partial state where the old default is cleared but the new address is not
inserted.

**List** (`users/service.js:38`):

- Returns all addresses for the authenticated user.
- Orders by `is_default DESC, created_at DESC`, so the default is first and newest addresses follow.
- There is no pagination or cap. A user can create an unbounded number of addresses.

**Read for checkout** (`users/service.js:43`):

- `getAddress(userId, addressId, client)` scopes by both address ID and user ID.
- `orders/service.js:26` calls it inside its checkout transaction and snapshots the address fields
  onto the order. Later address edits do not change an existing order.

**Update** (`users/service.js:81`):

1. Opens a transaction.
2. Verifies the address belongs to the user.
3. If `isDefault === true`, clears other defaults first.
4. Applies only the supplied fields.
5. Returns the updated address.

Validation allows partial updates, but requires at least one field. If a client sends
`isDefault: false` for the current default address, no replacement is chosen. The partial unique
index allows zero default addresses, so this can leave the user with no default. Checkout uses an
explicit `addressId`, so it is not broken, but the account UI may have no default to preselect.

**Delete** (`users/service.js:96`):

1. Opens a transaction.
2. Verifies ownership.
3. Deletes the address.
4. If it was the default, reloads the remaining addresses and marks the first one default.
5. Returns `{ deleted: true }`.

If there are no remaining addresses, the user simply has none (and no default).

### What the users module does not do

- It does not authenticate. `auth` handles login, JWT, refresh rotation, and email verification.
- It does not own seller applications. `sellers` owns the profile, approval status, and messages.
- It does not own orders. `orders` reads one address and snapshots it.
- It does not expose an admin user list, user suspension endpoint, or role management.
- It does not soft-delete or anonymize users.

### Design assessment

**Good**

- Ownership is enforced in every address SQL query (`id = $1 AND user_id = $2`).
- The partial unique index makes "one default" a database invariant.
- Address creation/update/delete use transactions where multiple writes must agree.
- The presenter strips sensitive fields instead of relying on callers.
- Checkout snapshots the address, so later edits do not mutate historical orders.

**Weaknesses / things to know**

- Email changes do not reset `email_verified_at`, and there is no verification email for the new
  address.
- Phone is neither unique nor verified.
- There is no maximum address count and no rate limit specific to address creation.
- `updateAddress` can leave no default when the current default is explicitly unset.
- The Indian PIN validation is hard-coded while country is open-ended.
- There is no audit history for profile/address changes.
- User deletion is not a product feature; some foreign keys (`orders.user_id`) are `RESTRICT`, so a
  hard delete would be blocked anyway.
- `findUserById` returns the password hash to every caller. That is convenient for auth but means
  presenter discipline is mandatory.
- Access tokens do not reflect profile changes. A changed email is visible only after the next
  refresh/login or a `/users/me` request.
- The model is shared across modules. That is pragmatic, but it means changes to user columns can
  affect auth, sellers, orders, and reports at once.

### Likely interview questions for users

- Why are registration and profile update in different modules?
- Why is `password_hash` in the model but not the presenter?
- How is "one default address" enforced under concurrency?
- Why does checkout snapshot the address instead of joining it live?
- What happens if a verified user changes email?
- How would you add account deletion or anonymization?
- Why is address validation in `auth/validation.js` rather than `users/validation.js`?

---

## Q18. The utils helpers and how they are used

### Short answer

`Backend/src/utils/` contains small dependency-light primitives that are shared across modules. It is
not a business layer. Each file encodes a repeated technical rule so modules do not reimplement it
in slightly different ways.

| File              | Primitive                                        | Main consumers                                   |
| ----------------- | ------------------------------------------------ | ------------------------------------------------ |
| `ApiError.js`     | Typed operational HTTP error                     | Services, middleware, `app.js`                   |
| `asyncHandler.js` | Promise-to-`next(error)` adapter                 | Module route files                               |
| `id.js`           | UUID v7 generator                                | Services, storage keys, queue jobs, seeds        |
| `money.js`        | Rupee/paise conversion and INR formatting        | Payment messages, tests                          |
| `pagination.js`   | Page/limit parsing and metadata                  | List services, tests                             |
| `password.js`     | bcrypt hash/verify                               | Auth service, seeds                              |
| `pricing.js`      | Shipping/cart constants and totals               | Cart presenter/service, orders, seeds            |
| `response.js`     | Success envelope                                 | Every controller                                 |
| `slug.js`         | URL-safe slug generation                         | Seller stores, products, admin categories, seeds |
| `tokens.js`       | JWT signing/verification, refresh cookie options | Auth service/controller, auth middleware, tests  |

### `ApiError.js`

A subclass of `Error` with:

- `statusCode`
- `message`
- optional `details`
- `name = 'ApiError'`
- `isOperational = true`
- captured stack trace

Static factories cover `400`, `401`, `403`, `404`, `409`, `429`, and `502`. There is no `500`
factory; unknown errors are normalized to `500` by the error handler. `isOperational` is set but the
current error handler does not branch on it; operational vs programmer errors are separated only by
the status code and the `instanceof ApiError` check.

The value is consistency: services throw `ApiError.notFound(...)`, controllers do not construct
status responses, and the central handler emits the standard error envelope.

### `asyncHandler.js`

```js
const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};
```

Every route wraps its controller with this. Express 5 already forwards rejected promises from async
handlers, so the wrapper is technically redundant on this version. It is harmless and keeps the
intent explicit; removing it would not change behavior.

### `id.js`

`newId()` calls `uuid.v7()`. UUID v7 is time-ordered, which is why IDs are generated by the
application rather than by a random UUID v4 default. The test asserts the version nibble and variant.
UUID v7 improves index locality compared with v4 while remaining globally unique.

It is used for every application-created row, storage keys, queue job IDs, and seed data. The database
does not generate IDs; callers must supply one.

### `money.js`

`toPaise(rupees)`:

- accepts a number or a string;
- strips commas;
- rejects non-finite values with `400`;
- rounds to the nearest paise.

`formatINR(paise)`:

- validates finite input;
- uses `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`;
- `minimumFractionDigits: 0` and `maximumFractionDigits: 2`, so whole rupees render as `₹14,999`
  and fractional amounts as `₹1,499.99`.

Usage note: production code uses `formatINR` only for payment error/notification messages in
`payments/service.js`. `toPaise` is currently used by tests; the marketplace seed has its own
`seed/marketplace/lib/money.js` because its source prices are USD-like dataset values and it applies
its own conversion/rounding. Do not assume `utils/money.toPaise` is the seed's pricing rule.

### `pagination.js`

- `DEFAULT_PAGE = 1`
- `DEFAULT_LIMIT = 20`
- `MAX_LIMIT = 100`
- `parsePagination(query)` parses positive integers and clamps limit to 100.
- `buildMeta({ page, limit, total })` returns `page`, `limit`, `total`, and `totalPages`
  (`0` when total is zero).

`buildMeta()` is used by catalog, orders, seller products/orders, sellers, reports, returns, and
reviews. `parsePagination()` is tested but not imported by production code; each route's zod schema
defines its own `page`/`limit` defaults and max. That duplication means a future change to the shared
defaults will not automatically change route behavior.

### `password.js`

```js
hashPassword(password); // bcrypt.hash(password, config.auth.bcryptRounds)
verifyPassword(password, hash); // bcrypt.compare(...)
```

- Uses `bcryptjs`, not native `bcrypt`, so installation is pure JavaScript.
- Rounds come from `BCRYPT_ROUNDS` (default 10, tests use 4).
- Hashing is async.
- The auth validation caps passwords at 72 characters, which aligns with bcrypt's effective input
  limit. There is no pepper or application-level secret mixed into the hash.
- Used by registration, password reset, and seed scripts.

### `pricing.js`

Defines the shared commerce constants:

- free shipping threshold: `200000` paise (₹2,000)
- standard shipping: `9900` paise (₹99)
- max cart quantity: `10`
- currency: `INR`

`calculateTotals(subtotalPaise)` returns:

```text
subtotalPaise, shippingPaise, totalPaise, currency, freeShippingThresholdPaise
```

Shipping is zero for an empty or zero subtotal and for subtotals at/above the threshold; otherwise it
is ₹99. Prices are tax-inclusive, so there is no separate tax field.

The max cart quantity is a business rule, not a database constraint. Cart validation/service and the
cart presenter enforce it. The `cart_items.quantity` check allows 1–10 in the migration, so the
database provides a second line of defense for that particular value.

### `response.js`

`sendSuccess(res, data, statusCode = 200, meta)` writes:

```json
{ "success": true, "data": ... }
```

and adds `meta` only when the argument is not `undefined`. List endpoints pass pagination metadata;
detail endpoints do not. Error responses never go through this helper.

### `slug.js`

`slugify(value)`:

1. Converts to string.
2. Normalizes NFKD and strips combining marks (so `Café` becomes `Cafe`).
3. Lowercases.
4. Replaces runs of non-alphanumerics with `-`.
5. Trims leading/trailing hyphens.
6. Caps at 120 characters.

Callers handle collisions:

- seller stores use `uniqueSlug()` with suffixes up to 25 and a user-ID fallback;
- products use suffixes up to 50 and a UUID fallback;
- admin categories also use a slug helper in their service;
- seeds use it for deterministic seed slugs.

`slugify('')` returns an empty string, so every caller must provide a fallback. The function does not
guarantee uniqueness by itself.

### `tokens.js`

This is the JWT/session primitive layer.

Signing:

- `signAccessToken(payload)` adds `type: 'access'` and signs with `JWT_ACCESS_SECRET`.
- `signRefreshToken(payload)` adds `type: 'refresh'` and signs with `JWT_REFRESH_SECRET`.
- Both use issuer `shophub` and audience `shophub-api`.

Verification:

- `verifyTypedToken` calls `jwt.verify` and then checks the `type` claim.
- A wrong type is converted into an error with `name = 'JsonWebTokenError'`, so the central error
  handler maps it to `401`.
- `verifyAccessToken` and `verifyRefreshToken` are the public wrappers.

TTL and cookies:

- `ttlToMs()` understands only `<number><s|m|h|d>`.
- If the string does not match, it silently falls back to 7 days.
- `refreshTokenExpiresAt()` uses that parser for the database expiry.
- `refreshCookieOptions()` sets `httpOnly`, `sameSite: 'lax'`, `secure` in production, path
  `/api/v1/auth`, and `maxAge`.
- `clearRefreshCookieOptions()` uses the same path/security flags without `maxAge`.
- `toApiUser(payload)` maps `sub`, `role`, and `email` to `req.user`.

Important limitation: `env.js` validates only that the TTL is a non-empty string, not that it matches
the parser's format. A value like `1w` would be accepted by jsonwebtoken but treated as 7 days by
`ttlToMs`, so the cookie/database expiry could diverge from the JWT expiry. Keep TTLs in the
supported `15m` / `7d` style.

### What the utils layer does well

- Centralizes money representation so the backend stays in integer paise.
- Centralizes JWT type claims and cookie flags, reducing auth drift.
- Keeps controllers on one success envelope.
- Makes UUID v7 and pagination metadata consistent.
- Avoids adding dependencies for small rules.
- Keeps utils dependency-light and easy to unit test.

### Weaknesses / things to know

- `toPaise` and `parsePagination` are tested but not used by production code; route schemas duplicate
  pagination rules.
- There is no shared date-presentation helper. Presenters repeat `toIsoString` and number coercion.
- `formatINR` is only used for messages, not for API payloads (the API returns paise).
- `ApiError.isOperational` is unused.
- `slugify` can return an empty string; uniqueness is a caller responsibility.
- `ttlToMs` silently falls back to 7 days for malformed values instead of failing fast.
- `asyncHandler` is redundant under Express 5 but harmless.
- There is no shared money arithmetic type beyond paise; callers must avoid floating-point rupees.

### Likely interview questions for utils

- Why are IDs generated in the app instead of by PostgreSQL?
- Why is money stored in paise rather than decimal rupees?
- How do you make a default address rule concurrency-safe?
- Why does `sendSuccess` take `meta` separately?
- What is the risk of a malformed JWT TTL?
- Which utilities are actually used in production, and which are only tested helpers?
- Why is `asyncHandler` still present with Express 5?

---

## Q19. `app.js`, logging, libraries, and backend practices

### Short answer

`Backend/app.js` is the HTTP composition root. It builds the Express app, installs middleware in a
security- and parsing-sensitive order, mounts health checks and `/api/v1`, and ends with 404/error
handlers. `Backend/index.js` is the process shell: it starts the listener, starts the email worker,
starts the optional payment-expiry timer, and handles graceful shutdown.

The design is a conventional modular monolith with explicit adapters, centralized errors, structured
request logging, and process-level configuration. The main operational caveats are process-local rate
limiting, no application-level request timeout, no distributed log sink, and a few TTL/verification
gaps already noted.

### `app.js` middleware order

`Backend/app.js:15-83` installs middleware in this order:

1. **`requestId`**
   - Reads `x-request-id` if present and non-empty; otherwise generates a UUID.
   - Stores it on `req.id` and returns it in the `X-Request-Id` response header.
   - This runs before logging so every request log can use the same ID.

2. **`pino-http`**
   - Uses the shared pino logger.
   - `genReqId: (req) => req.id` reuses the request ID.
   - `autoLogging` is disabled only in tests.
   - Redacts `req.headers.authorization` and `req.headers.cookie`.

3. **`helmet()`**
   - Applies default security headers.
   - Because the backend returns JSON, the browser-facing CSP is not the primary concern here; the
     Angular app has its own headers. Helmet still adds sensible defaults for the API.

4. **`cors(...)`**
   - Allows requests with no `Origin` (curl, server-to-server, some SSR).
   - Allows any configured origin, or any origin if `CORS_ORIGIN` contains `*`.
   - Rejects other origins with `ApiError.forbidden`.
   - Uses `credentials: true` so the refresh cookie works from the configured frontend.

5. **The payment webhook raw-body route**
   - Mounted before `express.json`.
   - `express.raw({ type: 'application/json', limit: '1mb' })` preserves the exact bytes.
   - Stores the buffer on `req.rawBody`.
   - This is required for Razorpay HMAC verification; if JSON parsing ran first, the raw bytes would
     be gone. Q12 covers the payment side.

6. **JSON and URL-encoded parsers**
   - `express.json({ limit: '1mb' })`
   - `express.urlencoded({ extended: true, limit: '1mb' })`

7. **`cookieParser()`**
   - Needed for the guest cart and refresh cookies.

8. **Health routes**
   - `GET /health` is liveness; returns status, environment, and uptime.
   - `GET /health/ready` pings PostgreSQL and returns `503` with `{ database: 'down' }` on failure.
   - Health is registered before the API rate limiter, so readiness probes are not throttled.

9. **Global API rate limiter**
   - Mounted at `/api`.
   - Defaults to 300 requests per 15 minutes; skipped in tests.
   - Auth routes add a stricter 30-requests/15-minute limiter on register, login, refresh,
     forgot-password, reset-password, verify-email, and resend-verification.

10. **`/api/v1` router**
    - `src/routes/index.js` eagerly mounts every feature router.

11. **`notFound`**
    - Converts any unmatched route into an `ApiError.notFound` with method and original URL.

12. **`errorHandler`**
    - Normalizes known errors and emits the standard error envelope with `requestId`.

```mermaid
flowchart TD
    A[HTTP request] --> B[requestId]
    B --> C[pino-http]
    C --> D[helmet]
    D --> E[cors]
    E --> F{/api/v1/payments/webhook?}
    F -->|yes| G[express.raw + req.rawBody]
    F -->|no| H[express.json / urlencoded / cookieParser]
    G --> H
    H --> I[health routes]
    I --> J[/api rate limiter]
    J --> K[/api/v1 router]
    K --> L[notFound]
    L --> M[errorHandler]
```

The webhook handler is registered as its own route before the JSON parser. It is then matched by the
normal router chain through `apiRouter`; the raw parser has already populated the body by then.

### Logging

Logging uses **pino** and **pino-http**:

- `pino({ level: config.logLevel })` creates the process logger.
- `pino-http` writes one request log per request in development/production.
- `req.id` is the request ID, so the response header and the log entry can be correlated.
- Authorization and cookie headers are redacted.
- Request bodies are not logged by default.
- 5xx responses are logged with the full error object by `errorHandler`.
- 4xx responses are not logged as errors by `errorHandler`; pino-http's request log still records the
  request/status.

Background code uses `console.log`/`console.error`:

- boot and shutdown messages in `index.js`;
- email worker sent/retry messages;
- RabbitMQ reconnect messages;
- payment-expiry sweep failures.

That means logs are not uniformly structured or correlated outside the request path. There is also no
log shipping, rotation, sampling, or request-body redaction configuration beyond the two headers.

### Error handling and the API envelope

`Backend/src/middleware/errorHandler.js` is the single error boundary:

- `ApiError` preserves its status, message, and details.
- Zod errors become `400 Validation failed` with `path`, `message`, and `code` per issue.
- Expired JWTs become `401 token_expired`; malformed tokens become `401 invalid_token`.
- Malformed JSON becomes `400 Invalid JSON body`.
- PostgreSQL error codes are mapped:
  - `23505` unique violation → `409`
  - `23503` foreign-key violation → `400`
  - `23502` not-null violation → `400`
  - `22P02` invalid text representation → `400`
  - `23514` check violation → `400`
- Everything else becomes `500 Internal server error`.
- The response always has `success: false` and includes `requestId` when available.
- If headers were already sent, it delegates to Express's default error path.

This is a good pattern: controllers stay thin, services can throw domain-meaningful errors, and the
client always gets the same shape.

### `index.js` process lifecycle

`Backend/index.js`:

1. Requires `app`, config, the pool, the orders service, the queue, and the email worker.
2. Calls `app.listen(config.port)`.
3. Calls `void startEmailWorker()`; the worker retries RabbitMQ startup every 5 seconds.
4. Starts a 60-second payment-expiry timer only when payments use Razorpay and the process is not in
   test mode.
5. `unref()`s the timer so it does not keep the event loop alive by itself.
6. On `SIGINT`/`SIGTERM`:
   - clears the timer;
   - closes the HTTP server;
   - closes the queue and the PostgreSQL pool with `Promise.allSettled`;
   - exits `0` or `1`.

Weaknesses:

- There is no forced-shutdown timeout. If an open connection or worker refuses to close, the process
  can hang.
- The email worker is started after the HTTP listener, so there is a brief window where the API is
  accepting requests before the worker is listening. That is normal, but it is an ordering choice.
- The payment reaper is in-process. Multiple backend replicas would each run their own interval,
  although the SQL uses `SKIP LOCKED` and a process-level `expireRunning` guard. It is not a
  distributed scheduler.
- Shutdown does not mark readiness as draining before closing; load balancers may still route new
  requests during the close window.

### Runtime libraries and why they are present

| Dependency                      | Role                                                 |
| ------------------------------- | ---------------------------------------------------- |
| `express`                       | HTTP router/middleware framework                     |
| `cors`                          | Origin allowlist and credential headers              |
| `helmet`                        | Security headers                                     |
| `cookie-parser`                 | Parses guest-cart and refresh cookies                |
| `pino`, `pino-http`             | Structured application/request logs                  |
| `express-rate-limit`            | Global and auth-specific request throttling          |
| `pg`                            | PostgreSQL pool, parameterized queries, transactions |
| `zod`                           | Request/environment validation                       |
| `bcryptjs`                      | Password hashing/verification                        |
| `jsonwebtoken`                  | Access/refresh JWT signing and verification          |
| `uuid`                          | UUID v7 application IDs                              |
| `dotenv`                        | Loads `Backend/.env` before env validation           |
| `nodemailer`                    | SMTP mail transport                                  |
| `handlebars`                    | Email template rendering                             |
| `amqplib`                       | RabbitMQ queue adapter                               |
| `@aws-sdk/client-s3`            | MinIO/S3 operations and public URLs                  |
| `@aws-sdk/s3-request-presigner` | Presigned PUT/GET URLs                               |
| `razorpay`                      | Payment order, capture, fetch, refund, void APIs     |

Development tooling:

| Tool              | Role                                               |
| ----------------- | -------------------------------------------------- |
| `node-pg-migrate` | Timestamped SQL migrations in `Backend/migration/` |
| `nodemon`         | Legacy-watch hot reload for Docker/Windows mounts  |
| `vitest`          | Test runner                                        |
| `supertest`       | HTTP-level tests without a live network            |

There is no ESLint or lint script. Prettier conventions live in the frontend config and the repo
editor config; backend formatting is not enforced by a script. TypeScript is not used on the backend;
the code is CommonJS JavaScript with zod as the runtime schema boundary.

### Backend practices worth knowing

**Good practices**

- Clear layer flow: routes → controller → service → model.
- `validation.js` owns zod schemas; controllers read `req.validated`.
- Models own SQL; services own business rules and transactions.
- Parameterized SQL everywhere; no string-interpolated user values.
- Money is integer paise end to end.
- Env validation fails fast at boot.
- Adapters isolate MinIO, SMTP, RabbitMQ, and Razorpay.
- Central error envelope with a request ID.
- Auth uses typed JWTs, hashed refresh tokens, and httpOnly cookies.
- CORS is allowlisted and credentialed; logs redact credentials.
- Health has separate liveness and readiness endpoints.
- `app.js` exports the app for Supertest; `index.js` owns the process. That separation makes tests
  cleaner.
- Docker startup runs migrations and storage bootstrap before the dev server.

**Operational limitations**

- Rate limiting uses the default in-memory store. It is per process, not shared across replicas, and
  resets on restart.
- The webhook has no separate rate-limit policy. Its raw-body route is registered before the global
  `/api` limiter, but after its handler calls `next()` the request still passes through that limiter
  and the `/api/v1` router. It relies primarily on signature verification.
- No application-level request timeout is configured; Node/Express defaults apply. Body size is
  capped by the global 1 MB parsers, with no per-route override.
- No compression middleware; JSON responses are small enough for the current app.
- No OpenAPI/Swagger contract; the docs are the routes, validation, and explainer files.
- No distributed tracing beyond the request ID; no metrics endpoint.
- `requestId` trusts any non-empty incoming `x-request-id` without checking length or format. It is
  echoed in the response and logs, so clients can choose their own correlation strings.
- `trust proxy` is enabled only in production, and only for one hop. That is correct for a single
  reverse proxy but wrong for a different topology.
- `CORS_ORIGIN=*` is allowed by config. With `credentials: true`, the middleware reflects the request
  origin rather than emitting a literal `*`, but it still means any origin can make credentialed
  requests. Use explicit origins outside development.
- Cookie-based refresh with `SameSite=Lax` plus bearer access tokens is the CSRF model. There is no
  separate CSRF token.
- The database pool uses `pg` defaults; there is no explicit max, idle timeout, or statement timeout
  in `config/db.js`.
- Tests do not require a real database; they cover validation, middleware, routing, and selected
  service behavior. They are not a full integration/load test suite.
- Backend has no lint/format command despite Prettier conventions in the repo.
- Background jobs log via `console`, so their logs are not in the pino request stream.

### Likely interview questions for the application shell

- Why is the webhook route mounted before `express.json`?
- Why does `requestId` run before `pino-http`?
- What does health/readiness prove, and what does it not prove?
- Why are there two rate limiters?
- How would rate limiting change with multiple backend replicas?
- What is redacted in logs, and what is still potentially sensitive?
- Why is `trust proxy` production-only?
- Why is the app split into `app.js` and `index.js`?
- How does graceful shutdown work, and where could it hang?
- Which dependencies are infrastructure adapters, and why are they not imported directly by
  features?

---

## Cross-cutting assessment for Q16-Q19

- Seller notifications are a compact read model, not an event system. The watermark approach is
  cheap and adequate for a console refresh, but it cannot represent per-item read state or
  notification history, and its category counts have different ownership semantics.
- The seller backend is split by domain rather than by URL prefix. That is the right direction for a
  growing marketplace, but the route composition and approval-error semantics should be unified
  before more seller features are added.
- The users module is a shared identity repository plus profile/address feature. Its main gaps are
  email re-verification, default-address edge cases, and the lack of account deletion/anonymization.
- The utils layer is deliberately small and mostly consistent. The notable drift is duplicated
  pagination rules and a JWT TTL parser that can silently disagree with jsonwebtoken.
- `app.js` has a sound middleware order and a clear error boundary. The main production risks are
  process-local rate limiting, missing application-level timeouts/draining, and unstructured
  background logs rather than request routing or validation.
