# End-to-end flows

> Cross-cutting traces that tie the individual modules together: how an order becomes money, how money
> moves, how a session is established, and how email/queue delivery works. File references are the
> entry points; the numbered question files explain the internals.

## 1. Customer order and stock lifecycle

### Guest cart to checkout

1. The browser calls `POST /api/v1/cart/items` through `CartService`. With no authenticated user, the
   backend creates a guest cart and sets the httpOnly `shophub_cart` cookie. The database stores only a
   hash of the cookie token in `carts.guest_token_hash`.
2. Cart reads/mutations use the cookie and `withCredentials`. A guest can add, change, and remove
   lines, but checkout requires an account.
3. The customer signs in. The next authenticated cart read merges the guest cart into the user cart and
   clears the guest cart. Checkout also re-merges inside its transaction, so it does not rely on a
   prior header refresh.
4. `?buy=<productId>` is used for Buy now. The selected guest line survives sign-in/cart merge because
   the product id, not a transient cart-line id, identifies it. Checkout sends `itemIds` only for that
   partial checkout.

### Checkout transaction

`POST /api/v1/orders` (`Backend/src/modules/orders/`) runs one database transaction:

- lock/verify the selected cart lines;
- verify product status and stock;
- decrement stock;
- snapshot item title, price, image, slug, quantity, and line total;
- snapshot the shipping address;
- compute subtotal/shipping/total in paise;
- create the order and status history;
- clear only the ordered cart lines.

The order starts as `pending_payment` for Razorpay or `placed` for the stub driver. `order_items`
deliberately freeze commercial data; seller ownership is resolved live through
`products.seller_id`. There is no order idempotency key, so a duplicated POST can create a second order
if the client retries blindly.

### Payment hold and reaper

A Razorpay order gets `payment_expires_at` (15 minutes by default). A 60-second reaper cancels expired
unpaid orders, restores stock, and restores the cart. A late capture on a cancelled order is
auto-refunded. Paid orders move through seller fulfilment:

```text
placed -> confirmed -> packed -> shipped -> delivered
```

`pending_payment` and `cancelled` are separate branches. Mixed-seller orders are visible to each seller
but only a fully owning seller can change status or refund. Pre-shipment cancellation/refund uses the
Razorpay cancellation path; shipped/delivered lines use returns instead.

```mermaid
sequenceDiagram
  participant B as Browser
  participant O as Orders API
  participant DB as PostgreSQL
  participant P as Payments
  B->>O: POST /orders {addressId,itemIds?}
  O->>DB: BEGIN, lock cart, verify stock
  O->>DB: decrement stock, snapshot items/address
  O->>DB: insert order + status history, clear lines
  alt Razorpay
    O->>DB: status=pending_payment, expires_at=+15m
    O->>P: create provider order
    P-->>B: payment session
    B->>P: Checkout.js
    B->>O: POST /payments/verify
  else Stub
    O->>DB: status=placed
  end
  O-->>B: order
```

### Failure behavior

- A failed payment leaves the order `pending_payment`; retry creates a fresh payment attempt.
- The reaper is the safety net, not an immediate timeout.
- Stock is decremented at checkout, not reserved before it; two carts can race and the loser gets a
  stock error inside the transaction.
- Cart line ids can change after a failed payment start, so checkout refreshes the bag before retrying.
- Order status is global, not per seller line.

## 2. Money: authorization, capture, refunds

### Payment attempts

`payments` is an attempt ledger (`created`, `authorized`, `captured`, `failed`, `expired`, `refunded`).
The provider order id is stored so signature verification can bind the callback to the right attempt.
Verification checks the signature, amount, and currency, then captures if needed. The browser success
callback alone is never proof of payment.

`POST /payments/webhook` is mounted before `express.json` so HMAC verification sees the raw body.
Deliveries are deduplicated in `payment_webhook_events` transactionally. A verified webhook can move an
attempt to captured or trigger a late-capture refund.

### Refund paths

```text
pre-shipment cancellation (paid) -> full Razorpay refund, stock restored, order cancelled
return refund (approved)         -> line amount refund, stock restored, payment refunded only if fully refunded
late capture on cancelled order  -> automatic refund
```

Returns are one per order item, full-line quantity, after delivery within the seller's return window.
The refund requires seller approval and a paid payment. `payments.refundPayment` is called for the line
amount inside the transaction; a `refunds` row is written; stock is restored. A partial refund leaves
the payment `paid`; only a fully refunded capture becomes `refunded`.

```mermaid
sequenceDiagram
  participant C as Customer
  participant S as Seller
  participant O as Orders/Returns
  participant P as Payment adapter
  participant DB as PostgreSQL
  C->>O: POST /orders/:id/returns
  O->>DB: return requested (full line)
  S->>O: approve return
  S->>O: refund return
  O->>DB: BEGIN, verify approved + paid
  O->>P: refundPayment(line amount)
  P-->>O: provider refund id
  O->>DB: refunds row, restore stock
  O->>DB: payment refunded only if fully refunded
  O->>DB: COMMIT
```

### Important limits

- Settlement is platform-only; there is no seller payout ledger or Razorpay Route split.
- A provider refund call inside a DB transaction can leave a provider-side refund with a rolled-back
  local row if the commit fails; reconciliation is not implemented.
- Refund webhooks are not processed; the local refund row is the source of truth.
- Money is integer paise everywhere; display formatting is separate.
- There is no payout/settlement reporting, only payment/refund visibility.

## 3. Authentication and session lifecycle

### Register and verify

1. `POST /auth/register` creates the user with a bcrypt password hash and returns a session (user +
   access token) while setting the refresh cookie. If email verification is required, login is still
   blocked until verification; registration itself is not.
2. A one-time token is generated, only its SHA-256 hash is stored in `auth_action_tokens`, and an
   `email.send` job is published with the raw token in the link. TTL defaults to 24 hours.
3. Opening `GET /verify-email?token=...` posts the token to the API. The backend marks the account
   verified and consumes the token. It does not create a session. The UI offers sign-in or
   switch-account.
4. Seed users are pre-verified. `npm run seed:mailbox` creates Yopmail demo profiles and queues
   verification for unverified ones.

### Login, access token, refresh

1. `POST /auth/login` checks the bcrypt hash, rejects unverified/suspended users, records
   `last_login_at`, and returns `{ user, accessToken }` plus an httpOnly refresh cookie scoped to
   `/api/v1/auth`.
2. The browser stores the access token only in memory (`AuthService.tokenState`) and sets the
   `shophub_has_session` hint.
3. API calls get `Authorization: Bearer ...` only for `environment.apiUrl`; presigned MinIO PUTs stay
   unsigned.
4. A 401 triggers a single-flight `POST /auth/refresh`. The backend rotates refresh tokens atomically:
   the old hash is consumed and a new one is issued. Replaying an old refresh token fails.
5. On app startup, the hint decides whether to call refresh. No hint means no request, so guests do not
   pay a failed-refresh round trip.
6. Logout clears the cookie server-side and the local state in `finalize`, even if the network call
   fails.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Auth API
  participant DB as PostgreSQL
  B->>A: POST /auth/login
  A->>DB: verify bcrypt, status, email_verified_at
  A->>DB: insert refresh token hash
  A-->>B: user + access token + httpOnly refresh cookie
  B->>A: API request with bearer
  A-->>B: 401 (expired access)
  B->>A: POST /auth/refresh (cookie)
  A->>DB: consume old hash, insert new hash
  A-->>B: new access token + rotated cookie
  B->>A: retry original request
```

### Password reset

`POST /auth/forgot-password` always responds as if sent, to avoid account enumeration. It creates a
reset token (TTL default 60 minutes) and queues email. `POST /auth/reset-password` validates the token,
hashes the new password, consumes the token, and revokes all refresh tokens. Existing access tokens
remain valid until their short expiry. The frontend does not force a local logout after reset.

### Security-relevant details and gaps

- Refresh cookies are `SameSite=Lax`, secure in production, path-scoped to `/api/v1/auth`.
- Access/refresh JWTs carry explicit `type` claims; a refresh token cannot be used as an access token.
- Login skips bcrypt when the user does not exist, so timing can reveal account existence.
- Email edits do not re-verify the address.
- There is no password-change/account-deletion endpoint.
- Expired one-time tokens have a cleanup method but no scheduled job calling it.
- Frontend and backend do not coordinate refresh across tabs; rotation can log out a competing tab.
- The frontend error interceptor clears the session before the auth interceptor refreshes, causing a
  brief signed-out state.

## 4. Email and queue delivery

### Publish path

Callers do not talk to SMTP directly. They call the email service, which:

1. renders a Handlebars template with a subject and template data;
2. publishes an `email.send` job through `src/infra/queue`;
3. returns/rejects based on the queue adapter.

The queue adapter is selected by `QUEUE_DRIVER`:

- `memory` for local/backend default (in-process, not durable);
- `rabbitmq` for Compose, using `RABBITMQ_URL` and `RABBITMQ_EMAIL_QUEUE`.

The RabbitMQ adapter retries the broker every 5 seconds and re-binds the consumer after a restart.
`Backend/index.js` starts the worker; normal shutdown is quiet.

### Consume path

```text
email.send job
  -> email worker
  -> transport (console or SMTP)
  -> sendMail({ to, subject, html, text? })
```

- `MAIL_DRIVER=console` logs the message locally; it is the safe fallback.
- `smtp` requires `SMTP_HOST` plus credentials. Gmail SMTP is verified.
- Canonical config is `MAIL_DRIVER/MAIL_FROM/SMTP_*`; legacy `EMAIL_TRANSPORT/EMAIL_HOST/...` aliases
  are accepted.
- Yopmail can receive but cannot send.
- Payment notices use the mailer directly and are fire-and-forget; auth emails use the queue.

### What is queued

- Email verification links;
- password reset links;
- welcome email after registration;
- password-changed notice;
- payment/refund notices (direct mailer, not the auth queue).

The template layout expects a `preheader`, but `renderEmail()` does not currently supply one. That is
a harmless template gap, not a delivery failure.

### Failure semantics

- With `memory`, a process restart loses queued mail. The auth request may still have succeeded, so the
  user can use "resend verification" or "forgot password".
- RabbitMQ is durable, but this project does not implement a dead-letter queue or retry budget beyond
  the adapter reconnect logic.
- Verification/reset tokens are stored hashed; a lost email cannot be recovered, only reissued.
- TTLs are environment-controlled: `EMAIL_VERIFICATION_TTL_MINUTES` (default 1440) and
  `PASSWORD_RESET_TTL_MINUTES` (default 60).

```mermaid
flowchart LR
  A[auth service] --> E[email service]
  E --> T[render HBS]
  E --> Q{queue driver}
  Q -->|memory| M[in-process queue]
  Q -->|rabbitmq| R[RabbitMQ email.send]
  M --> W[worker]
  R --> W
  W --> D{mail driver}
  D -->|console| L[log]
  D -->|smtp| S[SMTP provider]
  S --> U[user inbox]
```

### Configuration precedence and Docker

Compose injects `MAIL_*`, `SMTP_*`, `QUEUE_*`, and `RABBITMQ_*` into the backend container. Empty
`${VAR:-}` values in Compose also override `Backend/.env`, so local-only values do not reach the
container. After changing queue or mail env, recreate/restart the backend so the worker reconnects.
`Backend/.env` is gitignored; `.env.example` is the committed template. Secrets belong only in the
gitignored env files.
