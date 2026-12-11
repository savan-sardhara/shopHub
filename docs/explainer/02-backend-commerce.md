# Backend commerce and storefront content: Q7-Q15

> **Status:** answers for Q7-Q15. Q7-Q10 cover cart, catalog, email/queue delivery, and homepage
> merchandising. Q11-Q15 cover orders, payments, product reports, returns/refunds, and reviews.
>
> **Scope:** storefront reads, guest/user carts, checkout orchestration, stock, orders, payment
> attempts, Razorpay, after-sales returns, product reports, and reviews.
>
> **Primary files:** `Backend/src/modules/{cart,catalog,email,homepage,orders,payments,product-reports,returns,reviews}/`,
> `Backend/src/modules/{seller-orders,seller-products}/`, the payment/queue/mailer/storage adapters
> in `Backend/src/infra/`, and the matching Angular feature modules.

These modules look different on purpose:

- `cart` is a stateful, user-and-cookie-aware service.
- `catalog` is a mostly read-only query/presentation layer with a small stock-writing surface.
- `email` is a producer plus a background consumer; it is not a normal request/response module.
- `homepage` is a singleton configuration module that composes catalog data at read time.
- `orders` owns the checkout transaction, snapshot, stock hold, and status history.
- `payments` owns provider attempts, verification, webhooks, cancellation, and refunds.
- `product-reports`, `returns`, and `reviews` are bounded customer/seller workflows with their own
  scoping and state machines.

The shared pattern is still `routes -> controller -> service -> model`, with `presenter.js` added
when raw database rows must become a stable API shape.

---

## Q7. Cart presenter, the cookie file, and the cart internals

### Where the code lives

`Backend/src/modules/cart/`:

| File            | Responsibility                                                                         |
| --------------- | -------------------------------------------------------------------------------------- |
| `routes.js`     | Mounts `/api/v1/cart`; applies `optionalAuth`; validates writes.                       |
| `controller.js` | Reads the guest cookie, calls the service, and sets/clears the cookie.                 |
| `service.js`    | Resolves guest/user carts, merges them, validates stock, and exposes checkout helpers. |
| `model.js`      | SQL for `carts`, `cart_items`, and joined product data.                                |
| `presenter.js`  | Converts raw cart rows into the client-facing cart and totals shape.                   |
| `cookie.js`     | Guest-cookie name, path, TTL, token generation, token hashing, and options.            |
| `validation.js` | Zod schemas for add/update item payloads and item IDs.                                 |

Relevant migration: `Backend/migration/1796753947651_create-cart-orders-tables.cjs`.

### What the presenter is and why it exists

`presentCartItem()` in `Backend/src/modules/cart/presenter.js:11` receives a joined row containing
both cart-item data and product data. The row uses database names and database types:

- `product_id`, `product_title`, `price_paise`, `stock_quantity`, `primary_image_key`;
- numeric values may arrive as strings from PostgreSQL;
- the image is stored as an object key, not a browser URL.

The presenter turns that into a stable cart response:

- camelCase client fields: `productId`, `pricePaise`, `lineTotalPaise`, `stockQuantity`;
- `imageUrl` from `getPublicUrl(row.primary_image_key)`;
- `maxQuantity = min(10, stockQuantity)`;
- `available` and `inStock` derived from product status, stock, and requested quantity;
- `lineTotalPaise = pricePaise * quantity`.

`presentCart()` at `cart/presenter.js:37` then computes:

- `itemCount` and `subtotalPaise` from **available** lines only;
- `hasUnavailable` if any line is inactive, out of stock, or over stock;
- shipping and totals through `calculateTotals()` in `Backend/src/utils/pricing.js`;
- `freeShippingRemainingPaise`;
- an empty cart through `emptyCart()`.

This matters because the same cart API feeds the Angular header badge, the cart page, and checkout.
The database row is not the API contract. Without a presenter, changing a column name or moving image
URL generation would leak into every frontend consumer.

The presenter also centralizes money rules. The cart does not store a line total or a cart total;
those are derived from current product price and quantity. That is a deliberate choice: the cart is
not an invoice. The price is frozen later, in the order snapshot, not in the cart. Q11 covers that
freeze.

### Why `cookie.js` is a separate file

There is no `cookie` folder. It is one file inside the cart module:
`Backend/src/modules/cart/cookie.js`.

It is separate for three concrete reasons:

1. **It is HTTP transport, not cart business logic.** The service must not know about Express
   `res.cookie()` or cookie paths.
2. **Several layers need the same constants.** The controller sets/clears cookies; the service
   creates and hashes guest tokens; tests assert the options.
3. **Cookie correctness is security-sensitive.** Keeping the name, path, `httpOnly`, `sameSite`,
   `secure`, TTL, and hashing in one place prevents controller/service drift.

The cookie details are:

- name: `shophub_cart`;
- path: `/api/v1` — broad enough for cart, checkout, and order endpoints, not the whole site;
- `httpOnly: true` — JavaScript cannot read the guest token;
- `sameSite: 'lax'` — normal navigation works; cross-site state-changing posts do not get the
  cookie in modern browsers;
- `secure: config.isProduction`;
- 30-day browser lifetime and 30-day database `expires_at`;
- raw guest token: 32 random bytes encoded as base64url;
- database value: SHA-256 hex of the raw token, never the raw token.

This is the same idea as refresh tokens: the browser holds the secret; the database holds a
verifier. If the cart table leaks, the attacker cannot replay the raw cookie values.

### Guest cart, user cart, and merge flow

The `carts` table enforces exactly one owner:

- `user_id` is unique and nullable;
- `guest_token_hash` is unique and nullable;
- a check constraint requires exactly one of them to be set.

`cart_items` has a unique `(cart_id, product_id)`, a quantity check of 1–10, and a product foreign
key. The cart module adds a business cap of 50 distinct products.

The main resolver is `resolveCart()` in `cart/service.js:50`.

```mermaid
sequenceDiagram
    participant Browser
    participant Routes as cart/routes.js
    participant Controller as cart/controller.js
    participant Service as cart/service.js
    participant DB as PostgreSQL

    Browser->>Routes: GET /api/v1/cart (optional cookie)
    Routes->>Controller: optionalAuth + controller
    Controller->>Service: getCart({ userId, guestToken })
    alt guest, no cart
        Service-->>Controller: emptyCart, no new token
        Controller-->>Browser: empty cart (no Set-Cookie)
    else guest, existing cart
        Service->>DB: findGuestCart(hash(token))
        Service->>DB: findCartItems(cart.id)
        Service-->>Controller: presented cart
        Controller-->>Browser: cart
    else signed-in, guest cookie present
        Service->>DB: findUserCart FOR UPDATE
        Service->>DB: findGuestCart FOR UPDATE
        Service->>DB: merge items, delete guest cart
        Service-->>Controller: merged cart + guestMerged
        Controller-->>Browser: cart + Clear-Site cookie
    end
```

Important details:

- A guest cart is created lazily. `GET /cart` with no cookie returns an empty cart and does **not**
  create a row or set a cookie. The first write (`POST /cart/items`, etc.) creates the cart.
- Guest cart lookups reject rows whose `expires_at` is in the past.
- Signed-in requests use the user cart. If a guest cookie is also present, the service enters a
  transaction, locks both carts, merges guest lines into the user cart, deletes the guest cart, and
  asks the controller to clear the guest cookie.
- Merge deduplicates by product and caps the merged quantity at 10. It also respects the 50-product
  cap. Guest lines that would be skipped because of the product cap are simply not merged.
- Merge does **not** re-check live stock or product status. It only moves quantities. The resulting
  cart can contain an unavailable line; the presenter marks it unavailable and checkout rejects it.
- `sendCart()` in `cart/controller.js:15` sets the guest cookie only for a guest with a token and
  clears it when the request is authenticated. `clearCart` always clears it.

### What happens when an item is added or updated

`addItem()` at `cart/service.js:118`:

1. Resolves or creates the cart inside a transaction.
2. Loads the product through `catalogService.getProductForCart(productId, client)`. That query
   requires an active product in an active category.
3. Rejects zero stock.
4. Combines the existing line quantity with the requested quantity.
5. Enforces the per-line maximum (10) and the current stock.
6. Updates the existing line or inserts a new one, then enforces the 50-distinct-product cap.
7. Reloads and presents the cart.

`updateItem()` and `removeItem()` use the same resolver and transaction. Item ownership is enforced
by scoping every query to `cart.id`; the client cannot edit another cart's item by guessing an item
ID.

Stock is checked, but **not reserved**, in the cart. That is normal e-commerce behavior. Between
adding to the bag and checkout, another customer can buy the last unit. The real stock decision
happens in checkout/order creation, which is explained in Q11.

### Checkout-facing helpers

The cart module exports three helpers used by orders/payments:

- `getCartForCheckout()` (`cart/service.js:211`) locks the cart, loads all items, optionally filters
  to selected `itemIds` for partial checkout, and rejects inactive products, zero stock, or requested
  quantity above stock. It throws before any order is created.
- `clearCheckedOutCart()` removes either the selected lines or the whole cart after the order
  transaction.
- `restoreCartItems()` (`cart/service.js:258`) puts lines back when payment start fails or a pending
  payment expires. It caps restored quantities at 10 through `addCartItemQuantity()`.

These are service-level helpers, not controller endpoints. That keeps checkout orchestration inside
the order/payment transaction instead of making the frontend compensate manually.

### Cart findings and design assessment

**What is good**

- Guest token hashing and `httpOnly` cookies are the right baseline.
- The exactly-one-owner database constraint prevents a cart from being both a user cart and a guest
  cart.
- Merge is transactional and uses `FOR UPDATE`; two concurrent requests cannot both merge the same
  guest cart cleanly.
- Checkout revalidates stock; the cart is not trusted as a reservation.
- The presenter centralizes totals and unavailable-line semantics.

**Real weaknesses / things to know**

- There is no guest-cart cleanup job. `carts.expires_at` is indexed, but no periodic delete exists
  in `Backend/index.js`; only payment-order expiry is swept. Over time, abandoned guest carts and
  their items can accumulate. A scheduled cleanup of expired guest carts would be a sensible
  production task.
- `carts.updated_at` is not updated on signed-in item writes. `updateCartItemQuantity()` updates
  `cart_items.updated_at`, while `presentCart()` reports `carts.updated_at`. For a signed-in cart,
  that timestamp can remain at cart creation time. If the API is meant to expose “cart last
  changed,” this is misleading.
- Merge does not validate stock/status for guest lines. This is intentional for cheapness, but it
  means the merged response can immediately contain unavailable lines.
- `MAX_CART_ITEMS = 50` is hardcoded in `cart/service.js`, while the per-line max is in
  `utils/pricing.js`. These are both cart policy constants but live in different places.
- Cart pricing is always current product price. If a product price changes while it is in a bag, the
  customer sees the new price. That is a business decision, not a bug, but it should be stated
  explicitly in checkout tests.

### Likely interview questions for the cart

- Why is the guest token hashed in the database?
- Why does `GET /cart` not create a guest cart?
- How do you prevent two concurrent requests from merging the same guest cart twice?
- Why does the cart not reserve stock?
- Why does the cart presenter filter unavailable lines out of the subtotal but still return them?
- What happens to a guest cart after login?
- Where would you add abandoned-cart cleanup?

---

## Q8. Catalog presenter and the catalog module

### Where the code lives

`Backend/src/modules/catalog/`:

| File            | Responsibility                                                                   |
| --------------- | -------------------------------------------------------------------------------- |
| `routes.js`     | Public category and product reads under `/api/v1`.                               |
| `controller.js` | HTTP status/envelope only.                                                       |
| `service.js`    | Public reads plus product-for-cart and stock reserve/restore primitives.         |
| `model.js`      | SQL, filters, sorting, category counts, images, related products, stock updates. |
| `presenter.js`  | Public category/product shapes, attributes, discounts, image URLs, ratings.      |
| `validation.js` | Slug validation and product-list query parsing.                                  |

Relevant migrations:

- `Backend/migration/1796671321726_create-catalog-tables.cjs`;
- `Backend/migration/1796950000000_create-product-reviews.cjs` for rating/review indexes;
- `Backend/migration/1796850000000_add-seller-ownership-to-products.cjs` for seller ownership.

### Public request flow

```mermaid
flowchart LR
    A[GET /api/v1/products] --> B[validation.js<br/>zod query parsing]
    B --> C[controller.listProducts]
    C --> D[catalog/service.listProducts]
    D --> E[catalog/model.findProducts]
    E --> F[(products + categories<br/>+ product_images + product_reviews)]
    D --> G[presenter.presentProductSummary]
    G --> H[API response<br/>camelCase, image URLs, rating, attributes]
```

`routes.js` exposes only four public reads:

- `GET /categories`;
- `GET /categories/:slug`;
- `GET /products`;
- `GET /products/:slug`.

There are no public write routes. Product writes live in `seller-products` and admin merchandising.
The catalog service does contain stock-writing methods because checkout needs to decrement and
restore stock; those methods are internal service calls, not HTTP endpoints.

### What the catalog presenter does

`presentProductSummary()` in `Backend/src/modules/catalog/presenter.js:88` converts a joined
database row into the storefront product card/detail shape.

It handles:

- category nesting: `{ id, name, slug }`;
- numeric conversion for prices, stock, rating, review count, and position;
- discount calculation through `toDiscountPercent()`;
- primary image URL through `getPublicUrl()`;
- `inStock` from `stock_quantity`;
- `ratingAverage` and `reviewCount` from published review aggregates;
- `attributes` through `toAttributes()`.

`toAttributes()` is more than a map. It:

- ignores non-object attribute payloads;
- orders known keys by `attributeOrder`;
- sorts unknown keys alphabetically after known keys;
- maps internal keys to human labels (`burn_time` → `Burn time`);
- humanizes unknown keys by replacing `_`/`-` and capitalizing words;
- stringifies values for display.

`presentCategory()` maps category fields and resolves `image_key` to `imageUrl`.

`presentProductDetail()` spreads the summary and adds:

- `description`;
- image rows as `{ id, url, alt, position }`.

It intentionally does **not** expose `storage_key`. The public contract gets URLs, not storage
implementation details. The tests in `Backend/test/catalog.test.js:56` assert exactly that.

### Why a presenter is used in catalog

The raw product row is not safe or convenient as an API contract:

- it contains storage keys;
- it uses snake_case;
- it contains multiple aliases from joins (`category_name`, `category_slug`, `primary_image_key`);
- it contains raw JSON attributes that need label/ordering decisions;
- it contains review aggregates that need numeric normalization;
- it contains internal status/seller fields that public catalog should not expose.

The presenter keeps those decisions out of the model and controller. The model returns SQL-shaped
data; the service composes use cases; the presenter defines the public representation.

This also lets the homepage reuse catalog reads. `homepage/service.js` calls
`catalogService.listCategories()` and `catalogService.listProducts()`, which already return
presented data. The homepage does not duplicate category/product serialization.

### Catalog model details worth knowing

`productSummaryColumns` in `model.js` computes, per product:

- the primary image via a correlated subquery ordered by `position, created_at`;
- published rating average and review count via correlated subqueries.

`findProducts()` at `model.js:125` builds a parameterized `WHERE`:

- `p.status = 'active'`;
- `c.is_active = true`;
- optional category slug;
- optional `q` against title, brand, and description with `ILIKE`;
- optional rupee price range, already converted to paise by validation;
- optional featured flag.

It runs the page query and total count in parallel and returns `{ rows, total }`. Sorting is a
whitelist in `sortClauses`, not user-provided SQL. `buildMeta()` turns the total into pagination
metadata.

`findProductBySlug()` fetches one active product in an active category, then the service fetches
images and related products in parallel. Related products are same-category, active, excluding the
current product, limit 4. There is no fallback to other categories if the category has fewer than
four other products.

`findPurchasableProductById()` is the cart-facing query. It requires active product and active
category but does not require stock; the cart service checks stock immediately afterward.

`decrementStock()` at `model.js:203` is the important concurrency primitive:

```sql
UPDATE products
SET stock_quantity = stock_quantity - $2, updated_at = now()
WHERE id = $1
  AND status = 'active'
  AND stock_quantity >= $2
RETURNING id, title, stock_quantity;
```

The condition and decrement are one atomic statement. Two buyers cannot both decrement below zero.
If no row is returned, `reserveStock()` throws a conflict. `incrementStock()` restores stock on
cancellation/refund paths. Q11 explains when those are called.

### Validation details

`productListQuery` in `catalog/validation.js`:

- rejects unsafe slugs with a strict lowercase/hyphen regex;
- allows `q` up to 120 characters;
- parses `min_price` and `max_price` as integers, then multiplies by 100;
- validates `min_price <= max_price`;
- whitelists sort values;
- caps `page` at 10,000 and `limit` at 100.

Note the interaction: because the fields use `.int()`, a decimal rupee value such as `19.99` is
rejected; the API expects whole rupees. That is consistent with the public UI but is an API
constraint worth knowing.

### Catalog findings and design assessment

**What is good**

- Model/service/presenter separation is clear.
- The public API never exposes storage keys.
- The conditional stock update is race-safe.
- Sorting is whitelisted and all filters are parameterized.
- Catalog reads are reusable by the homepage.

**Real weaknesses / things to know**

- Search is `ILIKE '%q%'` against title, brand, and description. A leading wildcard cannot use a
  normal B-tree index. With a large catalog, this becomes a full scan. A production search path
  should use PostgreSQL full-text/trigram indexes or an external search service.
- Rating and review-count aggregates are correlated subqueries on every product row. The
  `(product_id, status, created_at)` review index helps, but at scale a denormalized rating summary
  or materialized view is more predictable.
- The count query repeats the joins/filter logic. That is fine for correctness, but it doubles
  filter work on every listing.
- Related products are same-category only. Empty or one-product categories produce no related
  recommendations.
- `catalog/service.js` mixes public catalog reads with stock reserve/restore operations. That is a
  pragmatic boundary because stock lives on `products`, but it means “catalog” is also an inventory
  dependency for orders. Keep that in mind when refactoring modules.
- There is no cache or ETag on catalog/homepage reads; SSR and client navigation hit PostgreSQL each
  time. This is acceptable for the current size but is a scaling limit.

### Likely interview questions for catalog

- Why does the catalog presenter exist instead of returning SQL rows?
- How is the primary image chosen?
- How does the API prevent price-filter SQL injection?
- Why is `decrementStock` safe under concurrency?
- Why is search slow at scale, and what would you change first?
- Why does the homepage reuse catalog services instead of querying products itself?

---

## Q9. Email templates, worker, queue, and token expiry

### Where the code lives

`Backend/src/modules/email/`:

| File                  | Responsibility                                                         |
| --------------------- | ---------------------------------------------------------------------- |
| `service.js`          | Builds email jobs and URLs; publishes `email.send`.                    |
| `template.service.js` | Loads/compiles Handlebars, wraps the body in the layout, renders text. |
| `worker.js`           | Consumes `email.send`, renders, and asks the mailer to send.           |
| `templates/*.hbs`     | HTML body templates, text fallbacks, and shared layout.                |

Supporting files:

- `Backend/src/infra/queue/index.js`, `memory.js`, `rabbitmq.js`;
- `Backend/src/infra/mailer/index.js`, `console.js`, `smtp.js`;
- `Backend/index.js` starts the worker;
- `Backend/src/modules/auth/service.js` creates action tokens and calls email service.

### The full flow

```mermaid
sequenceDiagram
    participant Auth as auth/service.js
    participant Tokens as auth_action_tokens
    participant MailSvc as email/service.js
    participant Queue as infra/queue
    participant Worker as email/worker.js
    participant Tpl as template.service.js
    participant Mailer as infra/mailer

    Auth->>Tokens: invalidate previous active token + insert hash (TTL)
    Auth->>MailSvc: sendVerificationEmail(user, raw token)
    MailSvc->>Queue: enqueue("email.send", {to, from, subject, template, data})
    alt QUEUE_DRIVER=memory
        Queue->>Worker: call handler via setTimeout (same process)
    else QUEUE_DRIVER=rabbitmq
        Queue->>Queue: durable shophub.email.send message, persistent
        Queue->>Worker: consume with prefetch 5
    end
    Worker->>Tpl: renderEmail(template, data)
    Tpl-->>Worker: { html, text }
    Worker->>Mailer: sendMail(...)
    Mailer-->>Worker: provider id
    Worker->>Queue: ack, or republish/retry up to 3 on failure
```

The request path does **not** wait for SMTP. Registration, verification, and password reset enqueue a
job. That keeps the auth transaction fast and means a mail outage does not roll back an account
change.

### Email service: producer side

`queueEmail()` at `email/service.js:23` creates the job payload:

- `to`;
- `from`;
- `subject`;
- `template`;
- `data`.

`sendVerificationEmail()` builds:

```text
${FRONTEND_URL}/verify-email?token=${encodeURIComponent(token)}
```

`sendPasswordResetEmail()` builds:

```text
${FRONTEND_URL}/reset-password?token=${encodeURIComponent(token)}
```

Both include a human-readable expiry from `formatDuration()`:

- `EMAIL_VERIFICATION_TTL_MINUTES`, default `1440` → “1 day”;
- `PASSWORD_RESET_TTL_MINUTES`, default `60` → “1 hour”.

`sendWelcomeEmail()` and `sendPasswordChangedEmail()` do not carry tokens.

`userData()` accepts either `fullName` or `full_name`, because auth service passes a presented user
in some paths and a raw row in others. That is a small compatibility shim, not a domain rule.

### Templates and rendering

`template.service.js`:

- reads templates from `templates/` and caches the file contents in a `Map`;
- compiles with Handlebars and `noEscape: false` (HTML escaping on);
- computes `appName`, `frontendUrl`, `supportEmail`, `year`, and `firstName`;
- renders the body template;
- wraps the body in `layout.hbs`;
- uses a dedicated `.txt.hbs` if present, otherwise strips HTML tags from the body.

The shared layout contains the visual shell, header, footer, and a hidden preheader slot. The body
templates use escaped values such as `{{firstName}}`, `{{email}}`, `{{verifyUrl}}`, and
`{{expiresIn}}`. `{{{body}}}` is intentionally unescaped because the body was already rendered from
trusted templates.

The `supportEmail` context value comes from `config.mail.smtp.user` or
`'support@shophub.local'`. That is convenient but slightly odd: the SMTP login address is not
necessarily the public support address. The fallback prevents an empty footer link.

### Token lifecycle and expiry

Action-token creation is in `auth/service.js:23`.

For each new verification/reset token:

1. Generate 32 random bytes → base64url raw token.
2. SHA-256 hash the raw token.
3. In one transaction, mark all existing unconsumed tokens of the same user/type as consumed.
4. Insert the new hash and `expires_at = now() + TTL`.

The database table is `auth_action_tokens`
(`Backend/migration/1797010000000_create-auth-action-tokens.cjs`):

- `type` is `email_verification` or `password_reset`;
- `token_hash` is unique;
- `expires_at` is required;
- `consumed_at` marks use;
- indexes support `(user_id, type, created_at)` and `expires_at`.

`consume()` in `auth-action-token.model.js:26` is an atomic single-use update:

```sql
UPDATE auth_action_tokens
SET consumed_at = now()
WHERE token_hash = $1
  AND type = $2
  AND consumed_at IS NULL
  AND expires_at > now()
RETURNING ...;
```

If it returns no row, the link is invalid, expired, already used, or the wrong type.

Auth behavior:

- **Register:** creates the user, issues tokens, then sends verification mail in the background.
  If email fails, the account still exists.
- **Verify email:** consumes the verification token, marks `email_verified_at`, sends a welcome
  email, and does **not** create an auth session. The frontend must sign in or continue with the
  matching signed-in account.
- **Login:** only blocks unverified users when `EMAIL_VERIFICATION_REQUIRED=true`.
- **Resend verification:** only sends for an active, unverified user; always returns `sent: true`.
- **Forgot password:** always returns `sent: true`; unknown/inactive users get no token or email.
- **Reset password:** consumes the reset token, updates the password hash, marks the email verified,
  revokes all refresh tokens, then sends a password-changed email.
- **Password changed email:** informational; it does not contain a token.

A key nuance: `EMAIL_VERIFICATION_REQUIRED=false` does not auto-verify the account. It only stops
login from enforcing verification. The account can remain unverified until the user clicks the
link, which is why the account UI can still show a resend banner. This is a product policy choice
that is easy to misread.

### Queue adapter behavior

`Backend/src/infra/queue/index.js` selects by `QUEUE_DRIVER`.

**Memory queue** (`memory.js`):

- jobs are published on the in-process event bus;
- if a handler is registered, it runs via `setTimeout(..., 0)`;
- a failed handler is logged; there is no persistence, retry schedule, or cross-process delivery;
- if the process exits, queued work is gone.

**RabbitMQ queue** (`rabbitmq.js`):

- queue name is derived from `RABBITMQ_EMAIL_QUEUE`;
- with the default `shophub.email`, the job queue becomes `shophub.email.send`;
- queue is durable, messages are persistent, content type is JSON;
- worker uses `prefetch = 5`, manual ack, and parses JSON;
- invalid JSON is `nack`ed without requeue;
- handler failure is retried by republishing with `x-attempts`; after 3 attempts the message is
  `nack`ed without requeue;
- broker/channel close schedules reconnect every 5 seconds and re-binds registered workers;
- shutdown closes the channel/connection quietly.

`Backend/index.js` calls `void startEmailWorker()` after the HTTP server starts. The worker catches
startup failures and retries; it does not block server boot.

### Mailer adapter behavior

`MAIL_DRIVER` selects:

- `console`: logs the recipient and subject and returns a fake provider ID;
- `smtp`: creates a Nodemailer transport from `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`,
  `SMTP_USER`, `SMTP_PASSWORD`.

Config validation requires `SMTP_HOST` when `MAIL_DRIVER=smtp`. Legacy aliases
`EMAIL_TRANSPORT`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASS`, and
`EMAIL_FROM` are still normalized in `config/env.js`. Compose sets `QUEUE_DRIVER=rabbitmq`; the
backend fallbacks are `memory` and `console`.

### Email findings and design assessment

**What is good**

- Auth never waits for SMTP.
- Tokens are random, hashed, single-use, typed, and expiring.
- Creating a new token invalidates the previous active one for that user/type.
- Password reset revokes all refresh tokens.
- RabbitMQ provides durable delivery and restart reconnection.
- Handlebars escapes user data by default.

**Real weaknesses / things to know**

- `layout.hbs` has a `{{preheader}}` slot, but `renderEmail()` never passes `preheader` into the
  context. Unless a caller adds it to `data`, the hidden inbox preview text is always empty.
- The memory queue can lose jobs if enqueued before the worker is registered or if the process exits
  before the `setTimeout` runs. It is a development adapter, not a production queue.
- RabbitMQ retries by republishing and acking the original. Without a provider-side idempotency key,
  a crash between send and ack can produce duplicate emails. Email is at-least-once in practice.
- Failed jobs are dropped after the third attempt; there is no dead-letter queue or admin retry UI.
- `deleteExpired()` exists on the action-token model but is never scheduled. Expired token rows
  accumulate.
- Forgot-password swallows token/email errors and still returns success. That is good for account
  enumeration resistance, but operationally it hides mail failures.
- Verification and welcome emails are fire-and-forget. A user can be verified even if the welcome
  email fails.
- `supportEmail` being derived from the SMTP username is a convenience, not a clean support-contact
  configuration.
- Email verification is offline from the auth session by design; the frontend must handle
  “verified but not signed in.”

### Likely interview questions for email

- Why is email queued instead of sent in the request?
- What exactly is hashed in `auth_action_tokens`, and why?
- How does a verification link become single-use?
- What happens if RabbitMQ is down when a user registers?
- What happens if the SMTP server accepts a message but the worker crashes before ack?
- Why does password reset mark the email verified?
- Where would you add dead-letter handling and token cleanup?

---

## Q10. Homepage module and storefront configuration

### Where the code lives

`Backend/src/modules/homepage/`:

| File            | Responsibility                                                          |
| --------------- | ----------------------------------------------------------------------- |
| `routes.js`     | Public `GET /api/v1/homepage`.                                          |
| `controller.js` | Envelope only.                                                          |
| `service.js`    | Defaults, normalization, hero URL resolution, public/admin reads, save. |
| `model.js`      | Singleton `homepage_settings` read/upsert.                              |
| `validation.js` | Hero/section schema, link/image restrictions, unique section types.     |

Admin integration:

- `Backend/src/modules/admin/routes.js` exposes `GET/PATCH /api/v1/admin/homepage`;
- `Backend/src/modules/admin/catalog.service.js` delegates to the homepage service;
- `Backend/src/modules/admin/catalog.validation.js` reuses `homepageSchema`;
- `Backend/src/modules/admin/routes.js` exposes `POST /api/v1/admin/uploads` for category/homepage
  image presigning.

Migration: `Backend/migration/1796990000000_add-storefront-merchandising.cjs`.

### The data model

`homepage_settings` is a singleton table:

- `id boolean PRIMARY KEY CHECK (id = true)`;
- `config jsonb NOT NULL`, object check;
- `updated_at`.

The migration inserts the singleton row with `'{}'::jsonb`. `getSettings()` reads `WHERE id = true`;
`saveSettings()` upserts with `ON CONFLICT (id)`.

The stored config is not a snapshot of products or categories. It is copy, visibility flags,
ordering, limits, CTA links, tone, and an image key/URL. Products and categories are resolved live
from the catalog when the public homepage is read.

### Configuration shape

`defaultConfig()` defines:

- `hero`:
  - eyebrow, title, description;
  - primary/secondary labels and hrefs;
  - `imageKey` and `imageUrl`;
- `sections`, three types:
  - `categories`;
  - `featured` with a `limit`;
  - `promo` with `ctaLabel`, `ctaHref`, and `tone` (`forest`, `citrus`, `surface`).

`normalizeConfig()`:

- merges stored hero fields over defaults;
- filters stored sections to known types;
- merges each stored section over its default;
- appends any missing default section;
- returns a complete hero + sections object.

The Zod `homepageSchema` is stricter than “1 to 3 sections”:

- `sections.length` is 1–3;
- every section type must be unique;
- `seen.size` must be exactly 3, so **all three** section types are required.

In practice, hiding a section is done with `visible: false`, not by removing it. This is intentional
in the current UI but can surprise an API consumer.

### Admin save and image upload flow

```mermaid
sequenceDiagram
    participant AdminUI as Angular admin homepage
    participant AdminAPI as /api/v1/admin
    participant HomeSvc as homepage/service.js
    participant DB as homepage_settings
    participant Catalog as catalog/service.js
    participant Store as Storefront /home

    AdminUI->>AdminAPI: GET /admin/homepage
    AdminAPI->>HomeSvc: getAdminHomepage()
    HomeSvc->>DB: SELECT config
    HomeSvc-->>AdminUI: normalized config + resolved hero image URL
    AdminUI->>AdminAPI: PATCH /admin/homepage
    AdminAPI->>HomeSvc: updateHomepage(config)
    HomeSvc->>DB: UPSERT normalized config JSON
    Store->>HomeSvc: GET /homepage
    HomeSvc->>DB: SELECT config
    HomeSvc->>Catalog: listCategories / listProducts(featured)
    Catalog-->>HomeSvc: presented categories/products
    HomeSvc-->>Store: hero + visible resolved sections
```

Hero upload:

1. Admin UI asks `POST /api/v1/admin/uploads` with `usage: "homepage"`.
2. Validation accepts JPEG/PNG/WebP/AVIF, filename ≤160 chars, declared size ≤5 MB.
3. `admin/catalog.service.js` chooses `PREFIXES.HOMEPAGE`, builds an object key, and returns a
   presigned PUT plus public URL.
4. The browser PUTs the file directly to MinIO.
5. The UI puts the returned `key` into `hero.imageKey` and saves the homepage config.
6. `homepage/validation.js` requires `imageKey` to start with `homepage/`.
7. On read, `resolveHeroImage()` replaces the key with `getPublicUrl(imageKey)`.
8. Public response strips `imageKey`; admin response keeps both key and URL.

The `imageUrl` field also permits an external `http(s)` URL. If `imageKey` is set,
`updateHomepage()` stores `imageUrl: null`; the key wins. If no key is set, the external URL remains
a fallback.

### Public resolution

`getPublicHomepage()`:

1. Loads and normalizes config.
2. Maps each section through `presentSection()`.
3. Drops `visible: false` sections.
4. Resolves hero image and removes `imageKey`.
5. Returns `{ hero, sections }`.

`presentSection()` behavior:

- `categories`: calls `catalogService.listCategories()`, which returns active categories with
  product counts and image URLs;
- `featured`: calls `catalogService.listProducts({ sort: 'featured', featured: true, page: 1,
limit: section.limit })`;
- `promo`: returns copy/CTA/tone only.

This means the homepage reflects catalog changes immediately. Hide a category or archive a product,
and the next homepage read changes without editing the homepage config. That is the main design
decision: **configuration controls presentation, catalog controls inventory.**

### Homepage findings and design assessment

**What is good**

- The singleton table prevents multiple competing homepage configs.
- JSONB is appropriate for a small, non-relational presentation document.
- Validation prevents unsafe `javascript:` links and wrong image prefixes.
- Missing/unknown stored sections are repaired by `normalizeConfig()`, so a partial config does not
  crash the homepage.
- The public response does not expose storage keys.
- Image upload uses the same presigned-PUT pattern as seller/category images.

**Real weaknesses / things to know**

- There are really exactly three sections, always. The schema says 1–3 but requires all three
  types. “Remove section” is not supported by the API; only `visible: false` is. If the product
  intent is a variable number of sections, the validation and normalization need to change
  together.
- The homepage is read from PostgreSQL on every request. There is no cache/ETag/CDN layer. With SSR
  traffic, this is one of the first reads to cache.
- `getPublicHomepage()` calls catalog services live. That is correct for freshness but means a
  homepage read can perform multiple queries and aggregate subqueries over products.
- `getAdminHomepage()` and `updateHomepage()` use lazy `require()` inside functions for the model.
  This avoids some load-order coupling but makes the dependency graph less obvious. The current
  graph does not strictly require it.
- There is no revision history or audit trail for homepage edits; the singleton is overwritten.
- External `imageUrl` values are accepted. They are rendered by the browser, not fetched by the
  server, so this is not an SSRF vector here, but external images can disappear or change.
- Featured products are whatever the catalog currently marks `is_featured`; the homepage does not
  store a curated product ID list. That is simpler and automatically reflects admin merchandising,
  but it cannot support a hand-picked, ordered homepage collection beyond the catalog feature flag.

### Likely interview questions for homepage

- Why is the homepage configuration JSONB instead of columns?
- Why does the public homepage resolve products/categories live?
- How are hero images uploaded and displayed?
- Why can’t an admin remove a section entirely?
- What would you cache, and what invalidation strategy would you use?
- What happens if the stored config is missing a section?

---

## Q11. Orders, stock reservation, freezing, and status stages

### Where the code lives

The customer order path is split across four modules:

| File                                                                     | Responsibility                                                                |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `Backend/src/modules/orders/routes.js`                                   | Authenticated `/orders` endpoints and validation.                             |
| `Backend/src/modules/orders/controller.js`                               | Reads the guest cart cookie, calls the service, clears the cookie.            |
| `Backend/src/modules/orders/service.js`                                  | Checkout transaction, order-number generation, payment-session orchestration. |
| `Backend/src/modules/orders/model.js`                                    | Order/item/history SQL and state transitions.                                 |
| `Backend/src/modules/orders/presenter.js`                                | Stable order shapes and public image URLs.                                    |
| `Backend/src/modules/catalog/service.js`                                 | `reserveStock()` and `restoreStock()` wrappers.                               |
| `Backend/src/modules/catalog/model.js`                                   | Conditional stock decrement/increment SQL.                                    |
| `Backend/src/modules/cart/service.js`                                    | Checkout cart snapshot, cart clearing, cart restoration.                      |
| `Backend/src/modules/seller-orders/service.js`                           | Seller-side fulfilment transitions and pre-shipment refunds.                  |
| `Backend/migration/1796753947651_create-cart-orders-tables.cjs`          | Initial order schema and constraints.                                         |
| `Backend/migration/1796840347651_create-payments-and-refunds-tables.cjs` | `pending_payment`, cart link, payment hold.                                   |

### Checkout: one transaction, then the payment provider

`createOrder()` in `orders/service.js:19` is the orchestration point. Its important property is
that **stock, order rows, and cart clearing happen together**:

1. `authenticate` runs on the router. The user must already be signed in; checkout is not a guest
   operation.
2. `usersService.getAddress(user.id, addressId, client)` verifies that the address belongs to the
   user before anything is written.
3. `cartService.getCartForCheckout()` locks the cart, loads the selected lines, rechecks product
   status, stock, and quantity, and rejects bad lines. A partial checkout can pass `itemIds`.
4. The subtotal is calculated from the current cart product prices, then
   `calculateTotals()` adds shipping. The tax-inclusive/current-price rules are therefore applied
   again at checkout, not just in the cart presenter.
5. `paymentsService.assertPaymentAmountSupported()` rejects totals above the configured Razorpay
   limit before any order or stock write.
6. The order status is chosen before insertion:
   - Razorpay: `pending_payment`;
   - stub adapter: `placed`.
7. Stock is decremented for every cart line, sorted by `product_id` to make concurrent checkouts
   acquire product locks in a consistent order and reduce deadlock risk.
8. The order, item snapshots, and initial status-history row are inserted.
9. `clearCheckedOutCart()` removes only the ordered lines, so a normal cart checkout empties the
   cart while a buy-now/partial checkout leaves the other lines intact.
10. The transaction commits.
11. Only after commit does the service ask the payment adapter for a provider order. If that step
    fails, `cancelOrder()` is called to cancel the order, restore stock, and restore the cart
    before the error is returned.

The transaction boundary is deliberate. The database never commits an order that has decremented
stock without also committing the order rows that explain the decrement.

### What “stock reservation” actually means here

There is no separate reservation table and no `reserved_quantity` column. Reserving stock means
temporarily **decrementing `products.stock_quantity`**:

- `catalog/model.js:203` does an atomic conditional update:
  `stock_quantity = stock_quantity - $2 WHERE stock_quantity >= $2 AND status = 'active'`;
- if the row is not returned, the service throws a conflict and the whole checkout transaction
  rolls back;
- while a Razorpay order is `pending_payment`, that decremented stock remains held;
- cancellation, payment-start failure, or the payment-expiry reaper restores the quantity with
  `catalogService.restoreStock()`.

The 60-second reaper is created in `Backend/index.js:14`. It calls
`ordersService.expirePendingOrders()`, which calls `paymentsService.expirePendingOrders()`.
`findExpiredPendingOrders()` uses `FOR UPDATE SKIP LOCKED` and processes at most 20 orders per
sweep. A process-level `expireRunning` flag prevents overlapping sweeps in one Node process.

The resulting semantics are:

- the cart does not reserve stock;
- creating an order does reserve/hold stock;
- a failed or abandoned payment releases it after the hold;
- a successful payment leaves it consumed;
- cancellation restores it;
- a return refund restores it later.

The tradeoff is that a customer can lose the last unit during checkout while another customer
completes payment. That is acceptable for a marketplace because overselling is usually worse than
a temporary reservation. The cost is that inventory can appear lower for up to the payment-hold
window even when no money has been captured.

### What is frozen when an order is created

An order is partly a snapshot and partly a live view.

Frozen in `orders`:

- currency, subtotal, shipping, total, and item count as integer paise/numbers;
- a JSON snapshot of the selected shipping address;
- status, payment status, payment deadline, `placed_at`, and timestamps;
- the cart ID that produced the order (`ON DELETE SET NULL` if that cart is later removed).

Frozen in `order_items`:

- product ID, slug, title, brand, image key;
- unit price and quantity;
- line total.

Not frozen:

- the seller profile name/slug: `findOrderItems()` joins the current `products.seller_id` and
  `seller_profiles` rows, so a seller rename or product ownership change changes what the customer
  and seller UIs display for an old order;
- the current product status, stock, category, or other catalog attributes;
- the seller’s current return window or processing settings.

The database protects the line-item relationship with `product_id ... ON DELETE RESTRICT`, so an
ordered product cannot be hard-deleted while an order item references it. Archiving a seller
product is allowed and does not remove its order history. Deleting a seller/user is not a normal
operation in this app; the foreign keys are intentionally restrictive or cascade only where the
history can disappear cleanly.

The order-number generator is `SH-` plus the first 10 hex characters of the UUID. The column is
unique. A collision would be astronomically unlikely, but there is no retry loop around the insert;
the transaction would fail and the request would surface an error rather than silently overwrite.

### Status stages

There are two independent state dimensions:

- `orders.status`: `pending_payment`, `placed`, `confirmed`, `packed`, `shipped`, `delivered`,
  `cancelled`;
- `orders.payment_status`: `pending`, `paid`, `failed`, `refunded`.

The migration starts with the fulfilment statuses, then the payment migration adds
`pending_payment` and the payment-expiry columns. The important transitions are:

| Actor / mechanism          | Transition                                                      |
| -------------------------- | --------------------------------------------------------------- |
| Checkout, Razorpay         | (new) -> `pending_payment`, payment `pending`                   |
| Checkout, stub             | (new) -> `placed`, payment `pending`                            |
| Successful payment         | `pending_payment` -> `placed`, payment -> `paid`                |
| Seller fulfilment          | `placed` -> `confirmed` -> `packed` -> `shipped` -> `delivered` |
| Customer cancellation      | any non-shipped/non-delivered -> `cancelled`                    |
| Seller pre-shipment refund | `placed`, `confirmed`, or `packed` -> `cancelled` + refund      |
| Payment hold expiry        | `pending_payment` -> `cancelled`, payment `failed`              |
| Late capture after cancel  | payment is captured then refunded; order stays `cancelled`      |
| Return refund              | order stays `delivered`; only its payment status may change     |

`seller-orders/service.js:17` defines the only forward seller transition map. A seller must own
every line in the order; mixed-seller orders are visible but cannot be advanced or refunded by one
seller. The service requires `payment_status = 'paid'` and the exact next status, then writes an
`order_status_history` row.

Status history is append-only in normal operation. It records `from_status`, `to_status`, a note,
the actor when known, and a timestamp. `orders.status` is the current cached state; the history is
the audit trail.

### Findings and design assessment

**What is good**

- The stock decrement is conditional and inside the same transaction as the order rows.
- Sorting by product ID is a small but meaningful concurrency measure.
- Checkout revalidates the cart; the cart API is not trusted as a reservation.
- Payment start failure compensates by cancelling and restoring stock/cart.
- The reaper uses `SKIP LOCKED`, so multiple app instances can sweep without all taking the same
  rows.
- The order snapshot preserves the customer-facing price and address even if catalog data changes.

**Real weaknesses / things to know**

- There is no idempotency key on `POST /orders`. The cart lock and the `itemIds`/cart-clearing
  behaviour usually make a duplicate request fail, but a deliberate retry policy should have an
  application idempotency key rather than relying on cart state.
- One order has one global status, even when it contains multiple sellers. There is no per-seller
  fulfilment state or split shipment. A customer can have one order that cannot be advanced until
  support coordinates it.
- The seller is not snapshotted in `order_items`. The order UI resolves the seller live from the
  product. If ownership changes, historical attribution changes with it.
- The customer can cancel only the whole order. There is no item-level cancellation.
- A paid cancellation calls Razorpay and then updates the database in a separate transaction.
  If the database update fails after a successful provider refund, the platform has refunded money
  while its order/payment rows still say paid. Reconciliation is manual.
- The late-capture refund path catches and logs provider failures. A failed automatic refund can
  leave a captured payment attached to a cancelled order until an operator notices.
- `expireRunning` is process-local. It prevents overlapping work inside one process, but
  `SKIP LOCKED` is what protects correctness across multiple processes.
- The initial `placed_at` default exists even for `pending_payment` orders. The application resets
  it when payment succeeds, so consumers should use status plus `placed_at`, not assume a non-null
  timestamp means the order is paid.

### Likely interview questions for orders

- Why decrement stock at order creation instead of at payment capture?
- How does the system avoid overselling two checkouts for the last unit?
- What happens to stock when a Razorpay payment is abandoned?
- Which order data is a snapshot, and which is still a live join?
- Why is the seller not stored on the order item?
- How would you support per-seller fulfilment in a mixed-seller order?
- What would an idempotency key protect against?
- Why is status history separate from the current order row?

---

## Q12. Payments end to end: SQL, Razorpay, webhooks, and Angular

### Where the code lives

| File                                                          | Responsibility                                                             |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `Backend/src/infra/payments/index.js`                         | Selects `razorpay` or `stub`.                                              |
| `Backend/src/infra/payments/razorpay.js`                      | Provider order, signature checks, fetch, capture, refund.                  |
| `Backend/src/modules/payments/service.js`                     | Payment attempts, order updates, cancellation, expiry, webhook processing. |
| `Backend/src/modules/payments/model.js`                       | `payments`, `refunds`, and webhook-event SQL.                              |
| `Backend/src/modules/payments/routes.js`                      | `/payments/verify` and `/payments/webhook`.                                |
| `Backend/src/modules/payments/presenter.js`                   | Checkout-session payload for Angular.                                      |
| `Backend/src/modules/payments/notifications.js`               | Fire-and-forget payment emails.                                            |
| `Backend/app.js`                                              | Raw-body webhook route mounted before `express.json`.                      |
| `frontend/src/app/core/payments/razorpay-checkout.service.ts` | Lazy-loads Checkout.js and wraps modal outcomes.                           |
| `frontend/src/app/modules/cart/checkout/checkout.ts`          | Create order, open Checkout, verify payment.                               |
| `frontend/src/app/modules/orders/order-detail.ts`             | Retry-payment and cancel/refund paths.                                     |

### The database model

`payments` is an attempt ledger, not a single mutable field on the order:

- one order can have multiple attempts;
- each attempt has a provider order ID and, later, a provider payment ID;
- statuses are `created`, `authorized`, `captured`, `failed`, `expired`, `refunded`;
- `amount_paise`, `currency`, `method`, failure details, capture time, and expiry are stored;
- `provider_order_id` and `provider_payment_id` are unique.

`refunds` stores the provider refund ID, amount, status, reason, creator, and processed time.
`payment_webhook_events` stores the provider event ID, type, raw parsed payload, and processed time;
the unique event ID is the webhook deduplication key.

The order's `payment_status` is a summary. The attempt rows are the evidence.

### Creating a payment session

`createPaymentForOrder()` in `payments/service.js:157`:

1. Requires the Razorpay driver.
2. Rechecks the configured amount limit.
3. Rejects orders that are no longer `pending_payment`, already paid, or past their hold.
4. Builds the customer prefill from the order/user.
5. Calls Razorpay `orders.create` with the order total, currency, receipt, and order metadata.
6. Opens a database transaction, locks the order `FOR UPDATE`, and repeats the status/expiry
   checks to close the race between the first check and the provider call.
7. Marks old `created`/`authorized` attempts for the order `expired`.
8. Resets the order payment deadline and inserts a new `payments` row with status `created`.
9. Returns the attempt plus the public key ID and customer prefill.

The frontend receives only what Checkout.js needs. The secret stays on the server.

`POST /orders/:id/payments` is the retry path for an existing `pending_payment` order. It calls the
same function and returns the refreshed order plus a new payment session.

### Browser flow

`checkout.ts` is intentionally thin around provider state:

1. `OrdersService.createOrder()` posts `{ addressId, itemIds? }` with credentials so the guest cart
   cookie can be merged if necessary.
2. The response may contain an order without payment (stub) or an order plus `payment` session.
3. If there is a session, `RazorpayCheckoutService.open()` lazy-loads
   `https://checkout.razorpay.com/v1/checkout.js`.
4. It constructs Checkout with the returned key, amount in paise, currency, provider order ID,
   prefill, notes, and theme.
5. The service resolves exactly once, guarding against overlapping `handler`, `payment.failed`, and
   `ondismiss` callbacks.
6. On success, the browser posts the three Razorpay values to `POST /payments/verify` with
   credentials.
7. On dismissal, the order is left pending and the user is sent to the order page with
   `?payment=pending`.
8. On failure, the user is sent to the order page with `?payment=failed`.
9. `order-detail.ts:190` can create a fresh payment session and repeat Checkout for a retry.

The frontend never marks an order paid. It only forwards provider evidence; the server verifies it.

### Server verification

`POST /payments/verify` is authenticated. `verifyPayment()` in `payments/service.js:246`:

1. Finds the attempt by provider order ID and the authenticated user; another user cannot verify
   someone else's attempt.
2. Returns early if the attempt/order is already captured/paid.
3. Rejects failed, expired, or refunded attempts.
4. Verifies the Razorpay signature using the provider order ID, payment ID, and key secret.
5. Fetches the payment from Razorpay rather than trusting the client's amount.
6. Rejects a provider order/amount/currency mismatch.
7. If the payment is authorized but not captured, captures it server-side.
8. Locks the payment attempt row and applies the capture in a transaction.
9. If the order was already cancelled, records the late capture and refunds it.
10. Sends the paid notification only if the state actually changed.

This is the critical security boundary: a browser can claim any amount, but the server compares the
fetched provider record against its own attempt.

### Webhooks

The webhook is deliberately mounted before the JSON parser in `Backend/app.js:48`. Razorpay signs
the raw bytes; parsing and re-serializing JSON would invalidate the HMAC. The route stores the raw
body on `req.rawBody`, then the normal JSON middleware runs for every other route.

`handleWebhook()` in `payments/service.js:580`:

1. Verifies `x-razorpay-signature` over the raw body.
2. Parses the body.
3. Uses `x-razorpay-event-id`, or a SHA-256 hash of the body when the header is absent, as the
   deduplication key.
4. Inserts the event into `payment_webhook_events` with `ON CONFLICT DO NOTHING` inside a
   transaction.
5. If the event is new, finds the payment attempt and applies the event:
   - capture events (`payment.captured`, `order.paid`);
   - `payment.failed`;
   - `payment.authorized`.
6. Marks the event processed and returns a success envelope.
7. After commit, sends notifications or processes a late-capture refund.

Because the event insert and the payment/order updates are in one transaction, a processing failure
rolls back the event row and allows the provider to retry. The duplicate check is therefore
transactional, not just an in-memory guard.

### Amount limit and cart restoration

The Razorpay per-order limit is checked in two places:

- before order creation, via `assertPaymentAmountSupported()`;
- when a provider order is created, via the same check and by mapping Razorpay's max-amount error
  to a clear 400 response.

The frontend also refreshes the cart after a failed order/payment start. When `createOrder` fails
before returning an order ID, the backend has already cancelled the order and restored the cart;
the refresh gives the UI the restored line IDs rather than leaving stale IDs in memory.

### Findings and design assessment

**What is good**

- The secret never reaches the browser.
- Signature verification and a server-side fetch make amount tampering ineffective.
- Webhook deduplication is persisted and transactional.
- Late captures after cancellation are detected and refunded.
- Payment attempts are retained instead of overwriting a single order field.
- The browser's dismiss/failure paths leave a retryable pending order instead of pretending the
  payment failed permanently.
- The amount guard fails before mutating stock.

**Real weaknesses / things to know**

- In `createPaymentForOrder()`, the provider order is created before the database attempt is
  persisted. If the database transaction fails, the provider order can exist without a local row.
  The code logs the failure but does not cancel the provider order or reconcile it.
- Verification can capture an authorized payment, then fail while updating the database. The
  provider has the money, but the local order may remain pending. A webhook can later reconcile it;
  an operator should still have a reconciliation query for this case.
- A webhook with an amount/currency mismatch is logged but the event is still marked processed.
  That avoids retry loops, but it also means a mismatched event is not retried automatically.
- Refunds use the provider call plus local rows, but there is no refund webhook handler or
  reconciliation worker. A provider-refund status of `pending` is stored, while the order may
  already be marked refunded when the cumulative amount reaches the captured amount.
- Payment notifications call the mailer directly and are fire-and-forget, unlike auth email, which
  uses the queue. A mail outage does not fail the payment, but it also does not retry the message.
- There is no server-side deadline cancellation of the Checkout modal itself. Dismissing it simply
  leaves the order pending until the reaper runs.
- The reaper only exists when the Razorpay driver is active. Stub orders are placed immediately, so
  that is intentional, but it means local stub mode does not exercise the expiry path.
- `payment_expires_at` is reset when a retry session is created. A customer can keep extending the
  hold by opening new sessions; that is a product decision, not an accidental bypass.
- Checkout.js is loaded from a third-party origin at runtime. CSP and script-integrity policy should
  account for that in production.

### Likely interview questions for payments

- Why verify the signature and then fetch the payment from Razorpay?
- Why mount the webhook before `express.json`?
- How is a webhook made idempotent?
- What happens if a payment is captured after the order expired?
- Why store payment attempts instead of one payment row per order?
- How would you reconcile a provider payment that has no local attempt?
- Why is the order status not enough to represent payment state?

---

## Q13. Product reports and their movement through the system

### Where the code lives

`Backend/src/modules/product-reports/`:

| File            | Responsibility                                                          |
| --------------- | ----------------------------------------------------------------------- |
| `routes.js`     | Customer create, seller list, admin list/update.                        |
| `controller.js` | HTTP envelope only.                                                     |
| `service.js`    | Product lookup, self-report guard, seller/admin scoping, status update. |
| `model.js`      | Report joins, filters, status/note update.                              |
| `presenter.js`  | Product/seller/reporter shapes and image URL.                           |
| `validation.js` | Reason enum, details length, status enum, page/limit.                   |

Migration: `Backend/migration/1797030000000_create-product-reports.cjs`.

### Creation flow

`POST /products/:slug/reports` is authenticated. `createReport()` in
`product-reports/service.js:10`:

1. Looks up the product by slug.
2. If the product has a seller and the reporter is an approved seller who owns that product, rejects
   self-reporting.
3. Inserts a row with the product, reporter, current product seller, reason, and details.
4. Returns the presented report.

The report does not require a purchase, an order, or evidence. It is a trust-and-safety signal, not
a verified review. Duplicate reports by the same user are allowed; the schema has no uniqueness
constraint. Creation uses `findProductBySlug`, which requires an active product in an active
category. Once a report exists, it survives the product being archived; the seller/admin lists join
the current product row and expose its current status.

The UI on the product detail page requires sign-in and uses the global reason dialog. It sends the
free-form text as `reason: 'other'`; the quick options in the dialog are only UI hints. The API's
reason enum exists, but this particular frontend path does not map the selected option to a
specific enum value.

### Reading and moderation

- Sellers use `GET /seller/reports`, scoped by `pr.seller_id`.
- Admins use `GET /admin/reports`, with optional status filter.
- Both lists join the current product, current seller profile, and reporter user.
- Admins update status/note with `PATCH /admin/reports/:id`.
- Statuses are `open`, `reviewing`, `resolved`, `dismissed`.
- Moving to `resolved` or `dismissed` sets `resolved_at`; moving back to `open` or `reviewing`
  clears it.
- Sellers are read-only in this module. They can see the admin note but cannot change status or
  reply.

The presenter exposes the reporter's name and email to both seller and admin views. That is useful
for follow-up but is a privacy decision worth knowing.

### Findings and design assessment

**What is good**

- Seller and admin scopes are enforced in SQL, not only in the UI.
- The product image is resolved from a storage key; the API does not leak the key.
- The status enum has a database check constraint.
- The admin update can change status, note, or both, with validation requiring at least one field.

**Real weaknesses / things to know**

- There is no purchase requirement and no deduplication. A single user can submit many reports for
  the same product.
- The product-detail frontend collapses every report reason to `other`; the enumerated taxonomy is
  not actually populated by that path.
- Sellers see reports but cannot mark them acknowledged or resolved. Admin remains the only actor.
- There is no notification to the seller when a report arrives, and no notification to the reporter
  when it is resolved.
- There is no audit history for report status changes. The current row is overwritten.
- The report captures `seller_id` at creation. If the product later moves to another seller, the
  old report stays with the original seller, while the product join shows current data.
- Platform-owned products have `seller_id = NULL`, so their reports appear only in the admin queue.
- There is no automatic product action (archive/hide) tied to a report. Resolution is informational.
- The join to `users` is an inner join, so a report cannot be listed if its reporter user row is
  removed. The foreign key is `ON DELETE CASCADE`; deleting the user deletes the report.
- The list count query does not join products, but the filter only uses report columns, so that is
  consistent.

### Likely interview questions for product reports

- Why is a report not the same as a review?
- How is seller access scoped?
- What happens to a report if the product is archived or transferred?
- Why is there no unique constraint on reports?
- How would you add notifications and an audit trail?
- Should a report require a purchase?

---

## Q14. Returns, refunds, and how money actually moves

### Where the code lives

| File                                                         | Responsibility                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| `Backend/src/modules/returns/routes.js`                      | Customer list/create under `/orders/:id/returns`.            |
| `Backend/src/modules/returns/seller-routes.js`               | Seller list/approve/reject/refund under `/seller/returns`.   |
| `Backend/src/modules/returns/service.js`                     | Eligibility, window, status transitions, provider refund.    |
| `Backend/src/modules/returns/model.js`                       | Return queries, locks, refund sum, status/refund attachment. |
| `Backend/src/modules/returns/presenter.js`                   | Customer/seller return shape.                                |
| `Backend/src/modules/payments/model.js`                      | Captured payment lookup, refund creation, payment status.    |
| `Backend/src/modules/catalog/service.js`                     | Stock restoration after a refund.                            |
| `Backend/migration/1796960000000_create-return-requests.cjs` | Return schema and unique order-item constraint.              |

### Customer request flow

`POST /orders/:id/returns` is authenticated. `createReturn()` in `returns/service.js:26` runs in a
transaction and:

1. Finds the order item by order ID, item ID, and the authenticated user. The order row is locked
   with `FOR UPDATE OF o`.
2. Requires the order status to be `delivered`.
3. Finds the latest `delivered` entry in `order_status_history`. If there is no delivery timestamp,
   the request is rejected.
4. Computes the deadline as delivery time plus the seller’s current `return_window_days` (default
   7). This is a live seller setting, not a value snapshotted on the order.
5. Rejects an existing return for the same order item. The database also has a unique constraint on
   `order_item_id`.
6. Sets the return quantity to the **entire ordered quantity**. There is no partial-line return.
7. Computes the refund as `unit_price_paise * quantity` and rejects amounts below ₹1 because the
   payment provider/refund table require at least 100 paise.
8. Inserts the return with a snapshot of the seller, product, quantity, reason, comment, and refund
   amount.

The return number is `RT-` plus 10 UUID hex characters, unique.

### Seller decision flow

`PATCH /seller/returns/:id/status` accepts only `approved` or `rejected`:

- the seller must be approved;
- the return is loaded `FOR UPDATE` and scoped to that seller;
- only a `requested` return can be reviewed; `refunded` and already-reviewed rows are rejected;
- `rejected` requires a note of at least five characters;
- approval may include a note but does not require one;
- the status update sets `reviewed_at`.

The seller sees its own queue at `/seller/returns`. The customer sees return state on the order
detail page and can request a return only for delivered lines that do not already have one.

### Refund flow

`POST /seller/returns/:id/refund` calls `refundReturn()` in `returns/service.js:122`:

1. Locks the return and scopes it to the seller.
2. If it is already `refunded`, returns the existing row idempotently.
3. Requires `approved`.
4. Requires the order `payment_status = 'paid'`.
5. Finds the captured/refunded payment for the order and locks it.
6. Sums existing refunds for that payment and rejects a refund that would exceed the captured
   amount.
7. Calls Razorpay's refund API for the exact line amount.
8. Creates a `refunds` row with the provider refund ID and `processed`/`pending` status.
9. Attaches the refund to the return, sets the return status to `refunded`, and restores stock.
10. If the cumulative refunded amount reaches the captured amount, marks the payment and order
    payment status `refunded`. A partial refund leaves the order payment status `paid`.
11. The order status remains `delivered`; a return is not an order cancellation.

The presenter returns order/return numbers, product image URL, line and refund amounts, customer
information, seller store name, reason, comment, resolution note, and timestamps.

### The seller relationship

The return row stores `seller_id` at request time, derived from the product’s seller. After that,
seller scoping uses the stored `return_requests.seller_id`, not a live join. That is a useful
stability property.

However, the seller relationship is not snapshotted on `order_items`. If a product changes seller
between order and return request, the request goes to the current seller. Platform-owned products
(`seller_id = NULL`) create returns with no seller, and because admin return oversight was retired,
those returns have no seller queue. That is a real operational gap for platform-owned catalog items.

### Findings and design assessment

**What is good**

- Eligibility uses the order owner, delivered status, delivery timestamp, and seller return window.
- The unique `order_item_id` prevents duplicate return rows even under concurrent requests.
- Seller decisions lock the row and enforce a strict status machine.
- Refund totals are checked against the captured payment, so multiple line refunds cannot exceed the
  payment.
- Stock is restored only when the refund is issued, not merely when the return is requested.
- A partial refund can coexist with a delivered order; the order is not falsely marked cancelled.

**Real weaknesses / things to know**

- The Razorpay refund call happens **inside** the database transaction in `refundReturn()`. If the
  provider succeeds and the database commit fails, money has moved but the return still looks
  approved. Retrying can attempt a second refund because there is no provider idempotency key or
  durable “refund in progress” row before the call.
- There is no refund webhook or reconciliation loop. The local refund status is set from the
  immediate response; a `pending` provider refund is never later updated by this module.
- A return is all-or-nothing per order line. The service always uses the entire ordered quantity;
  there is no partial quantity, exchange, or replacement flow.
- The return window is read from the seller’s **current** settings. Changing the setting changes the
  eligibility of already-delivered orders.
- The return reason is a free-form string with a length limit, not a validated taxonomy. Resolution
  notes are also free-form.
- There are no return/refund notifications to the customer or seller from this module.
- A hard product delete is blocked while an order item or return references it because
  `product_id` uses `ON DELETE RESTRICT`; archiving is allowed and does not remove the return.
- Refund amounts below 100 paise are rejected at request time, which is consistent with the payment
  minimum but means very cheap single-unit returns cannot use this flow.
- The customer can request a return for a delivered line even if they already reviewed it; returns
  do not remove or invalidate the review.
- Admin has no return oversight route any more. Support has to act through the seller account or
  direct database/provider operations.

### Likely interview questions for returns

- Why is the return unique per order item?
- Why does the return window come from the seller profile rather than the order?
- Why is stock restored only at refund time?
- How does a partial refund differ from an order cancellation?
- What happens if Razorpay refunds the money but the database transaction rolls back?
- How would you support partial-quantity returns or exchanges?
- What should happen to returns for platform-owned products?

---

## Q15. Reviews, visibility, purchase gating, and voting

### Where the code lives

| File                                                         | Responsibility                                        |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| `Backend/src/modules/reviews/routes.js`                      | Public list, customer create, vote.                   |
| `Backend/src/modules/reviews/seller-routes.js`               | Seller list, stats, product filters, reply.           |
| `Backend/src/modules/reviews/service.js`                     | Purchase gate, one-review rule, voting, seller reply. |
| `Backend/src/modules/reviews/model.js`                       | Summary, paginated list, votes, seller queries.       |
| `Backend/src/modules/reviews/presenter.js`                   | Public/seller/stat shapes and image URL.              |
| `Backend/src/modules/reviews/validation.js`                  | Rating, body, sort, vote, reply constraints.          |
| `Backend/migration/1796950000000_create-product-reviews.cjs` | Review/vote schema and uniqueness.                    |
| `frontend/src/app/modules/reviews/`                          | Shared review list/form/vote UI and API client.       |

### Public read flow

`GET /products/:slug/reviews` uses `optionalAuth`, so guests can read reviews and signed-in users
get viewer-specific fields.

`listProductReviews()` in `reviews/service.js:24` runs four queries in parallel:

- review summary (`count`, average, 1–5 star counts);
- paginated published reviews with author, seller reply, helpful/unhelpful totals, and the viewer’s
  vote;
- whether the viewer has a delivered purchase for the product;
- whether the viewer already reviewed it.

It returns:

- `summary` for the rating histogram/average;
- `items` with public author name, body, seller reply, vote counts, and `verifiedPurchase`;
- pagination metadata;
- `viewer: { canReview, hasPurchased, hasReviewed, reviewId }`.

Only `status = 'published'` reviews are exposed. The catalog product summary also computes
`ratingAverage` and `reviewCount` from published reviews, so the list/detail cards and the review
section use the same source of truth.

### Purchase gating and creation

`POST /products/:slug/reviews` is authenticated. `createProductReview()` in
`reviews/service.js:57`:

1. Finds the product.
2. Opens a transaction.
3. Rejects an existing review by the same user for that product.
4. Finds a delivered order item for that user/product. This is the purchase gate.
5. Inserts a review with the order item ID, rating, optional title, and body.
6. Reloads the public review row and summary and returns them.

The database adds a unique `(product_id, user_id)` constraint. The service catches PostgreSQL
`23505` and converts a concurrent duplicate into a 409. A review is published immediately; there is
no pending state in the normal create path.

The frontend shows the form only when `viewer.canReview` is true, but the backend is the authority.
It loads reviews three at a time, supports “Show more”, and reloads when the sort changes.

### Voting

`PATCH /reviews/:id/vote` requires authentication and accepts `-1`, `0`, or `1`.

- `0` removes the viewer’s vote;
- `-1`/`1` upserts a vote;
- a review must be published;
- a user cannot vote on their own review;
- the unique `(review_id, user_id)` constraint allows a user to change their vote;
- the response returns fresh helpful/unhelpful totals and the viewer’s vote.

The public list computes vote totals in a grouped subquery and joins the viewer’s vote separately.
That avoids N+1 vote queries per review.

### Seller view and reply

Seller routes require an approved seller:

- `GET /seller/reviews` supports status, product ID, text search, pagination;
- `GET /seller/reviews/stats` returns total/published/unanswered counts and average rating;
- `GET /seller/reviews/products` returns products with review/unanswered counts and average rating;
- `POST /seller/reviews/:id/reply` writes or overwrites the single `seller_reply`.

Seller ownership is determined by the **current** product seller. A review follows the product if
ownership changes. The reply stores the seller user ID in `seller_replied_by`, but there is no
thread or edit history; a new reply overwrites the old one.

### Findings and design assessment

**What is good**

- Purchase gating is enforced in the service, not just by hiding the form.
- The unique database constraint makes the one-review rule durable under concurrency.
- Review creation and summary refresh happen in one transaction.
- Votes are unique per user/review and self-voting is rejected.
- The public API omits the reviewer’s email; seller views include it for support.
- Seller replies are public and scoped by product ownership.
- Stats and product filters make the seller queue usable without loading the entire catalog.

**Real weaknesses / things to know**

- `hidden` is a valid database status, but there is no admin moderation route to set it. Admin
  review oversight was retired, so published reviews are effectively unmoderated through the API.
- Reviews cannot be edited, deleted, or reported by customers. There is no review-report table.
- A return/refund does not invalidate a review. The purchase gate checks the order’s current
  `delivered` status, and returns leave the order delivered.
- The “verified purchase” flag is simply the presence of `order_item_id`. If that order item is ever
  removed, the flag becomes false even though the review was legitimately gated at creation.
- The review gate uses order status/lineage, not a delivery timestamp, so it does not enforce a
  separate “review within N days” window.
- Seller replies overwrite rather than append. There is no conversation history or notification to
  the customer.
- Rating summaries are computed on read. Product lists that show ratings may run aggregate
  subqueries per row; at scale this wants a materialized/cached aggregate.
- Voting requires sign-in but not a purchase. That is normal for “helpful” votes, but it is still
  an abuse surface; only the global API rate limiter protects it.
- The public author display uses the user’s full name. There is no display-name/privacy choice.
- The seller product filter endpoint groups all of a seller’s products and `HAVING count(r.id) > 0`,
  so products with zero reviews are intentionally omitted.

### Likely interview questions for reviews

- How is a review verified without trusting the client?
- Why is the unique key `(product_id, user_id)` rather than per order item?
- How do votes remain one-per-user while allowing a user to change their mind?
- Why is there a `hidden` status with no admin route?
- What happens to a review after the order is returned?
- How would you add review moderation or reporting?
- What would you cache to make product-list ratings scale?

---

## Cross-cutting assessment for Q7-Q15

The modules share a consistent backend style, but they expose different kinds of coupling:

- Cart is the most stateful and transaction-heavy; its main risks are abandoned guest data and
  stale cart timestamps.
- Catalog is the main read path; its main scaling risk is unindexed search and per-row review
  aggregates.
- Email is asynchronous by design; its main reliability risks are queue loss/duplication and the
  missing preheader variable.
- Homepage is deliberately configuration-plus-live-catalog; its main risks are no caching and a
  validation model that requires all three sections.
- Orders are the transaction core; the main risks are mixed-seller fulfilment, missing idempotency,
  and manual reconciliation around provider calls.
- Payments are the money boundary; the main risks are provider/database split-brain states and
  refund reconciliation, not signature verification.
- Product reports are a trust-and-safety intake; they are intentionally lightweight, with no
  purchase gate, deduplication, notification, or automatic listing action.
- Returns are seller-owned after-sales work; the main risks are external refund calls inside a DB
  transaction and the lack of a platform-owned return queue.
- Reviews are purchase-gated and immediate; the main risks are the unused `hidden` status, no
  edit/delete/report flow, overwrite-only seller replies, and read-time rating aggregation.

None of these are “wrong” for the current marketplace phase. They are the places to revisit first
when traffic, catalog size, or operational maturity increases.
