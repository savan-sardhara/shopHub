# Frontend features: Q30-Q46

> **Status:** answers for Q30-Q46. Q30-Q46 are complete.
>
> **Scope:** the customer commerce screens (cart, checkout, catalog, home, orders), the shared
> reports/returns/reviews/search services, the seller console, shared UI, pipes, configuration files,
> routing, environments, entry points, and the detailed authentication mechanics.

## Q30. How does the frontend cart flow work, and how does Razorpay/checkout come into play?

Short answer: `CartService` owns the live cart signal and talks to `/cart`; the cart page edits server
state; checkout turns the selected cart lines into an order first, then opens Razorpay with the
payment session returned by the backend. The browser never treats the Razorpay success callback as
proof of payment. It sends the three Razorpay values to `/payments/verify`, and the backend's HMAC
check is the source of truth.

### The moving parts

| Layer             | File                                                | Job                                                                                             |
| ----------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Cart state/API    | `modules/cart/cart.service.ts`                      | Loads, adds, updates, removes, clears, and refreshes the cart; exposes signals.                 |
| Bag page          | `modules/cart/cart.ts` + `cart.html`                | Renders lines, quantity controls, unavailable states, Buy now links, and summary.               |
| Checkout page     | `modules/cart/checkout/checkout.ts`                 | Address selection/creation, selected-line totals, order creation, Razorpay modal, verification. |
| Orders API client | `modules/orders/orders.service.ts`                  | `POST /orders`, `POST /payments/verify`, retry-payment, cancellation.                           |
| Razorpay adapter  | `core/payments/razorpay-checkout.service.ts`        | Lazy-loads Checkout.js and wraps the modal in a promise.                                        |
| Pricing helper    | `core/utils/pricing.ts`                             | Local display totals using the same 200000/9900 paise rules as the backend.                     |
| Auth              | `core/auth/auth.service.ts`                         | Determines whether checkout is available and triggers cart refresh after sign-in.               |
| Backend           | `Backend/src/modules/cart/`, `orders/`, `payments/` | Guest/auth cart merge, stock checks, order snapshot, Razorpay order/capture/verify, reaper.     |

### Cart state

`CartService` is root-scoped and signal-based:

```text
cartState: Cart | null
loadingState: boolean
errorState: string
loadedOnce: boolean
refreshQueued: boolean
```

The public surface adds computed `itemCount`, `isEmpty`, `loading`, and `error`
(`cart.service.ts:32`). Pages do not hold their own copy of the cart; they read the same signals, so
the header badge and the cart page stay in sync.

`ensureLoaded()` fetches only once and only while no request is in flight. `refresh()` is different:
if a request is already running, it sets `refreshQueued` instead of dropping the request. The
`finalize()` block starts the queued refresh after the current one finishes (`cart.service.ts:107`).
That solves a real race: signing in can trigger a refresh while the initial guest-cart GET is still
running, and the login-time merge must not be lost.

Every mutation sends `withCredentials: true` because guest carts use the `shophub_cart` httpOnly
cookie. The frontend never reads or writes that cookie. The backend hashes the guest token, merges the
guest cart on authenticated access, and keeps the guest cookie scoped to `/api/v1`.

`addItem`, `updateItem`, `removeItem`, and `clear` all return the server's full cart and call
`applyCart()`. The client is not doing optimistic quantity math; it trusts the response so stock,
availability, line limits, shipping, and totals remain authoritative.

`markCheckedOut()` exists and replaces the cart with an empty local shape, but the current checkout
flow does not call it. The checkout calls `refresh()` after order creation, and the tests cover
`markCheckedOut` directly. It is effectively dead application code and a candidate for removal or
explicit use.

### The bag page

`CartPage` calls `ensureLoaded()` in its constructor, then renders the shared state. Its only local
state is `busyItemId`, so two line actions cannot appear to update simultaneously, and `actionError`
for per-line failures.

Quantity changes are bounded by the item's `maxQuantity` (the backend's min of stock and the line
limit) and reject values below 1 or unchanged values before sending a request. Remove sends the
server request with a busy flag.

A 404 from a line update means the cart changed elsewhere, usually because another tab or a checkout
consumed the line. The page does not invent a new local state; it refreshes the whole cart and tells
the user to review it (`cart.ts:50`).

Unavailable lines remain visible. The API marks an item unavailable when stock is zero or below the
requested quantity. Checkout refuses to continue while any selected line is unavailable, and the bag
explains whether the user needs to remove the item or reduce the quantity.

Buy now is a link, not a separate order API:

```text
/checkout?buy=<productId>
```

The link is only rendered for an available item. The cart page itself remains public; checkout is
guarded by `authGuard` (`cart.routes.ts:8`). A guest who clicks Buy now is sent to login with
`returnUrl=/checkout?buy=<productId>`, so the guest cart survives sign-in and the selected product
survives the merge.

### Checkout: selecting exactly what will be purchased

Checkout reads `buy` from the query parameter reactively with `toSignal`. `selectedItems()` is:

- all cart items when there is no `buy` parameter;
- only the line whose `productId` matches `buy` when present.

This gives a partial checkout without a second order endpoint. It also means Buy now is still backed
by a cart line: the product must have been added to the guest/auth cart before checkout. If the line
is missing, `selectedItems()` is empty and `canPlaceOrder()` is false.

The page computes local display totals from `selectedSubtotal` with `calculateTotals()`. Those values
are only for the UI. The server recalculates price, shipping, stock, and totals inside the order
transaction; a client-side total cannot change what is charged.

`canPlaceOrder()` also requires:

- not already placing;
- no unavailable selected line;
- at least one selected unit;
- a selected address.

The selected lines are not marked in the cart UI with a separate checkbox. For a normal checkout all
lines are included; for Buy now only the matching line is included. The order endpoint receives
`itemIds` only in the Buy now case (`checkout.ts:173`). The backend clears only those cart lines after
a successful order, so the rest of the bag remains.

### Addresses inside checkout

Checkout loads addresses through `AccountService`, not through a checkout-specific service. That is
the boundary leak noted in Q26: `modules/cart` depends on `modules/account` for identity/address API
calls. The service is root-scoped, so it works, but a `core/` identity client or a shared address
service would be cleaner.

An `effect()` selects the default address when possible, otherwise the first address, and clears the
selection if the current id disappears (`checkout.ts:93`). If there are no addresses, the inline form
opens automatically. Creating an address appends it locally and selects it immediately; it does not
reload the whole list.

The form validates the same fields the backend does: name, phone, line 1, city, state, and a six-digit
Indian postal code. `country` is sent as `IN`. The address is created before the order, so order
creation only needs an `addressId`.

### Placing the order

```mermaid
sequenceDiagram
  autonumber
  participant C as CheckoutPage
  participant OS as OrdersService
  participant API as POST /orders
  participant DB as PostgreSQL
  participant R as Razorpay Checkout.js
  participant V as POST /payments/verify

  C->>C: selectedItems + address checks
  C->>OS: createOrder({ addressId, itemIds? })
  OS->>API: withCredentials
  API->>DB: lock cart, verify stock, decrement, snapshot address/items
  API->>DB: create order + status history
  alt stub driver
    API-->>C: order, payment = null
    C->>C: navigate /orders/:id?placed=1
  else Razorpay
    API->>DB: order pending_payment + payment attempt
    API-->>C: order + PaymentSession
    C->>R: open(key, amount, providerOrderId, prefill)
    R-->>C: payment id + order id + signature
    C->>V: verify signature/amount
    V-->>C: paid order
    C->>C: navigate /orders/:id?placed=1
  end
```

The order is created **before** the payment modal opens. That is deliberate: the backend must reserve
stock, lock the price and address, create the provider order id, and have an order row to reconcile
against. Razorpay orders start as `pending_payment`; the stub driver starts as `placed`.

After `createOrder()` succeeds, checkout calls `cartService.refresh()` before doing anything with
payment. The backend has already cleared the ordered lines, so the header badge and bag reflect the
new state even while the payment modal is open. If the user dismisses the modal, the cart remains
correct and the order detail page can retry payment.

If `result.payment` is null, the order is already placed and checkout navigates to
`/orders/:id?placed=1`. If a payment session exists, checkout opens the Razorpay modal and waits for
the promise.

### The Razorpay wrapper

`RazorpayCheckoutService.open(session)`:

1. rejects if the backend did not provide a public key id;
2. loads `https://checkout.razorpay.com/v1/checkout.js` once and caches the script promise;
3. constructs Razorpay with the server-provided amount, currency, provider order id, name,
   description, prefill, notes, and the ShopHub theme color;
4. resolves on the success handler, rejects with `RazorpayCheckoutDismissed` on modal dismissal, and
   rejects with `RazorpayCheckoutFailed` on `payment.failed`;
5. uses a `settled` guard so handler/dismiss/failure cannot resolve or reject twice.

The success handler gives the browser three values: `razorpay_payment_id`,
`razorpay_order_id`, and `razorpay_signature`. The service does **not** call the backend itself. That
keeps Razorpay UI concerns separate from order verification and lets checkout choose the navigation
and error behavior.

The backend verifies the HMAC against the stored provider order and checks amount/currency. The
frontend cannot safely "confirm" payment by looking at the modal callback because a malicious client
can fabricate that callback. The verify endpoint is the trust boundary. The webhook is a second
server-side confirmation path for captures that happen out of band.

### Failure and retry behavior

The checkout distinguishes two failure moments:

- **Before an order id exists:** show `orderError`, refresh the cart, and stay on checkout. This is a
  validation, stock, address, or order-creation failure.
- **After an order id exists:** navigate to `/orders/:id` with `payment=pending` for a dismissed modal
  or `payment=failed` for a payment/verification failure. The order remains available for retry.

The `payment` query value is user-facing context, not an order status. The order row remains
`pending_payment` until a verified capture or webhook marks it paid. The order detail page owns retry
payment via `POST /orders/:id/payments`, which creates a fresh payment attempt for the same order.

The payment hold is 15 minutes by default. A backend reaper cancels expired unpaid orders, restores
stock, and recreates the cart lines. The frontend does not poll the expiry; the user sees the result
when they return to the order or retry.

### Strengths

- Server-authoritative totals and stock.
- Cart refresh is queued rather than lost during login/initial-load races.
- Guest cart survives authentication and Buy now via the cart + `buy` query parameter.
- Razorpay is isolated behind a service and signature verification happens server-side.
- Failure after order creation still preserves the order and gives a retry path.
- Unavailable lines are explicit and block checkout rather than silently changing the order.

### Weaknesses and risks

- Pricing constants are duplicated between `core/utils/pricing.ts` and the backend. The server wins,
  but the UI can briefly show a different total if the rules diverge.
- `markCheckedOut()` is dead in application code.
- Checkout depends on `AccountService` from another feature module.
- The `payment=failed` query label is not the same as the underlying `pending_payment` status; this
  can confuse anyone reading the URL as state.
- There is no client-side payment timeout or "still processing" reconciliation view. Closing the tab
  after Razorpay succeeds but before verify leaves the webhook/reaper to settle it.
- Order creation has no idempotency key, so a double-submit could create two orders. The button is
  disabled while placing, but that is only a UI guard.
- The Razorpay wrapper has no SRI/CSP nonce or load timeout; a blocked script can leave the promise
  pending.
- No automated end-to-end test covers the checkout/Razorpay handoff.

## Q31. How does the catalog frontend work in detail?

Short answer: `modules/catalog/` contains two public screens — the `/shop` listing and
`/product/:slug` detail — plus the shared `CatalogService`. Both are server-rendered for SEO, both
read filters/routes from the URL, and both use `resource()` rather than component-managed RxJS
subscriptions. The product card is the shared commerce action surface; the detail page adds gallery,
quantity, buy-now, reviews, reports, and related products.

### File map

| File                                 | Responsibility                                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `catalog.routes.ts`                  | Mounts `/shop`, `/product/:slug`, and `/search`. The search page itself lives in `modules/search/`. |
| `catalog.service.ts`                 | `GET /categories`, `GET /products`, `GET /products/:slug`; unwraps the API envelope.                |
| `catalog.ts` + `catalog.html`/`.css` | Filter/search/sort/pagination listing page.                                                         |
| `product-detail.ts` + `.html`/`.css` | One product, gallery, quantity, cart/wishlist/report actions, reviews, related items.               |
| `core/models/catalog.models.ts`      | `Category`, `ProductSummary`, `ProductDetail`, filters, and result shapes.                          |
| `shared/ui/product-card/`            | Reusable card with image, price, rating, quick add, and save.                                       |
| `modules/reviews/product-reviews`    | Embedded review list/form for a product.                                                            |
| `modules/reports/reports.service.ts` | Shared report creation client.                                                                      |

The route class is named `Catalog` rather than `CatalogPage`/`ShopPage`; that is only a naming
inconsistency. The component is otherwise a normal page.

### `/shop`: the URL is the filter state

The listing does not hold a separate `filters` signal that drifts from the address bar. It converts
`ActivatedRoute.queryParamMap` into a signal and derives a typed filter object:

```text
?category=<slug>
?q=<text>
?min_price=<rupees>
?max_price=<rupees>
?sort=featured|newest|price_asc|price_desc|name
?featured=true|false
?page=<positive integer>
```

`limit` is fixed at 24. `toSort()` falls back to `featured` for unknown values. `toPage()` rejects
zero, negatives, and non-integers. `toRupees()` accepts only non-negative integers. This is a small but
important contract: URL input is untrusted and is normalized before it reaches the API.

The `filters` computed object is the `params` source for the product resource. Angular re-runs the
loader when any filter changes. Because the resource is keyed by that object, a search, category,
sort, featured, price, or page change produces a new request without manual subscriptions.

The page also loads categories once with a separate resource. Product results and category facets are
independent: a category-list failure does not have to blank the product grid.

Filter actions update the URL with `router.navigate(['/shop'], { queryParams, queryParamsHandling:
'merge' })`:

- `setCategory` toggles the active category off when clicked again;
- `setSort` omits `sort` for the default `featured`;
- `toggleFeatured` toggles `featured=true`;
- form submit handlers read `q`, `min_price`, and `max_price` from the form;
- `applyPrice` swaps min/max if the user typed them backwards;
- every filter change clears `page`;
- `clearFilters` navigates to `/shop` without query params.

This makes every listing state shareable and back/forward-navigable. It also means the page does not
need a custom "current filters" store.

`activeCategory` is computed by matching the category slug against the loaded category list, not by
trusting a query string label. `priceLabel` formats the active rupee range for the filter chips. The
template only renders a chip when the corresponding filter is present.

Pagination is server-driven. `meta()` comes from the API envelope, and previous/next buttons are
disabled at the edges. The page does not clamp a too-large `page` query to the last page; the backend
returns an empty page, and the UI shows the empty state. That is a small UX rough edge, not a data
bug.

The listing error state checks `products.status() === 'error'`; loading and empty states are separate.
The resource keeps its default value until the first successful load, so the template can distinguish
"no items yet" from "loaded and empty" through the status signals and meta.

### Why `/search` lives outside the catalog folder

`catalog.routes.ts` mounts `/search` from `modules/search/`, even though search is logically part of
catalog discovery. Q36 covers that module specifically. The separation is mostly about a distinct
search-result page/experience; both pages use the same `CatalogService.listProducts()` API.

### Product detail: route and data

The detail route is `/product/:slug`. The slug is converted to a signal from `route.paramMap`, with
the snapshot as the initial value so the first render does not flash an empty state. The detail
resource is keyed by the slug, so navigating between products in the same component re-fetches.

The API returns `{ product, related }` (`ProductDetailResult`). `product` and `related` are computed
from the resource value; `isLoading` and `hasError` expose the status. There is no separate related
request: the backend chooses related products in the same response.

`selectedImageIndex` is a `linkedSignal` keyed by `product()?.id`. Switching products resets the
gallery to the first image instead of keeping an index that may not exist on the new product.
`selectedImage` falls back to the first image and then `null`, so a product with no images still
renders a stable fallback.

A second effect resets `quantity` to 1, clears `added`, and clears `cartError` when the product id
changes. This prevents carrying a quantity from one product page to another.

### SEO and metadata

`Catalog` sets a static title and description in its constructor. `ProductDetailPage` uses an
`effect()` to set the title to `"{title} · {brand} · ShopHub"` and the description to the first 160
characters of the product description. On an error it sets a "Piece unavailable" title/description.
These routes use `RenderMode.Server` in `app.routes.server.ts`, so the metadata is present in the
server-rendered HTML for crawlers.

The page does **not** add canonical URLs, Open Graph tags, JSON-LD `Product` structured data, or
per-product social images. That is the next SEO step if rich results are a requirement.

### Quantity, add to bag, and buy now

`maxQuantity` is `min(10, stockQuantity)`, matching the backend's per-line cap. Increase is clamped to
that value, decrease floors at 1. Add to bag sends the selected quantity and uses `CartService`, so
the shared header badge updates from the response. While adding, the button is disabled; success sets
a transient "added" state; failure surfaces `apiErrorMessage()`.

Buy now also adds the selected quantity first, then navigates to
`/checkout?buy=<productId>`. It does not create the order directly. This means a guest can click Buy
now, be sent through login by `authGuard`, and still have the exact line selected in the cart. The
tradeoff is that Buy now mutates the bag; it is not a side-effect-free preview.

Both actions are guarded by `inStock`, `adding`, and `buyingNow`, so a double click cannot start two
requests in the same component. Cross-tab or repeated clicks are still subject to server stock and
cart-line rules.

### Wishlist and reports

Wishlist is local-only. The detail page calls `WishlistService.toggle(product)`; `ProductCard` does the
same from listing surfaces. There is no login requirement and no server sync, which is covered in
Q24.

Reporting is authenticated. If there is no user, the page navigates to
`/login?returnUrl=<current-url>` and stops. Otherwise it opens the shared reason dialog with predefined
listing problems and a minimum detail length, then calls
`ReportsService.createReport(slug, { reason: 'other', details })`. The dialog's selected quick option
is used as human context in the text, but the API reason is always `other`; that is a deliberate
simplification worth noting if report categorization becomes important.

### Reviews

The detail page embeds `ProductReviews`, which owns the review list, pagination, voting, and form. The
catalog page itself does not load reviews. Catalog summaries include `ratingAverage` and
`reviewCount` from published reviews, so cards can show a rating without an extra request. The review
pipeline is covered in Q15 and Q35.

### Strengths

- URL-driven filters are shareable, bookmarkable, and back-button correct.
- Unknown query values are normalized before the API.
- Server-rendered listing/detail pages carry titles and descriptions for SEO.
- Resource-keyed loads avoid manual subscribe/unsubscribe code.
- Product detail resets gallery/quantity correctly when the slug changes.
- Quick add, buy now, wishlist, and report actions use shared services rather than duplicating APIs.
- Related products arrive with the detail payload, avoiding a waterfall.

### Weaknesses and risks

- No canonical URLs, Open Graph, JSON-LD, or sitemap integration on the frontend.
- The listing page has no debounced instant search; search is form-submit/URL navigation only.
- A too-large page is not clamped, producing an empty page instead of the last page.
- Filter normalization accepts any non-negative price; it does not enforce a maximum or a meaningful
  range before sending the request.
- The report reason is always `other`; the quick option is not preserved as structured data.
- Product detail mutates the cart for Buy now, which is simple but not a true one-click checkout.
- No tests cover the catalog page interactions; only `CatalogService` has a spec.

## Q32. How does the home page work, and how does content move through it?

Short answer: the home page is a public, server-rendered composition driven by one
`GET /homepage` response. The backend merges the saved `homepage_settings` configuration with live
categories, featured products, and resolved image URLs. The frontend does not know which categories or
products are featured ahead of time; it renders the ordered section list it receives.

### File map

| File                             | Responsibility                                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `home.routes.ts`                 | Mounts `''` (the storefront root) to the home page.                                                                        |
| `home.service.ts`                | `GET /homepage` and envelope unwrapping.                                                                                   |
| `home.ts`                        | Loads the page resource, derives the categories section/object count, sets metadata, and maps promo tones to classes.      |
| `home.html`                      | Hero, ordered section loop, category cards, featured product cards, and promo panels.                                      |
| `home.css`                       | Three lines of page-local styling; most visuals are Tailwind utilities.                                                    |
| `core/models/homepage.models.ts` | `Homepage`, `HomeHeroConfig`, `HomeSectionConfig`, and the three public section shapes.                                    |
| `modules/admin/homepage/`        | Admin editor for hero copy/links/image and section order/visibility/copy/limits/tones.                                     |
| Backend `homepage` module        | Stores the singleton config, sanitizes/merges it, resolves public image URLs, and returns visible sections in admin order. |

### The response is a resolved page, not just a config row

The admin stores a `HomepageConfig`: hero fields, a list of section configs, visibility, limits, CTA
copy, and image keys. The public endpoint returns a different shape, `Homepage`:

```text
hero:
  eyebrow, title, description,
  primaryLabel/primaryHref,
  secondaryLabel/secondaryHref,
  imageUrl                 // resolved from imageKey
sections: [
  { type: 'categories', ... , categories: Category[] },
  { type: 'featured',   ... , products: ProductSummary[] },
  { type: 'promo',      ... , ctaLabel, ctaHref, tone }
]
```

This is a read-model composition. The frontend does not join config keys to catalog entities. The
backend resolves the current categories and active featured products at request time, respects
visibility and admin order, and returns only what should render. That keeps the homepage consistent
with the live catalogue and avoids exposing private presign keys.

`HomepageConfig` is still exported because the admin editor needs the editable form shape.
`PublicHomeHero` omits `imageKey`, so a public response cannot accidentally expose the raw object key.

### Loading and errors

`Home` has one resource with **no default value**:

```text
homepage = resource({ loader: GET /homepage })
page = homepage.value()
isLoading = status === 'loading'
```

The template handles three branches:

- loading and no page yet: skeleton hero;
- error and no page: a simple "storefront is taking a moment" message;
- a page: render the hero and section list.

There is no retry button or automatic polling. A failed server render/request leaves the fallback
message until the user refreshes or navigates back. Because the home route is server-rendered for
public traffic, the success path is normally in the initial HTML; the client resource still runs for
hydration/navigation.

### Hero

The hero is a two-column editorial layout. Its text comes entirely from the admin config. The primary
and secondary CTAs use `[href]`, not `routerLink`. That allows arbitrary configured destinations, but
it also means an internal destination such as `/shop` may cause a full page navigation rather than an
Angular route transition. It is a deliberate flexibility tradeoff; `routerLink` would require the
editor to distinguish internal and external links.

If `hero.imageUrl` exists, the page renders the uploaded image. Otherwise it renders a designed
forest-green fallback panel with fixed editorial copy. The fallback keeps the page presentable even
when no hero asset has been uploaded.

The object-count line is derived from the categories section:

```text
categories.length disciplines · sum(category.productCount) objects · Made across India
```

It only renders when the categories section exists and has categories. This is a marketing summary,
not a second catalog query. If a product belongs to multiple categories conceptually, the sum can
double-count it; the field is a merchandising hint, not an inventory total.

### Ordered sections

The template loops over `home.sections` with `@for (section of home.sections; track section.type)`.
The backend has already filtered out hidden sections and preserved the admin's order. The frontend
dispatches by the discriminated `type`:

**Categories.** Renders a responsive grid (two columns on mobile, four on large screens). Each card
links to `/shop?category=<slug>` and shows the uploaded category image or a generated forest panel
with the category initial. The category description and product count are optional display data. The
section header always offers "View all objects" to `/shop`; an empty category list gets a "new
departments are being prepared" message.

**Featured.** Renders the section copy and a grid of `app-product-card` components. The cards reuse the
same quick-add/save behavior as `/shop`. The section is data-driven: `limit` is applied by the backend,
and the returned products are already active/featured according to the admin's merchandising choices.
An empty list renders the section shell without cards; there is no special empty message.

**Promo.** Renders a single panel with an eyebrow, title, optional body, CTA, and a tone class. Tone
mapping lives in `home.ts`:

```text
forest  -> dark forest panel, citrus eyebrow, light body, light button
citrus  -> citrus panel, forest text
surface -> bordered surface panel, terracotta eyebrow
```

The promo CTA also uses `[href]`, so it can point anywhere the admin configures.

Tracking by `section.type` assumes at most one section of each type. That matches the current
admin model (categories, featured, promo). If the product later supports multiple promos, the key must
change to a unique section id or index.

### Why the frontend does not import admin code

`Home` only imports the public `Homepage`/`HomeSection` types and `HomeService`. It does not import
`AdminHomepagePage`, `AdminService`, or the admin config editor. The public and admin shapes are
separate on purpose:

- public data is resolved and safe to render;
- admin data includes drafts, raw keys, edit metadata, and save operations.

This is a clean one-way boundary: admin writes config, the backend resolves it, the storefront reads
the public projection. The admin editor is covered in Q27.

### Caching, SEO, and freshness

The page sets a static title and description in `Home`; there is no per-section metadata or JSON-LD.
The route is `RenderMode.Server`, so the rendered home HTML is crawlable. Freshness depends on the
backend request; there is no HTTP cache header or client cache in the frontend. After an admin saves
homepage changes, the next home request reflects them, but an already-open tab does not auto-refresh.

The hero/category images use normal `<img>` loading with lazy loading on category cards. The hero image
is not marked `loading="lazy"` because it is above the fold. There is no responsive `srcset` or image
CDN transformation; the uploaded asset is served as stored.

### Strengths

- One request composes the page; no client-side category/product waterfall.
- Public/admin shapes are separated, so keys and drafts do not leak.
- Admin order/visibility is respected without frontend branching on config.
- The page has sensible loading/error and no-image fallbacks.
- Sections are typed discriminated unions, so the template is explicit.
- Featured products share the same product card and commerce actions as catalog pages.

### Weaknesses and risks

- The `@for` key is `section.type`; multiple sections of one type would collide.
- Hero/promo CTAs are raw `href`s, so internal links can trigger full reloads.
- No retry action or client auto-refresh after a failed homepage load.
- Static metadata and no structured data/Open Graph for the homepage.
- The object count can double-count products across categories and is only a marketing estimate.
- No image `srcset`/CDN resizing; large hero uploads are served as-is.
- No frontend tests cover the section dispatch or tone mapping.

## Q33. How do the orders frontend pages work in detail?

Short answer: `modules/orders/` is a guarded customer order history plus a detail page that acts as
the post-checkout control center. The list is a paginated `resource` over `/orders`; the detail page
loads one order and its returns, then enables **Pay now**, **Cancel**, and **Return this item** only
when the current status and payment state allow them. It never mutates order state locally; every
action goes back to the API and reloads the authoritative order.

### File map

| File                                         | Responsibility                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `orders.routes.ts`                           | Child routes `''` (list) and `:id` (detail). Mounted under the guarded `/orders` branch.                           |
| `orders.service.ts`                          | `GET /orders`, `GET /orders/:id`, `POST /orders/:id/payments`, `POST /payments/verify`, `POST /orders/:id/cancel`. |
| `orders.ts`                                  | Paginated list resource, query-string page state, labels/classes, retry.                                           |
| `orders.html`                                | Summary cards, empty/error/loading states, pagination.                                                             |
| `order-detail.ts`                            | Detail resource, returns resource, payment retry, cancellation, return request, title.                             |
| `order-detail.html`                          | Status banners, items, address, returns, timeline, totals, actions.                                                |
| `order-status.ts`                            | Human labels and Tailwind class mappings for order/payment statuses.                                               |
| `core/models/order.models.ts`                | `OrderSummary`, `OrderDetail`, `OrderItem`, statuses, history.                                                     |
| `modules/returns/returns.service.ts`         | Shared customer return API client.                                                                                 |
| `core/payments/razorpay-checkout.service.ts` | Razorpay modal used by retry payment.                                                                              |

`/orders` is protected by `authGuard` on the parent route in `app.routes.ts`; the children do not
repeat the guard. It is wrapped by `AccountLayout`, so the customer sees the account section nav
while browsing orders. `/orders/:id` is a sibling URL, not `/account/orders/:id`.

### The order list

The page reads `?page=` into a signal and validates it with `readPage()`. The resource is keyed by the
page and calls `listOrders({ page, limit: 10 })`. The API returns summary rows plus pagination meta;
the frontend does not download full orders with items and addresses for the list.

`OrderSummary` is a deliberate projection:

```text
id, orderNumber, status, paymentStatus, currency,
subtotalPaise, shippingPaise, totalPaise, itemCount,
paymentExpiresAt, placedAt,
preview: { title, imageUrl }
```

The preview is only the first item's title/image, enough for a compact card. The list page does not
need every line; the detail page fetches the full order.

Pagination is URL-driven through `goToPage()`, which navigates relative to the current route with
`queryParamsHandling: 'merge'`. Previous/next are disabled from `meta`. The empty default meta has
`totalPages: 1`, so the initial loading state does not show a bogus next page. `retry()` calls
`resource.reload()`; there is no polling or automatic refresh.

Status badges use `orderStatusLabel`/`paymentStatusLabel` and Tailwind class helpers. The order status
and payment status are separate because they answer different questions: an order can be `cancelled`
with `refunded` payment, or `pending_payment` with `pending` payment. The UI never derives one from
the other.

Dates use Angular `DatePipe`; money uses the shared `PricePipe`. The list shows "Created" for a
pending-payment order and "Placed" for everything else, which is a more honest label for an order that
has not been paid.

### The detail page: data graph

The detail page has two resources:

1. `detail` keyed by the route id, loading the full order;
2. `returns` keyed by `order()?.id`, loading return requests for that order.

The returns resource starts with an empty order id and resolves to `[]` without a request. Once the
order arrives, it loads the returns. That avoids calling `/orders//returns` and avoids loading returns
for a missing/invalid order.

`order` is computed from `detail.hasValue()`. `canPay` and `canCancel` are computed from the current
order:

```text
canPay    = status === 'pending_payment' && paymentStatus === 'pending'
canCancel = status not in ['cancelled', 'shipped', 'delivered']
```

So cancellation is available while pending payment, placed, confirmed, or packed. Shipped/delivered
orders must use the returns flow instead. The backend re-checks the same transition rules; the UI
computed value is only a convenience.

`returnForItem(itemId)` finds an existing return for a line. `canReturn` requires a delivered order
and no existing return for that line. The backend additionally enforces the seller's return window;
the frontend does not know the window here, so an expired-window request can reach the server and be
rejected with an error. That is acceptable server-side authorization, but the UI could hide the action
earlier if it loaded the window.

### Query-param banners

The detail page reads two query signals:

| Query             | Meaning                                                  | UI                                                                             |
| ----------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `placed=1`        | Arrived from checkout with a successful/no-payment order | Success panel; if payment is still pending, asks the user to complete payment. |
| `payment=pending` | Razorpay modal was dismissed after order creation        | Warning panel: order created, pieces held, retry with Pay now.                 |
| `payment=failed`  | Payment or verification failed after order creation      | Same warning branch; the order remains unpaid.                                 |

These are presentation hints, not state. The actual order/payment status still comes from the API.
One rough edge: a dismissed payment can render both the `paymentOutcome` warning and the `justPlaced`
success panel, because both conditions are true. A single consolidated banner would be cleaner.

The query params are not removed after rendering. Refreshing keeps the banner until the user
navigates to a URL without them. That is harmless but can make an old failure look current.

### Retry payment

`payNow()` is the recovery path for a `pending_payment` order:

```text
POST /orders/:id/payments
  -> returns { order, payment: PaymentSession }
  -> RazorpayCheckoutService.open(payment)
  -> POST /payments/verify { order, payment, signature }
  -> detail.reload()
```

The backend creates a fresh payment attempt for the same order; the frontend does not reuse the old
Razorpay order id. On modal dismissal the method returns silently, leaving the order unchanged. On a
Razorpay failure it shows the provider message. On a verification/network failure it shows the generic
API message. In all failure cases the order remains pending and can be retried until the payment
window expires.

There is no client-side countdown or automatic cancellation. The template shows
`paymentExpiresAt`; the backend reaper is what actually cancels and restores stock after expiry. If
the user leaves the page, the order detail reflects the result on the next load.

### Cancellation

`cancelOrder()` opens the shared reason dialog, with a stronger warning and a different confirm label
when the order is already paid:

- unpaid/pending: "Cancel order";
- paid: "Cancel and refund", with a note that the money returns to the original payment method.

The dialog requires at least five characters. The reason is sent to `POST /orders/:id/cancel`, then
the page refreshes the cart and reloads the order. The cart refresh matters for unpaid orders because
the backend restores reserved stock/cart lines; for paid cancellations it is harmless.

The client does not optimistically change the status. It waits for the API, because cancellation can
fail (already shipped, provider refund failure, invalid transition). The button is disabled while the
request is running.

### Return requests

Returns are requested per order line, after delivery, with all units of that line. The shared reason
dialog explains that the seller reviews it first and that the refund goes to the original payment
method. The API call is:

```text
POST /orders/:orderId/returns
{ orderItemId, reason }
```

After success the page reloads the returns resource. Existing returns appear both inline on the line
and in a dedicated "Returns & refunds" section showing status, reason/comment, seller note, and
refund amount when present. The customer cannot create a second return for the same line.

The detail page displays the raw return status enum (`requested`, `approved`, `rejected`,
`refunded`) rather than a friendly label. That is a small polish issue; the status colors are already
mapped.

### Status history and totals

`order-detail.html` renders the `statusHistory` array in order, with the latest event highlighted. The
history is append-only on the backend and includes notes such as cancellation/return context. The page
does not infer transitions from current status.

Totals come from the order snapshot, not a recalculation from current product prices. Subtotal,
shipping, and total are the amounts locked at checkout. This is why an old order remains correct after
a seller changes a product price. The summary also says prices include GST, matching the marketplace's
tax-inclusive pricing.

### Strengths

- List and detail use separate projections; the list stays cheap.
- All mutations are server-authoritative and followed by a reload.
- Payment retry uses a fresh attempt and the same signed-verification path as checkout.
- Cancellation captures a reason and clearly distinguishes refund behavior.
- Returns are per line, visible inline, and blocked once one exists.
- Status/payment labels and colors are centralized.
- Query params provide useful post-checkout context without becoming the source of truth.

### Weaknesses and risks

- A dismissed/failed payment can show two competing banners.
- Query hints persist across refreshes and can look stale.
- Return eligibility does not check the seller's return window on the client.
- Return status is shown as a raw enum in the detail view.
- No order search/filter/status tabs, invoice download, reorder, or live status polling.
- `money()` in the return dialog rounds to whole rupees, unlike the paise-accurate `PricePipe` used
  elsewhere; it is only explanatory text, but it can differ by a rupee.
- The list/detail pages have no component tests; only `OrdersService` has a spec.

## Q34. Why do reports and returns each have only one service file, and could that live somewhere else?

Short answer: both are **shared API clients for a workflow that spans several actors**. A report is
created from the catalog, listed by sellers, and listed/updated by admins. A return is created by a
customer from an order and listed/decided/refunded by a seller. One root-scoped service per workflow
centralizes those endpoints instead of duplicating HTTP code in three modules.

These folders are not "modules" in the full feature sense. They contain no routes, pages, or state.
They are small shared service packages:

```text
modules/reports/reports.service.ts
modules/returns/returns.service.ts
```

### Reports: one workflow, three consumers

`ReportsService` covers:

| Method                        | Endpoint                       | Consumer                 |
| ----------------------------- | ------------------------------ | ------------------------ |
| `createReport(slug, payload)` | `POST /products/:slug/reports` | `catalog/product-detail` |
| `listSellerReports(filters)`  | `GET /seller/reports`          | `seller/reports`         |
| `listAdminReports(filters)`   | `GET /admin/reports`           | `admin/reports`          |
| `updateReport(id, input)`     | `PATCH /admin/reports/:id`     | `admin/reports`          |

The create flow is a dialog on the product page, not a standalone page. The seller and admin views are
pages inside their own role modules, but they call the same service. If each page owned a private
client, the report response shape, pagination envelope, and endpoint paths would be repeated three
times. The role-specific authorization is enforced by the backend; the shared client only avoids
duplicated plumbing.

The service is stateless: no signals, caches, or subscriptions. `providedIn: 'root'` is therefore just
DI convenience, not shared mutable state. A single class is fine at this size. If report APIs grow
(sorting, bulk actions, attachments, audit endpoints), splitting into
`CustomerReportsService`/`SellerReportsService`/`AdminReportsService` would be reasonable, with
shared models kept in `core/models/report.models.ts`.

### Returns: customer and seller halves of one lifecycle

`ReturnsService` covers both sides:

```text
GET  /orders/:orderId/returns                 customer list for one order
POST /orders/:orderId/returns                 customer request
GET  /seller/returns                         seller queue (status/q/page/limit)
PATCH /seller/returns/:id/status             seller approve/reject
POST /seller/returns/:id/refund              seller refund
```

The customer caller is `orders/order-detail.ts`; the seller caller is
`seller/returns/seller-returns.ts`. The return request itself is one model (`ReturnRequest`) with
order/product/customer/seller snapshots, which is exactly why one client is coherent: both sides speak
the same resource shape.

The private `list(url, filters)` helper applies the same status/q/page/limit params for seller lists.
That is the kind of duplication a shared service is meant to remove.

### Why not put them in `core/`?

`core/` is reserved for cross-cutting runtime infrastructure and shared domain models: auth, guards,
interceptors, analytics, Razorpay, pricing, wishlist, and API contracts. Reports and returns are
**feature APIs**, not infrastructure. They are shared across features, but they are still commerce
workflows with domain rules and role-specific routes.

Putting them in `core/` would work mechanically, but it would blur the rule that `core/` must not
become a feature grab bag. The current placement says: "this folder is a shared client for this
workflow," while the pages stay in the actor modules. That is a reasonable middle ground.

### Why not put them inside orders or seller?

- Reports have nothing to do with orders and are used by catalog; putting the service in orders would
  create a nonsensical dependency.
- Returns are used by orders (customer) and seller (operations); choosing either side as the owner
  makes the other side import across actor boundaries.
- A return is a distinct lifecycle with its own statuses, refunds, and seller queue. It is not merely
  an order method.

### Evaluation

The one-service pattern is the right call for these two workflows. They are thin, stateless, and
shared by multiple actors with different pages. The main tradeoff is that the service names are broad
(`ReportsService`, `ReturnsService`) and could be split later if role-specific behavior grows. The
bigger structural concern is not the service file; it is that the **models** live in `core/models/`
while the clients live in feature folders. That is acceptable but worth documenting: shared shapes are
core contracts, API calls are feature services.

## Q35. How are reviews organized, and do they really have no service file?

Current answer: **they do have a service file.** `modules/reviews/reviews.service.ts` is the shared
review API client. The original question was based on an older/partial view of the folder. What is
true is that reviews do not have their own **routeable page** or a page-local service inside
`catalog/`; they are a shared component plus a shared service embedded where reviews appear.

### The folder

| File                                   | Responsibility                                                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| `modules/reviews/reviews.service.ts`   | Public list/create/vote plus seller list/stats/products/reply.                     |
| `modules/reviews/product-reviews.ts`   | Embedded customer review UI: summary, histogram, sorting, load-more, form, voting. |
| `modules/reviews/product-reviews.html` | Review presentation.                                                               |
| `core/models/review.models.ts`         | Review, summary, viewer, vote, seller stats/list shapes.                           |
| `catalog/product-detail.html`          | Embeds `<app-product-reviews [slug]="item.slug" />`.                               |
| `seller/reviews/seller-reviews.ts`     | Seller operations page using the same service.                                     |
| Backend `reviews` module               | Purchase gating, one review per customer/product, votes, seller replies.           |

### Why there is no `/reviews` page

Reviews are not a standalone customer destination in this product. A review belongs to a product, and
a seller's reviews belong to the seller console. The two natural surfaces are:

1. the product detail page, where a shopper reads/writes reviews;
2. `/seller/reviews`, where the seller filters, reads, and replies.

A separate customer `/reviews` page would need to aggregate every reviewed product, duplicate product
context, and add navigation that the current UX does not need. Keeping the customer UI as an embedded
component means the product page can place it directly below the product without another route or a
second product lookup.

The backend still exposes a full API (`GET/POST /products/:slug/reviews`, `PATCH /reviews/:id/vote`,
seller list/stats/products/reply); the frontend component is simply the reusable consumer.

### The shared service, method by method

`ReviewsService` is stateless and root-scoped:

```text
getProductReviews(slug, sort, page, limit)   GET /products/:slug/reviews
createReview(slug, payload)                  POST /products/:slug/reviews
vote(reviewId, -1|0|1)                       PATCH /reviews/:id/vote
listSellerReviews(filters)                   GET /seller/reviews
getSellerStats()                             GET /seller/reviews/stats
getSellerReviewProducts()                    GET /seller/reviews/products
reply(reviewId, reply)                       POST /seller/reviews/:id/reply
```

It centralizes the public and seller halves of the same review resource. As with reports/returns, the
service is broad but currently thin; splitting would only make sense if public and seller behavior
diverged substantially.

### How `ProductReviews` loads and paginates

The component takes a required `slug` input. Its primary resource is keyed by `slug + sort` and always
loads page 1 with `REVIEW_PAGE_SIZE = 3`. That response includes:

- `summary` (total, average, per-star counts);
- page-1 `items`;
- `meta`;
- `viewer` (purchased/reviewed/can-review).

"Load more" is not a resource page change. It keeps a separate `extra` `linkedSignal` with the current
loaded page and appended items. When the slug or sort changes, `linkedSignal` resets the extra list
to page 1 and the primary resource reloads. A request captures `reviewKey = slug::sort`; when it
resolves, it checks that the key is still current before appending. That prevents a slow page-2
response from one sort contaminating a newly selected sort.

`items` is `base page-1 items + extra items`. `canLoadMore` compares the loaded page with
`meta.totalPages`. The base page is always page 1, so the "load more" path starts at page 2. This is a
hybrid pattern: resource for the canonical first page/summary, manual append for incremental pages.

### Summary and histogram

`summary` falls back to zero counts before load. `sortedCounts` maps ratings 5→1 into histogram rows.
`maxCount` is at least 1 to avoid division by zero in the width calculation. The template drives the
star distribution from these values; it does not compute the average from the current page, which
would be wrong for a paginated list.

### Writing a review

The form is open only when `viewer.canReview` is true. The backend decides this from a delivered order
item and the one-review-per-product/customer rule; the frontend does not try to re-derive purchase
history.

`submitReview()` checks authentication and a 10-character body minimum, then sends rating, optional
title, and trimmed body. On success it clears the form, resets the extra pages, and reloads the
primary resource so the summary and viewer update. Error messages use `apiErrorMessage()`.

A current UI detail: unauthenticated review attempts are not blocked by a login redirect in the
component; the form is hidden by `canReview`, and voting tells the user to sign in. The backend still
enforces authentication. A more helpful UX would show a sign-in CTA near the review section for a
guest who has purchased.

### Voting

Votes are unique per user/review and support `-1`, `0`, and `1`. Clicking the same vote again sends
`0`, toggling it off. The service response returns the updated helpful/unhelpful counts and the
viewer's vote. The component updates the matching item, then reloads the resource so the summary and
server state stay aligned. The backend rejects self-voting and unauthenticated votes.

### Seller reviews

`/seller/reviews` uses the same `ReviewsService` for its list, stats, product filter options, and
reply mutation. That page owns seller-specific filters and the reply editor; the service remains a
transport layer. The shared model includes optional seller-facing fields such as product, order, and
status, while the public presenter returns only what a shopper should see.

### Why this shape is reasonable

- Reviews are always about a product, so embedding avoids duplicate route/product lookup.
- The component owns review presentation/state; the service owns HTTP.
- Public and seller consumers share one contract, reducing drift.
- The viewer object lets the backend gate the form without exposing order details.
- Load-more keeps the initial payload small while preserving an accurate summary.
- The `reviewKey` guard handles sort/slug races cleanly.

### Weaknesses and risks

- A guest who is eligible cannot see a direct sign-in path from the review form; the form is simply
  absent.
- `formError` is shared by the review form and voting, so a vote error can appear in the form area.
- There is no review editing, deletion, image upload, or report-a-review UI.
- The primary page size is 3 and the service default is 6; that inconsistency is easy to miss.
- Comments/docs sometimes describe reviews as having no service, which is now false; keep the folder
  map authoritative.
- No component tests cover load-more races, vote toggling, or form gating.

## Q36. Why does the search module have only two files?

Short answer: because search is a **thin second view over the catalog API**, not a separate domain.
`modules/search/` contains only `search.ts` and `search.html`. It needs no local service, no stylesheet,
and no route table. `catalog.routes.ts` mounts `/search` and points at `SearchPage`; the page injects
the existing `CatalogService` and reuses `ProductCard`.

### What is actually in the folder

```text
modules/search/
  search.ts       page component
  search.html     template
```

There is no `search.service.ts`, `search.routes.ts`, or `search.css`. The route lives in
`modules/catalog/catalog.routes.ts`:

```text
{ path: 'search', loadComponent: () => import('../search/search').then(m => m.SearchPage) }
```

That is slightly surprising because the route is declared in a sibling feature, but it is deliberate:
catalog and search are two presentations of the same product-list API.

### Why no service

Search needs exactly one product endpoint:

```text
GET /products?q=<text>&limit=24
```

`CatalogService.listProducts()` already builds that request, handles the query parameters, unwraps the
`{ success, data, meta }` envelope, and returns `{ items, meta }`. A `SearchService` would only
delegate to that method or duplicate the envelope handling. Reusing the catalog client also means a
future product-list change (new filter, response field, error behavior) applies to both screens.

The categories resource is also `CatalogService.getCategories()`, used only for quick "browse by
world" links when there is no query.

### Why no route file

The page has one route and no children. A `search.routes.ts` would be a one-entry array that
`app.routes.ts` or `catalog.routes.ts` would still have to import. `catalog.routes.ts` is already the
natural place to declare the public discovery URLs (`/shop`, `/product/:slug`, `/search`), so adding a
second file would add indirection without a boundary benefit.

If search grew its own child routes (suggestions, filters, saved searches), a local route file would
become worthwhile.

### Why no CSS file

The template is entirely Tailwind utilities. A page-level stylesheet is unnecessary. The catalog and
home pages have small CSS files for non-utility effects; search does not.

### Search behavior

`query` is derived from `?q=`, trimmed. The `results` resource is keyed by that string:

- with a query: `listProducts({ q, limit: 24 })`;
- without a query: `listProducts({ featured: true, sort: 'featured', limit: 12 })`.

So `/search` with no query is a curated "popular right now" page, not an empty state. That is a UX
choice: it gives the user something to browse before typing.

The template has separate states:

- loading with no items: skeleton grid;
- error: message plus a `retry()` that reloads the resource;
- no items: "Nothing matched" with a link to `/shop`;
- results: count/popular label and the product grid.

The form submits by navigating to `/search?q=<text>`, so the query is shareable and back-button
friendly. There is no debounce or live-as-you-type request; search is explicit submit navigation.

The page does not implement pagination. It displays up to 24 results and links to `/shop` for the full
filterable catalogue. That keeps the search screen simple, but a broad query cannot page through more
than the first 24 results.

No filters (category, price, sort, featured) are exposed on the search page; those live on `/shop`.
The search page shows category quick links only when no query is active.

### Evaluation

The two-file shape is correct: the page is a projection over an existing service and shared card. It
avoids a redundant API client and a redundant route layer. The tradeoff is discoverability: a
developer looking for the search route finds it in `catalog.routes.ts`, not in a search route file.
A short comment or a README map would make that less surprising.

The functional limitations are pagination and filter parity with `/shop`. If search becomes a
first-class experience, the next step is to reuse the listing filter model rather than add a new
service.

## Q37. How is the seller frontend organized, and why is the service layout uneven?

Short answer: seller **pages** are grouped by feature, but services are grouped by **API domain**, not
by page folder. Some pages inject a top-level store service, some inject a domain service from a
subfolder, and some inject a workflow service shared with other actors. That looks inconsistent if you
assume every folder must be self-contained. It is more coherent if you read the services as domain
clients and the pages as consumers.

### The route tree

`modules/seller/seller.routes.ts` is a flat list of role-console routes:

| Path                | Page                   | Primary service/source                                            |
| ------------------- | ---------------------- | ----------------------------------------------------------------- |
| `''`                | dashboard              | `SellerService` + `SellerProductsService` + `SellerOrdersService` |
| `products`          | product list           | `SellerProductsService`                                           |
| `products/new`      | product form           | `SellerProductsService`                                           |
| `products/:id/edit` | product form           | `SellerProductsService`                                           |
| `orders`            | order queue            | `SellerOrdersService`                                             |
| `orders/:id`        | order detail           | `SellerOrdersService`                                             |
| `returns`           | return queue           | shared `ReturnsService`                                           |
| `reviews`           | review reply queue     | shared `ReviewsService`                                           |
| `payments`          | payment visibility     | `SellerOrdersService`                                             |
| `refunds`           | refund visibility      | `SellerOrdersService`                                             |
| `reports`           | product reports        | shared `ReportsService`                                           |
| `messages`          | admin thread           | `SellerService`                                                   |
| `settings`          | store profile/policies | `SellerService`                                                   |

`/seller/apply` is not under this shell. It is a storefront route guarded by `authGuard` only, so a
customer can apply before the role changes. The seller shell itself requires `roleGuard('seller')`.

### The four service tiers

**1. Module-level store/identity service: `seller.service.ts`**

This owns the seller's own profile and relationship with ShopHub:

```text
POST /sellers/apply
GET/PATCH /sellers/me
GET/POST /sellers/me/messages
```

It is used by `apply/`, `dashboard/`, `messages/`, and `settings/`. These are all operations on the
seller's store identity, so one client is natural. It is at the module root because it is not owned by
one page.

**2. Domain service inside a feature folder: `products/seller-products.service.ts`**

Products are a large, distinct subdomain: list, stats, single product, create/update, archive,
restore, presign upload, direct MinIO PUT. This service is used by `products/seller-products.ts`,
`products/seller-product-form.ts`, and the dashboard. Putting it under `products/` keeps the largest
seller API client next to its pages.

**3. Domain service inside orders, reused by payments/refunds:
`orders/seller-orders.service.ts`**

This service covers orders, order stats, status transitions, pre-shipment refunds, and the payment and
refund visibility lists. The folder name says "orders," but the service is really the seller
**operations** client:

```text
/seller/orders, /seller/orders/stats, /seller/orders/:id,
/seller/orders/:id/status, /seller/orders/:id/refund,
/seller/payments, /seller/refunds
```

Payments and refunds are read-only views over the same marketplace money data. Reusing
`SellerOrdersService` avoids a second client with identical pagination/query code. A clearer name would
be `seller-operations.service.ts`, and payments/refunds could live under an `operations/` folder if the
console grows.

**4. Shared workflow services from other modules:**

- `ReturnsService` for customer + seller return lifecycle;
- `ReviewsService` for public + seller reviews;
- `ReportsService` for customer + seller + admin reports.

These are not seller-specific. They are shared clients for workflows that cross actor boundaries. The
seller page injects them directly rather than wrapping them in a seller-only service, which avoids a
pointless forwarding layer.

### Cross-cutting seller files

`seller-notifications.service.ts` stays at the module root because the seller layout/sidebar consumes
it, not a single page. It loads badge counts and marks a category seen. `seller-status.ts` is also at
the root because order labels, tones, next actions, and refund eligibility are shared by dashboard,
orders, payments, and refunds.

Both are stateless pure helpers/clients except for the notification counts held by the layout. Their
location is correct: they are seller-wide concerns.

### Why the dashboard composes three services

The dashboard needs:

- the seller profile/status from `SellerService`;
- product counts and low-stock stats from `SellerProductsService`;
- order/refund/payment summaries from `SellerOrdersService`.

It does not call a `/seller/dashboard` endpoint. Composing existing domain reads avoids a backend
endpoint that would duplicate three queries and become a new contract to maintain. The tradeoff is
that the dashboard can make several parallel requests and has to coordinate their loading/error
states. That is acceptable for a console landing page and consistent with the admin dashboard's
separate aggregated endpoint only because admin reports need heavier SQL aggregation.

### Why not one `SellerService` for everything?

That would be a god client with identity, catalogue, orders, payments, refunds, returns, reviews,
reports, messages, notifications, and uploads. It would be hard to navigate, and unrelated changes
would touch the same file. The current split follows real subdomains:

```text
store identity -> SellerService
catalogue      -> SellerProductsService
operations     -> SellerOrdersService
shared flows   -> Returns/Reviews/Reports services
```

The fact that every service is `providedIn: 'root'` means folder location does not affect injection.
The folders communicate ownership; they are not runtime boundaries.

### Why some pages have no service file

A page with no local service is not missing an abstraction. It is using an existing domain or shared
service. Adding `seller-dashboard.service.ts` that merely wraps three existing calls would add a layer
without hiding any complexity. Conversely, `SellerProductsService` exists because product work is
large enough to deserve its own client.

The rule is: **create a service when there is a domain API surface to own, not once per page.**

### Is the layout actually a mess?

It is uneven, but not arbitrary. The inconsistencies are:

- `orders/seller-orders.service.ts` is named after one folder but serves payments and refunds too;
- `payments/` and `refunds/` have pages but no local service;
- `messages/` and `settings/` share `SellerService` even though they are different screens;
- seller-specific notifications/status sit at the root while product/order services sit in
  subfolders.

A stricter structure could be:

```text
seller/
  core/                 seller profile, notifications, status helpers
  catalog/              products + upload service
  operations/           orders + payments + refunds + returns
  engagement/           reviews + reports + messages
  settings/
```

That would make the domain boundaries obvious. The current structure is still understandable from the
route table and the service consumers, and moving files now would churn imports without changing
behavior. The highest-value rename is `SellerOrdersService` -> `SellerOperationsService`; the highest-
value documentation is a table like the one above.

### Evaluation

The seller console is organized by seller task, not by a uniform file template. Services follow API
domains, which is the more important boundary. The main cost is discoverability: a developer must
follow the injection to find the client. The main risk is that `SellerOrdersService` will keep growing
as payments/refunds gain actions. If that happens, split payments/refunds into their own service and
rename the orders client to operations, rather than duplicating pagination code now.

## Q38. Why does the wishlist module have only two files, and why is its state elsewhere?

Short answer: the wishlist **page** has no API or state of its own. It renders whatever the root-scoped
`WishlistService` holds. The page is only a route shell plus a template, so the folder contains
`wishlist.ts` and `wishlist.html`. The service lives in `core/wishlist/` because product cards
throughout the storefront must be able to read and toggle saved items without importing a page module.

### What is in the folder

```text
modules/wishlist/
  wishlist.ts     page component
  wishlist.html   template
```

There is no `wishlist.service.ts`, no `wishlist.routes.ts`, and no stylesheet. The route is declared in
`app.routes.ts` as a child of `StorefrontLayout`:

```text
{ path: 'wishlist', loadComponent: () => import('./modules/wishlist/wishlist').then(m => m.WishlistPage) }
```

It is also wrapped by `AccountLayout` along with `/account` and `/orders`. That means signed-in
customers see the account section navigation, while guests can still open the saved page and see the
same local list. The page itself does not require authentication.

### Why the service is in `core`

Wishlist state is cross-cutting. The heart button appears on:

- `ProductCard`, used by home, shop, search, wishlist, and related products;
- product detail;
- possibly any future recommendations.

If the service lived in `modules/wishlist/`, every shared card and storefront feature would import a
lazy feature module's internals. That creates a feature-to-feature dependency and risks pulling the
wishlist page into unrelated bundles. Putting the signal store in `core/wishlist/` makes it an
application singleton that any component can inject. This is the same reasoning as `CartService` and
`AuthService`: state used across route boundaries belongs in `core`, not in one page's folder.

The page then becomes intentionally thin:

```text
WishlistPage -> WishlistService -> localStorage
```

`wishlist.ts` injects the service, exposes it to the template, and sets the document title. It has no
HTTP call, no form, no pagination, and no local signal. The template reads `wishlist.count()` and
`wishlist.items()`, renders an empty state or a product grid, and uses `ProductCard`, whose heart
button calls `toggle()`.

### Why no route file

The wishlist is one route with no children. `app.routes.ts` already composes the storefront and
account shells; a one-entry `wishlist.routes.ts` would add a file without creating a lazy boundary.
The same pattern is used for search and home. A route file becomes useful when the feature has child
routes or route-level providers/guards.

### Local-only behavior and its consequences

`WishlistService` persists `ProductSummary[]` to `localStorage['shophub_wishlist']`, capped at 100
items. It is intentionally device-local and guest-friendly:

- no backend table, no sync, no merge on login;
- clearing browser storage clears saved items;
- the list does not clear when the user logs out or switches accounts;
- it does not listen to `storage` events, so two open tabs can overwrite each other;
- stored JSON is parsed but not runtime-validated, so stale/malformed product shapes can render
  incorrectly;
- it stores product snapshots, not live product IDs, so prices/stock can become stale until the item
  is opened or the card is refreshed from another source.

The page says "saved on this device," which is accurate. There is no account-backed wishlist, and the
backend has no wishlist route, table, or merge behavior.

### Why `ProductCard` can toggle from anywhere

The card is a shared UI component, but it imports `WishlistService` and `CartService` directly. That is
a pragmatic exception to "shared UI should be dumb": the heart and quick-add actions are part of the
card's job, so injecting the cross-cutting stores avoids an input/output plumbing layer through every
parent. The cost is that `shared/ui` depends on `core` services, which is acceptable because `core` is
the lower layer.

### Evaluation

The two-file module is correct: it is a page shell, not a bounded stateful domain. The service in
`core` is also correct because wishlist state is needed by shared cards across the app. The tradeoff is
that the folder name `modules/wishlist/` overstates what is there; the feature's behavior is mostly in
`core/wishlist/wishlist.service.ts`.

If the wishlist becomes account-backed, the right change is to keep the page thin and evolve
`WishlistService` into a sync-capable store with a backend adapter, not to move state into the page
folder. If multi-tab consistency matters, add a `storage` listener. If personalization matters, merge
local items into an account wishlist at login and then clear or reconcile the local copy.

## Q39. What is in `shared/ui/`, how is it used, and what is it connected to?

Short answer: it is a deliberately small shared layer: one product card, one confirm/reason dialog, and
one price pipe. It is not a component library. Layouts and page components own most markup, and
Tailwind utilities carry the visual system.

### The complete surface

```text
shared/ui/
  confirm-dialog/
    confirm-dialog.ts
    confirm-dialog.html
    confirm-dialog.service.ts
  price.pipe.ts
  price.pipe.spec.ts
  product-card/
    product-card.ts
    product-card.html
    product-card.css
```

There are no shared buttons, inputs, modals (other than confirm), tabs, badges, tables, or form
controls. Those patterns are repeated as Tailwind class strings in page templates. That keeps the
bundle small and lets pages evolve quickly, but it means visual changes to a common control require a
search across templates.

### `ProductCard` connections

`ProductCard` is the most connected shared component. It is used by:

- home, shop, search, wishlist, and related-product sections on product detail.

It takes one `input.required<ProductSummary>()` and renders image, discount/out-of-stock badges,
wishlist heart, quick-add button, brand/category, title, rating summary, and prices.

It injects two cross-cutting stores directly:

- `CartService` for quick add (`addItem({ productId, quantity: 1 })`);
- `WishlistService` for the local heart toggle.

That is a deliberate bidirectional connection: `shared/ui` depends on `core` state and on the cart
feature's service. It avoids threading `(add)` and `(save)` outputs through every parent, but it makes
the card aware of application behavior. It also means a card click and a quick-add click need explicit
event prevention (`preventDefault`/`stopPropagation`) so the surrounding product link does not fire.

The card has local UI signals only: `adding`, `added`, `addError`. Success clears after 1.6s; errors
clear after 2.4s. It does not disable quantity changes; it always adds one unit. It does not navigate
or open a mini-cart. It does not optimistically update the cart; it waits for the API and then
`CartService` updates its signal.

Accessibility is better than average for a card: the image/title links have labels, the heart exposes
`aria-pressed`, the add button exposes a changing label, and images are lazy/async. The quick-add
result is conveyed through icon/title/aria-label, not a live region, so screen-reader users may not
hear "added" or the error immediately.

### `ConfirmDialog` connections

The dialog is mounted once in `App`, not per page. Pages inject the root-scoped
`ConfirmDialogService` and await a promise. Consumers include account address deletion, admin seller
actions, product reports, customer cancellation/returns, seller product archive/restore, and seller
return decisions/refunds. This replaced browser `confirm`/`alert` and gives consistent styling,
reason capture, and accessibility.

### `PricePipe` connections

The pipe is used across customer and seller/admin money displays. It is a pure display formatter; it
does not own pricing rules. Shipping/total arithmetic lives in `core/utils/pricing.ts`, and the
backend remains authoritative.

### Dependency direction

The intended direction is:

```text
shared/ui -> core/models, core/utils, core state
pages -> shared/ui + feature services
layouts -> shared/ui + core state + selected feature services
```

`ProductCard -> CartService` is a feature-service import inside shared UI, so the strict direction is
already bent. It is acceptable for now because quick add is part of the card's product behavior and
`CartService` is root-scoped, but it is the main reason `shared/ui` is not a presentation-only package.

### Why so little shared UI?

The design system is encoded in `@theme` tokens and repeated Tailwind utility combinations rather than
components. This project is small enough that abstraction would often be premature. The risk is
inconsistency and duplicated accessibility logic. The right time to add shared primitives is when a
third page needs the same control with the same behavior, not merely the same colors.

---

## Q40. How do the confirm dialog and product card actually behave?

### Confirm dialog: promise-based, singleton, two modes

`ConfirmDialogService` holds one signal, `current`, containing:

```text
kind: 'confirm' | 'reason'
options: ConfirmDialogOptions | ReasonDialogOptions
resolve: (value: boolean | string | null) => void
```

`confirm(options)` returns `Promise<boolean>`. `requestReason(options)` returns
`Promise<string | null>`. Both first dismiss any current dialog by resolving it as `false`/`null`, then
set a new state. This prevents two promises from being orphaned if a second request arrives.

`resolve(value)` clears the state before calling the stored resolver. The global `ConfirmDialog`
component reads `current` and renders either a confirmation body or a reason form.

### Confirmation mode

It shows title, optional message, cancel/confirm labels, and a danger/default tone. The confirm button
is the default focus target. Clicking the backdrop or Cancel resolves `null`, which the service maps
to `false` for confirmation callers. The UI stays open while the caller performs the actual API call
because the promise resolves as soon as the user confirms; the dialog does not own loading state. A
page therefore needs its own pending signal if it wants to prevent double submits or show progress.

### Reason mode

It adds optional quick-reason chips, a textarea, a label/placeholder, and a minimum length (default 5).
Choosing a chip fills the textarea. `submit()` trims the value, validates length, and resolves the
trimmed string. Cancel/backdrop resolves `null`.

Customers use it for cancellation and returns; sellers for return decisions/refunds; admins for
seller actions; product detail for reports. The quick options are UI convenience only, not a closed
enum: the user can type anything. The backend validates its own reason rules, so the client minimum
is not a security boundary.

### Focus, keyboard, and accessibility

The component:

- uses `role="dialog"` and `aria-modal="true"`;
- labels the dialog with `aria-labelledby`;
- focuses the textarea for reason mode or `[data-primary]` for confirmation after a microtask;
- closes on Escape;
- traps Tab/Shift+Tab within the panel's focusable elements;
- provides a full-screen backdrop button labelled "Close dialog".

It does **not** restore focus to the previously focused element after closing, does not lock body
scroll, and does not use the native `<dialog>` element. Those are reasonable next improvements. There
is no enter-to-submit behavior in the textarea; the user must click Submit.

### Product card behavior

The card has two independent click surfaces:

1. image and title link to `/product/:slug`;
2. heart and quick-add buttons prevent the link and perform actions.

Quick add:

```text
if out of stock or already adding -> ignore
set adding, clear added/error
CartService.addItem(...)
  success -> added for 1.6s
  error   -> apiErrorMessage(...) for 2.4s
  finalize -> adding false
```

It never sends a quantity other than 1. The cart service handles guest/auth cart behavior and merges.
The heart toggles the local wishlist and updates `aria-pressed` immediately; it cannot fail because it
is localStorage-only.

Rating stars use `[class.text-muted]="star > item.ratingAverage"` inside a `@for` over 1..5. That
renders five outline stars and mutes those above the average; it is a compact visual approximation,
not a half-star renderer. It only appears when `reviewCount` is nonzero.

The card shows `pricePaise` through `PricePipe`, optional `compareAtPricePaise` struck through, and a
discount badge from `discountPercent` when present. It assumes the backend has computed those values;
it does not calculate discounts.

### What the card does not handle

- variant selection (no variants in the model);
- max quantity or stock count beyond in/out-of-stock;
- optimistic cart state or rollback;
- analytics events for card clicks/adds;
- skeletons (parents render skeleton grids);
- image `srcset`/responsive sizes;
- quick-view;
- test coverage.

The component is compact and behaviorally clear. Its main architectural smell is importing
`CartService` from a feature module into shared UI, and its main UX gap is that transient success/error
states are not announced through an ARIA live region.

---

## Q41. What pipes and formatting helpers exist, and where are the edges?

Short answer: one display pipe (`price`) and two small utilities (`calculateTotals`,
`apiErrorMessage`). Formatting is intentionally thin; money stays in integer paise until the last
moment, and the backend owns totals.

### `PricePipe`

```text
transform(paise: number | null | undefined): string
```

It returns `''` for null, undefined, or non-finite values. Otherwise it divides by 100 and formats with
`Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0,
maximumFractionDigits: 2 })`.

Consequences:

- whole rupees show no decimals (`₹14,999`);
- paise show up to two decimals (`₹1,499.99`);
- Indian digit grouping is used for larger values;
- negative values are formatted as negative currency, not rejected;
- there is no explicit rounding policy; `Intl` rounds to at most two fraction digits;
- the formatter is created once per pipe instance;
- Angular pipes are pure by default, so it recalculates when the input value changes.

The pipe is display-only. It does not decide tax, shipping, discounts, or refunds. Page-local `money()`
helpers often round to whole rupees for prose, which can differ from exact pipe output. That is a
presentation inconsistency, not a backend bug.

The spec covers whole rupees, paise, null, undefined, and NaN. It does not cover negative values, large
grouping, or locale fallback.

### `calculateTotals`

```text
calculateTotals(subtotalPaise): { subtotalPaise, shippingPaise, totalPaise }
```

It clamps negative subtotal to zero, rounds to integer paise, waives shipping for zero or at/above
`200000`, otherwise charges `9900`. Cart and checkout use it for previews. The backend repeats the same
rules authoritatively. The duplicated constants are a drift risk.

Tests cover just below the threshold, exactly at it, zero, rounding, and negative clamping. They do
not test very large values, float precision beyond one decimal, or parity with backend code.

### `apiErrorMessage`

```text
apiErrorMessage(error, fallback): string
```

If the error is an `HttpErrorResponse`, it reads `error.error.error.message`; otherwise it returns the
fallback. It handles the project's standard error envelope, but not network errors, string bodies,
validation `details`, or `requestId`. Pages show the backend message when available and a
page-specific fallback otherwise.

### Other formatting

Dates use Angular's `date` pipe in admin charts and order pages; there is no shared date helper. Status
labels/tones are plain maps in `seller-status.ts` and page-local helpers elsewhere. Address/order-number
formatting is template expressions, not pipes. There is no currency input parser; forms send integer
paise fields directly.

### Evaluation

The helpers are appropriately small. The main edges are duplicated pricing constants, prose rounding
that differs from exact paise display, and `apiErrorMessage` ignoring validation details. A shared
`money()` formatter could replace page-local rounding if consistency matters more than locality.

---

## Q42. What do the Angular config files do?

Short answer: `angular.json` defines one SSR application and two build configurations;
`app.config.ts` wires router, hydration, HTTP, interceptors, session restore, and analytics;
`app.routes.server.ts` chooses client vs server rendering per URL; `tsconfig*.json` set strictness and
test types; `styles.css` holds the Tailwind theme; `package.json` defines scripts and dependencies.

### `angular.json`

One project, `frontend`, with the `@angular/build:application` builder:

- browser entry `src/main.ts`;
- server entry `src/main.server.ts`;
- SSR entry `src/server.ts`;
- output mode `server`;
- global style `src/styles.css`;
- assets copied from `public/`;
- `security.allowedHosts` limited to `localhost` and `127.0.0.1`;
- default build configuration `production`.

Production adds:

- initial bundle budgets 500 kB warning / 1 MB error;
- component style budgets 4 kB warning / 8 kB error;
- output hashing;
- file replacement of `environment.ts` with `environment.production.ts`.

Development disables optimization and enables source maps. `serve` defaults to development; `test`
uses `@angular/build:unit-test`.

The allowed-hosts restriction matters for SSR: a request with an unexpected `Host` header is rejected.
Adding a deployment domain requires updating this list. Rendering mode is controlled by
`app.routes.server.ts`, not by a prerender list.

### `app.config.ts`

Provider order:

1. `provideBrowserGlobalErrorListeners()`;
2. `provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top',
anchorScrolling: 'enabled' }))`;
3. `provideClientHydration()`;
4. browser-only `AuthService.restoreSession()` initializer;
5. browser-only `AnalyticsService.start()` initializer;
6. `provideHttpClient(withFetch(), withInterceptors([authInterceptor, errorInterceptor]))`.

The auth initializer returns `firstValueFrom(restoreSession())`, so bootstrap waits for session restore
when the session hint exists. `restoreSession()` short-circuits when `shophub_has_session` is absent,
avoiding a pointless refresh call for guests. The analytics initializer does not block bootstrap.

Interceptor order is outer-to-inner: `authInterceptor` wraps `errorInterceptor`. A 401 therefore passes
through the error interceptor first, which clears the session, then the auth interceptor may refresh
and retry. That brief deauthentication is a known subtlety. The auth interceptor only adds a bearer
token to `environment.apiUrl` requests, so presigned MinIO PUTs stay unsigned.

There is no `withViewTransitions`, no route title strategy, no service worker, and no custom SSR
transfer cache beyond Angular defaults.

### `app.routes.server.ts`

Explicit `RenderMode.Client` for:

- login/register/forgot/reset/verify;
- account, cart, checkout, orders (and `orders/**`), wishlist;
- seller (and `seller/**`), admin (and `admin/**`).

The wildcard `'**'` renders on the server. Because the client routes are listed first, public
storefront/product pages are server-rendered while authenticated/session-dependent screens are
client-rendered. `/search` is not listed, so it is server-rendered; it only reads query params and
public catalog data.

This is a client-route allow-list. A new authenticated route must be added here or it may be
server-rendered and read browser-only state incorrectly.

### `tsconfig.json` and variants

Base settings include:

- `noImplicitOverride`;
- `noPropertyAccessFromIndexSignature` (use bracket access for index signatures);
- `noImplicitReturns`;
- `noFallthroughCasesInSwitch`;
- `skipLibCheck`, `isolatedModules`, `experimentalDecorators`, `importHelpers`;
- target ES2022, module preserve.

Angular compiler options enable strict injection parameters and strict input access modifiers. The
base config has no `files` and references the app/spec configs. `tsconfig.app.json` includes
`src/**/*.ts`, excludes specs, and adds Node types. `tsconfig.spec.json` includes declarations/specs
and adds Vitest globals.

The project does **not** enable `strict: true` explicitly. Some strict-family flags may not all be on.
This is worth verifying before claiming full strictness.

### `styles.css` and PostCSS

`styles.css` is the only global stylesheet:

```css
@import 'tailwindcss';
@theme { ... }
```

`@theme` defines fonts, colors, radii, and section spacing (ShopHub tokens). Base styles set body
background/text/fonts, selection color, Material Symbols variation settings, and reduced-motion scroll
behavior. `postcss.config.json` loads `@tailwindcss/postcss`; there is no Tailwind JS config file.

Per-component CSS is minimal: product-card heart fill/host display; `app.css` is empty. Most styling is
utility classes in templates.

### `index.html`

Sets `lang="en-IN"`, default title/description/theme color, viewport, favicon, Google Fonts preconnect,
and the Manrope/Newsreader/Source Code Pro/Material Symbols stylesheet. It does not set canonical,
Open Graph, Twitter, JSON-LD, or a CSP. Page components update title/meta at runtime for SSR pages.

### `package.json`

Scripts are `start`, `build`, `watch`, `test`, and `serve:ssr:frontend`. Dependencies are Angular 22,
SSR, Express 5, RxJS, tslib. Dev dependencies include Angular CLI/build, Tailwind 4, PostCSS, jsdom,
Prettier, TypeScript 6, and Vitest 5. There is no lint script, no e2e runner, and no explicit
`@angular/animations`.

### `server.ts`, `main.ts`, `main.server.ts`

`main.ts` bootstraps `App` with `appConfig`. `main.server.ts` re-exports the server bootstrap.
`server.ts` creates an Express app, serves `dist/browser` statically with a one-year max-age, and sends
all other requests through `AngularNodeAppEngine`. It listens on `PORT` (default 4000) when run as the
main module or under PM2, and exports `reqHandler` for the Angular CLI/Firebase. It has no compression,
HTML cache headers, security middleware, or API proxy; the frontend runs separately from the backend
during development.

### Evaluation

The config is close to the Angular CLI default with deliberate additions: SSR, hydration, allowed
hosts, a client-render allow-list, browser-only initializers, and interceptor order. The notable gaps
are no CSP/security headers in the SSR server, no explicit strict mode, no lint, and production API URL
still pointing at localhost. Those are deployment concerns more than architecture flaws.

---

## Q43. How do `app.ts`, `app.routes.ts`, and the route tree fit together?

### `app.ts`

`App` is the root component. It imports `RouterOutlet` and `ConfirmDialog`, with an almost empty
template:

```html
<router-outlet /> <app-confirm-dialog />
```

It has no application logic. The router decides which shell/page renders; the confirm dialog is mounted
once so any page can request it through the singleton service. `app.css` is empty and the root component
does not subscribe to auth or cart state, which keeps the root stable across navigation.

The root component is bootstrapped by `main.ts` with `appConfig`; on the server,
`app.config.server.ts` merges `appConfig` with `provideServerRendering(withRoutes(serverRoutes))`.

### Route tree

```text
'' StorefrontLayout
  '' home.routes                 -> / (home)
  '' catalog.routes              -> /shop, /product/:slug, /search
  '' auth.routes                 -> /login, /register, /forgot-password, /reset-password, /verify-email
  '' cart.routes                 -> /cart, /checkout (checkout guarded)
  '' AccountLayout (lazy, pathless)
     /account  (authGuard)       -> account overview/profile/addresses
     /orders   (authGuard)       -> order list/detail
     /wishlist                   -> public local list
  /seller/apply (authGuard)      -> seller application inside storefront
/seller SellerLayout (authGuard + roleGuard('seller'))
  '' seller.routes               -> dashboard, products, orders, returns, reviews,
                                    payments, refunds, reports, messages, settings
/admin AdminLayout (authGuard + roleGuard('admin'))
  '' admin.routes                -> dashboard, homepage, categories, products,
                                    sellers, seller detail, reports
'**' -> redirect ''
```

### Shells

There are four shells:

- `StorefrontLayout`: customer header, search, wishlist count, account menu, mobile bottom nav;
- `AccountLayout`: storefront plus account section navigation for account/orders/wishlist;
- `SellerLayout`: seller sidebar/drawer, marketplace links, notification badges;
- `AdminLayout`: console sidebar/drawer with admin-only sections.

`StorefrontLayout`, `SellerLayout`, and `AdminLayout` are statically imported by `app.routes.ts`, so
their code is in the initial bundle. Only their children are lazy. `AccountLayout` itself is lazy
because it is only needed for account-area URLs. That is a deliberate trade: storefront header/footer
must render immediately, while account chrome can wait.

### Pathless routes and path matching

The first `''` route has `StorefrontLayout` and multiple pathless children. Each child is a lazy
`loadChildren` array whose routes add their own paths (`''`, `shop`, `product/:slug`, `search`, `login`,
`cart`, `checkout`, etc.). Angular tries the children in order; the first matching path wins. This lets
each feature own its route declarations without repeating the storefront shell.

A pathless `AccountLayout` child nests `/account`, `/orders`, and `/wishlist`. It is also under the
storefront shell, so those pages get the storefront header plus account navigation. `wishlist` has no
guard, so guests can see the local list; `account` and `orders` have `authGuard`.

`/seller/apply` is intentionally a storefront child, not a seller-shell child. A customer applying to
become a seller would fail `roleGuard('seller')`; keeping apply in the storefront lets any signed-in
user submit an application. After approval the role changes and `/seller` becomes reachable.

### Guards

- `authGuard`: if no user, redirect to `/login?returnUrl=<state.url>`;
- `roleGuard(...roles)`: if no user, same login redirect; if the role is not allowed, redirect to that
  user's home (`/admin`, `/seller`, or `/account`);
- `guestGuard`: if already authenticated, redirect to the role home; used on login/register.

The seller and admin shells guard at the parent, so all children inherit the check. The account and
orders routes guard each child branch. The role guard reads the in-memory user signal, so it only works
after the root session-restore initializer has finished; that is why restore runs before bootstrap
completes when a session hint exists.

### Lazy boundaries

Every feature route file is loaded with `loadChildren` or `loadComponent`. The route files export
plain `Routes` arrays (`HOME_ROUTES`, `CATALOG_ROUTES`, `AUTH_ROUTES`, etc.). This keeps initial JS
small and lets the seller/admin bundles stay out of the storefront. The tradeoff is that shell
components are eager and the route table imports them directly.

### Navigation and scrolling

`provideRouter` uses `withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling:
'enabled' })`, so route changes scroll to top and fragment links work. There is no custom route reuse
strategy, transition, or title strategy. Page components set titles imperatively with `Title.setTitle`.

### Wildcard and unknown URLs

`'**'` redirects to `''`, the home page. There is no dedicated 404 page. A malformed product slug is
handled by the product page's own error state, not by the router.

### Evaluation

The tree is conventional and well-bounded: storefront/account/seller/admin shells, feature route files,
lazy children, guards at the narrowest correct level. The unusual choices are `/seller/apply` in the
storefront (correct for role transitions), the lazy account shell (correct for bundle size), and the
lack of a 404/title strategy (minor gaps). The main thing to remember when adding a route is to both
declare it in the feature's route array and add it to `app.routes.server.ts` if it must render on the
client.

---

## Q44. How do the environment files work, and how is the API URL selected?

Short answer: both `environment.ts` and `environment.production.ts` currently export the same absolute
API URL, `http://localhost:3000/api/v1`, and `angular.json` replaces the development file with the
production one during a production build. The URL is baked into the bundle at build time; there is no
runtime environment injection or dev proxy.

### The files

```text
src/environments/environment.ts
  production: false
  apiUrl: 'http://localhost:3000/api/v1'

src/environments/environment.production.ts
  production: true
  apiUrl: 'http://localhost:3000/api/v1'
```

Services import `environment` directly:

```text
import { environment } from '../../../environments/environment';
```

and build URLs such as `${environment.apiUrl}/auth/login`. The auth interceptor compares
`req.url.startsWith(environment.apiUrl)` to decide whether to attach a bearer token, which is why the
absolute API base is important: presigned MinIO URLs must not receive it.

### How replacement happens

`angular.json` production configuration contains:

```json
"fileReplacements": [
  {
    "replace": "src/environments/environment.ts",
    "with": "src/environments/environment.production.ts"
  }
]
```

Development and test builds use `environment.ts`. Production builds swap the production file. Because
the object is imported statically, the value is compiled into the JS; changing `.env` or a server
variable after build does not change the frontend API target.

The production file is currently identical except for `production: true`. That means a production
build still calls `localhost:3000`. It works only when the browser runs on the same machine as the
backend. A real deployment must change `environment.production.ts` to the public API origin before
building, or introduce a runtime config injection mechanism.

### Why absolute URLs instead of a proxy

The frontend runs separately from the backend (`ng serve` on 4200, backend on 3000). The Angular dev
server has no proxy config; services call the backend origin directly. That makes SSR possible: the
SSR Node process can call the absolute API URL, not a browser-relative `/api` path. It also matches the
backend CORS setup, which allows the storefront origin.

The tradeoffs:

- the API origin is baked into the bundle;
- CORS must include every frontend origin (`http://localhost:4200`, and `127.0.0.1` only if used);
- cookies must be sent with `withCredentials` and the backend must allow credentials;
- mixed content matters in production (HTTPS frontend cannot call HTTP API);
- preview/staging builds need their own environment file or build-time variable.

### Session and cookie implications

The refresh token is an httpOnly cookie scoped to `/api/v1/auth`, so the API origin must be consistent
between login and refresh. Guest cart cookies are scoped to `/api/v1`. If the frontend origin changes
but the API origin stays localhost, cookies may still work, but CORS/origin checks can fail. The
frontend uses `SameSite=Lax` refresh cookies; cross-site deployment needs a deliberate cookie policy,
not just an API URL change.

### `production` flag

`login.ts` exposes `environment.production` to show/hide demo credentials or environment-specific
copy. It is not used for security decisions. Any secret placed in a frontend environment file is public
by definition; only the API base and public flags belong there.

### Evaluation

The mechanism is the Angular CLI default and is fine for local development. The current production
value is the main defect: the same localhost URL in both files means a production build is not
deployable as-is. The clean fix is a build-time replacement with the real API origin, or a small
runtime config file loaded before bootstrap if the same artifact must target multiple environments.
The absolute URL itself is appropriate for SSR and the separate-origin setup.

---

## Q45. What do `main.ts`, `main.server.ts`, `app.config.server.ts`, `server.ts`, and `index.html` do?

### `main.ts` (browser entry)

```text
bootstrapApplication(App, appConfig)
  .catch(err => console.error(err))
```

This is the browser bootstrap. It creates the root component with the shared application config:
router, hydration, HTTP/interceptors, auth restore, analytics. There is no manual platform check or
environment branch; the build replaces the environment file for production.

### `main.server.ts` (SSR bootstrap)

It imports `bootstrapApplication`, `App`, and `config` from `app.config.server.ts`, then exports:

```text
(context: BootstrapContext) => bootstrapApplication(App, config, context)
```

This is the entry the Angular SSR toolchain calls for each server render. It does not start Express and
does not listen on a port.

### `app.config.server.ts`

```text
serverConfig = {
  providers: [provideServerRendering(withRoutes(serverRoutes))]
}
config = mergeApplicationConfig(appConfig, serverConfig)
```

It merges the browser config with server rendering and the per-route render modes. Because it merges
`appConfig`, the server also gets the router and HTTP client. Browser-only initializers check
`isPlatformBrowser(PLATFORM_ID)` and no-op on the server, so session restore and analytics do not run
during SSR. The confirm dialog is still part of the root component tree, but it renders nothing without
an active dialog.

### `server.ts` (Express SSR host)

It:

1. computes `browserDistFolder` as `../browser` relative to the built server file;
2. creates `AngularNodeAppEngine`;
3. serves static browser assets with `maxAge: '1y'`, `index: false`, `redirect: false`;
4. sends every other request through `angularApp.handle(req)` and `writeResponseToNodeResponse`;
5. listens on `process.env['PORT'] || 4000` when run as the main module or under PM2;
6. exports `reqHandler = createNodeRequestHandler(app)` for the Angular CLI/dev server and Firebase.

There is no API proxy, compression, Helmet/CSP, HTML cache policy, or custom error page. Static assets
get a long cache; HTML responses are left to Angular/Express defaults. In development, `ng serve`
handles SSR itself, so this file matters for `npm run build` + `serve:ssr:frontend` or a deployed SSR
host.

The `isMainModule(import.meta.url) || process.env['pm_id']` condition supports both direct Node
execution and PM2. In a serverless adapter, only `reqHandler` is used.

### `index.html`

The static shell provides the document metadata fallback:

- `lang="en-IN"`;
- title `ShopHub — Considered commerce`;
- description and theme color;
- viewport and base href;
- favicon;
- Google Fonts preconnect/stylesheet (Manrope, Newsreader, Source Code Pro, Material Symbols).

Angular replaces/updates the title and meta for SSR pages at runtime. There is no canonical, Open
Graph, Twitter, JSON-LD, or CSP meta tag. The app root is `<app-root></app-root>`.

### `public/`

Assets in `public/` are copied as-is (favicon, images, etc.). `angular.json` copies `**/*` from
`public`, and `express.static` serves the built browser output. There is no service worker or asset
manifest.

### How the pieces connect

```text
browser:
  index.html -> main.ts -> bootstrapApplication(App, appConfig)

server render:
  request -> server.ts -> AngularNodeAppEngine -> main.server.ts
          -> bootstrapApplication(App, app.config.server)
          -> app.routes.server.ts decides Client/Server

static:
  express.static(dist/browser) -> JS/CSS/images/fonts
```

The split is the standard Angular SSR layout. It keeps browser and server bootstrap explicit, shares
one app config, and isolates Express hosting from Angular rendering.

### Evaluation

The entry files are minimal and standard. The notable omissions are production hardening in
`server.ts` (security headers, compression, cache policy) and runtime configuration. Those belong in a
deployment wrapper or a later SSR hardening pass, not in the bootstrap files themselves.

---

## Q46. How does frontend authentication work across the interceptor, refresh, and guards?

Short answer: access tokens live only in memory, the refresh token is an httpOnly cookie, and
`AuthService` is the single source of user/token state. The auth interceptor attaches the bearer token
to API requests, retries once after a 401 by refreshing, and the route guards read the restored user
signal. A localStorage hint avoids a refresh call for guests.

### State model

`AuthService` is root-scoped and holds:

```text
userState: signal<AuthUser | null>
tokenState: signal<string | null>
refreshInFlight: Observable<AuthSessionResponse> | null
```

Public computed values: `user`, `accessToken`, `isAuthenticated`, `isAdmin`, `isSeller`, `homeRoute`.
`isAuthenticated` is `user !== null`, not merely a token check. The access token is never written to
localStorage/sessionStorage, so an XSS cannot read a long-lived token from storage; it is still
readable in memory by injected script.

`shophub_has_session` is a boolean hint in localStorage, not a credential. It lets
`restoreSession()` skip `/auth/refresh` when the browser has never logged in. The hint is set on
login/register/refresh/setUser and cleared on logout/failed refresh.

### Login and register

Both POST with `withCredentials: true`, map `response.data`, then `setSession({ user, accessToken })`.
The backend sets the refresh cookie in the same response. `setSession` writes the user/token signals
and the hint. `LoginPage` computes its target:

```text
returnUrl starts with '/' and not '//' ? returnUrl : homeRouteForRole(role)
```

The same-origin check prevents an open redirect to `//evil.example`. `homeRouteForRole` sends admins to
`/admin`, sellers to `/seller`, everyone else to `/account`. Customer login does not automatically
refresh the cart; the storefront header reacts to auth changes and reloads it.

Registration currently also receives and stores a session immediately, even when email verification is
required. The register page shows a local "check your email" state rather than navigating, but the user
is technically signed in. That is a backend/product mismatch worth knowing.

### Refresh and single-flight

`refreshSession()`:

```text
if refreshInFlight exists -> return it
POST /auth/refresh {} withCredentials
  success -> setSession
  error   -> clearSession, rethrow
  finalize -> refreshInFlight = null
shareReplay({ bufferSize: 1, refCount: true })
```

The in-flight field ensures concurrent 401s share one refresh request. The test explicitly calls
`refreshSession()` twice and expects one HTTP request. `shareReplay` lets late subscribers receive the
same result. `refCount: true` means the replay is dropped when there are no subscribers; the field
already handles the in-flight window.

There is no proactive refresh timer. The token is used until an API returns 401, then refreshed. There
is no cross-tab coordination: two tabs can each hold their own access token and race refresh rotation.
The backend's atomic rotation means one tab's refresh may invalidate the other's cookie; the losing tab
gets logged out on its next refresh.

### Restore on startup

`provideAppInitializer` calls `restoreSession()` only in the browser. It returns `false` immediately if
the hint is absent, avoiding a request for guests. If the hint exists, it calls `refreshSession()` and
maps success to `true`, failure to `false` after clearing the session. Bootstrap waits for this
observable when a hint exists, so guards see a restored user before the first protected navigation.

The hint can be stale (cookie expired or cleared), causing one failed refresh. That is acceptable. The
reverse—cookie valid but no hint, e.g. another tab logged in—means this tab skips restore until a 401
triggers refresh. There is no `storage` listener to sync the hint across tabs.

### Logout

`logout()` POSTs `/auth/logout` with credentials, maps to void, swallows network errors, and always
clears local state in `finalize`. The backend clears/rotates the refresh cookie. Local logout succeeds
even if the network call fails, which is the right UX; the server-side token may remain valid until
expiry if the request never arrives.

`switchAccount()` on the verify-email page calls `logout()` and then navigates to
`/login?email=<verified>&verified=1`. The login form pre-fills the email. This is used when a
verification link belongs to a different account than the currently signed-in user.

### Auth interceptor

```text
token = auth.accessToken()
skipRefresh = URL contains any /auth/* endpoint
isApiRequest = URL startsWith environment.apiUrl
request = token && isApiRequest ? clone with Authorization : original

next(request).catch(401 && !skipRefresh):
  auth.refreshSession().switchMap(session =>
    next(original request cloned with new bearer)
  )
```

Key properties:

- only `environment.apiUrl` requests get the bearer token, so presigned MinIO PUTs remain unsigned;
- auth endpoints are excluded from refresh retry to avoid loops;
- it retries the **original** request, not the failed clone, and sets the new token;
- it does not check `isApiRequest` again on retry, so a 401 from a non-API URL that is not in the skip
  list would receive an API bearer token. In practice, non-API calls are MinIO uploads, which should
  not 401 with this flow, but it is a latent boundary leak;
- there is one retry only; a second 401 propagates.

### Error interceptor and ordering

`errorInterceptor` clears the local session on any 401 except credential endpoints. It sits **inside**
`authInterceptor` because the provider array is `[authInterceptor, errorInterceptor]`: the auth
interceptor wraps the error interceptor. A 401 therefore:

1. reaches `errorInterceptor`, which clears the session;
2. reaches `authInterceptor`, which refreshes and retries;
3. on success, `setSession` restores the user.

During step 1–3 the UI can briefly see `isAuthenticated() === false`. A component reacting
immediately (e.g. a guard or header) can flash a signed-out state. The refresh succeeds before the
retried response, so the final state is correct. A cleaner design would let the auth interceptor own
401 session decisions and have the error interceptor only shape messages.

### Guards

`authGuard` checks `auth.isAuthenticated()`. If false, it returns a `UrlTree` to
`/login?returnUrl=<attempted URL>`. `roleGuard(...roles)` rechecks the user, redirects anonymous users
to login with `returnUrl`, and redirects authenticated users with the wrong role to
`auth.homeRoute()`. `guestGuard` redirects authenticated users away from login/register to their role
home.

Guards are synchronous and read signals. They rely on the startup restore having completed. They do
not verify token expiry themselves; an expired token still passes the guard, then the first API call
triggers refresh/retry. If refresh fails, the API error propagates and the next guard/navigation sees
no user.

Seller/admin shells guard at the parent; account/orders guard their branches. Wishlist is unguarded by
design.

### Verification and password reset

`verifyEmail(token)` POSTs the token and returns `{ verified, user? }`. The verify page sets its state
and stores the returned email, but it does **not** call `auth.setUser(result.user)` when the verified
account is the current user. The local `emailVerifiedAt` can remain stale until a refresh or profile
update. It also does not create a session; the backend verifies the account and the UI offers sign-in
or switch-account.

`forgotPassword(email)` always shows a sent state. `resetPassword({ token, password })` calls the
backend, which revokes refresh tokens. The reset page does not clear the current local session or
navigate automatically; an already signed-in user can remain in memory with an access token until it
expires. The frontend does not force a logout after reset.

### Interceptor skip list

The skip list covers login, register, refresh, logout, forgot/reset password, verify email, and resend
verification. It uses `req.url.includes(...)`, so a URL containing `/auth/login` anywhere is skipped.
That is fine for this API shape but less precise than an exact path check.

### Tests and gaps

`auth.service.spec.ts` covers:

- login posts with credentials and stores the session;
- concurrent refresh shares one request;
- restore skips without a hint;
- failed refresh clears the session;
- logout clears the session;
- role home routing.

It does not test the interceptor (token attachment, 401 retry, skip list), guards, cross-tab behavior,
or the error/auth interceptor ordering. There is no refresh-timer test, no cookie behavior test, and no
E2E auth test in the frontend.

### Evaluation

The core design is sound: memory access token, httpOnly rotating refresh cookie, single-flight refresh,
restore hint, role-based guards, and API-scoped token attachment. The known rough edges are:

- error interceptor clearing before auth refresh, causing a transient signed-out state;
- retry not rechecking API origin;
- no cross-tab session sync;
- verify-email not updating the local user;
- reset not invalidating the local session;
- no proactive refresh or request timeout.

For an interview, the key story is: **the cookie is the durable credential, the access token is a
short-lived in-memory capability, refresh is single-flight, and guards are only as good as the restored
user signal.**
