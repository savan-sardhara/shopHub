# Marketplace seed

Destructive development seed for the ShopHub marketplace. It clears every mutable
table, recreates the admin account, and builds a complete marketplace from the
real product dataset in the repository root.

## What it creates

- 1 admin, 8 approved sellers, 20 customers and their saved addresses.
- 8 storefront departments and 169 products with 599 uploaded product images.
- 120 orders across the last 200 days, with payment attempts, cancellations,
  refunds, stock/status variety and purchase-gated reviews.
- 26 return requests, 9 of them refunded, with seller resolutions.
- 82 reviews, 30 seller replies and 105 review votes.
- 9 active customer carts.
- 120 days of first-party traffic analytics.
- A configured homepage hero and merchandising sections.
- Recently-seen seller notification state so badges show fresh activity.

All catalog, order, review, return, analytics and homepage data is stored in
Postgres. Image bytes are uploaded to the `shop-hub` MinIO bucket under
`products/marketplace/`, `categories/marketplace/` and `homepage/marketplace/`.
The database stores object keys; the API resolves public URLs with
`getPublicUrl`.

## Commands

Run from `Backend/`:

```bash
npm run seed:marketplace
# or the default seed command
npm run seed
```

Inside Compose:

```bash
docker compose exec backend npm run seed:marketplace
```

Create the separate Yopmail demo profiles (idempotent, does not truncate):

```bash
npm run seed:mailbox
# inside Compose
docker compose exec backend npm run seed:mailbox
```

The root `products/` directory is mounted read-only at `/products` in the backend
container. Set `MARKETPLACE_DATASET_DIR` when running outside the repository
layout. The script refuses to run with `NODE_ENV=production`.

Useful environment variables:

```bash
MARKETPLACE_DATASET_DIR=D:\radiant\Shop-Hub\products
SEED_PASSWORD=Password123!
SEED_RANDOM_SEED=20261210
SEED_ORDERS=true
SEED_RETURNS=true
SEED_CARTS=true
SEED_ANALYTICS=true
SEED_HISTORY_DAYS=200
SEED_ANALYTICS_DAYS=120
```

Setting `SEED_ORDERS=false` skips orders, returns and reviews. The catalog,
identities, carts, notifications, analytics and homepage still seed.

## Accounts

All accounts use `SEED_PASSWORD` or the development default `Password123!`.

### Admin

| Role | Name | Email |
| --- | --- | --- |
| Admin | ShopHub Admin | `admin@shophub.local` |

### Sellers

| Store | Seller | Email | Department | Base |
| --- | --- | --- | --- | --- |
| Volt & Circuit | Arjun Mehta | `arjun.mehta@voltsupply.in` | electronics | Bengaluru |
| Sound & Signal | Riya Kapoor | `riya.kapoor@soundandsignal.in` | mobile-audio | Mumbai |
| Mitti & Loom | Meera Rao | `meera.rao@mittilandloom.in` | home-living | Bengaluru |
| Kitchen Almanac | Sanjay Iyer | `sanjay.iyer@kitchenalmanac.in` | kitchen-grocery | Chennai |
| Glow Ritual | Ananya Bose | `ananya.bose@glowritual.in` | beauty-fragrance | Kolkata |
| Thread & Tone | Zoya Khan | `zoya.khan@threadandtone.in` | fashion-accessories | Hyderabad |
| Stride House | Vikram Shetty | `vikram.shetty@stridehouse.in` | footwear | Mangaluru |
| Trail & Torque | Dev Malhotra | `dev.malhotra@trailandtorque.in` | sports-auto | Gurugram |

### Customers

| Customer | Email | City | Seeded orders | Affinity |
| --- | --- | --- | ---: | --- |
| Asha Verma | `asha.verma@gmail.com` | Bengaluru | 22 | home, beauty, kitchen |
| Rohan Mehta | `rohan.mehta@outlook.com` | Mumbai | 18 | electronics, audio, auto |
| Priya Nair | `priya.nair@yahoo.in` | Kochi | 14 | beauty, kitchen, fashion |
| Kabir Singh | `kabir.singh@gmail.com` | New Delhi | 11 | sports, footwear, audio |
| Ananya Iyer | `ananya.iyer@gmail.com` | Chennai | 9 | fashion, footwear, beauty |
| Farah Siddiqui | `farah.siddiqui@gmail.com` | Hyderabad | 8 | beauty, home, fashion |
| Dhruv Patel | `dhruv.patel@gmail.com` | Ahmedabad | 7 | kitchen, audio, electronics |
| Isha Kulkarni | `isha.kulkarni@gmail.com` | Pune | 6 | electronics, fashion, beauty |
| Arnav Chatterjee | `arnav.chatterjee@gmail.com` | Kolkata | 5 | kitchen, home, beauty |
| Naina Reddy | `naina.reddy@gmail.com` | Hyderabad | 4 | fashion, beauty, home |
| Aditya Menon | `aditya.menon@gmail.com` | Bengaluru | 4 | electronics, audio, auto |
| Sana Sheikh | `sana.sheikh@gmail.com` | Lucknow | 3 | fashion, footwear, beauty |
| Karan Malhotra | `karan.malhotra@gmail.com` | Chandigarh | 3 | sports, electronics, audio |
| Meghna Das | `meghna.das@gmail.com` | Guwahati | 2 | home, kitchen, beauty |
| Vivaan Joshi | `vivaan.joshi@gmail.com` | Jaipur | 2 | sports, footwear, electronics |
| Tara Bhat | `tara.bhat@gmail.com` | Srinagar | 1 | beauty, home, fashion |
| Rahul Yadav | `rahul.yadav@gmail.com` | Noida | 1 | kitchen, audio, footwear |
| Sneha Pillai | `sneha.pillai@gmail.com` | Thiruvananthapuram | 0 | fashion, home, beauty |
| Imran Qureshi | `imran.qureshi@gmail.com` | Bhopal | 0 | electronics, audio, auto |
| Pooja Deshmukh | `pooja.deshmukh@gmail.com` | Nagpur | 0 | beauty, home, kitchen |

Customers with zero orders still have accounts and can be used to test empty
order states; some have seeded active carts.

## Yopmail test profiles

`npm run seed:mailbox` creates or updates these five customer accounts and queues a
verification email for any unverified address. It is safe to re-run and uses
`SEED_PASSWORD` (`Password123!` by default).

| Name | Email | City |
| --- | --- | --- |
| Mohan Sharma | `mohan-sh@yopmail.com` | Mumbai |
| Asha Kapoor | `asha-sh@yopmail.com` | Bengaluru |
| Rohan Verma | `rohan-sh@yopmail.com` | New Delhi |
| Priya Nair | `priya-sh@yopmail.com` | Kochi |
| Kabir Singh | `kabir-sh@yopmail.com` | Jaipur |

Open the inbox directly with
`https://yopmail.com/en/?mohan-sh@yopmail.com` (replace the address as needed).
The destructive marketplace seed does not run `seed:mailbox`.

## Held-back products

These 25 product folders are deliberately not seeded so they can be uploaded
through the seller/admin UI:

| Department | Product IDs |
| --- | --- |
| Electronics / smartphones | `121`, `122`, `129`, `134`, `136` |
| Sports & Auto / sports accessories | `137`, `143`, `144`, `146`, `152` |
| Mobile & Audio / mobile accessories | `99`, `102`, `105`, `109`, `110` |
| Kitchen & Grocery / kitchen accessories | `48`, `51`, `58`, `64`, `77` |
| Kitchen & Grocery / groceries | `16`, `20`, `23`, `27`, `38` |

The source files for the held-back products remain in `products/<id>-<slug>/`
and their metadata remains in `products/manifest.json`; the seed only excludes
them from the database and MinIO.

## Seed structure

```text
Backend/seed/marketplace/
  config.js              dataset, counts, password, feature flags
  index.js               reset -> identities -> catalog -> activity -> verification
  data/
    categories.js        8 departments and representative imagery
    sellers.js           8 seller accounts and policies
    customers.js         20 personas, addresses and order targets
    catalog.js           manifest mapping, overrides, held-back IDs
    reviews.js           review titles/bodies/details/replies
    returns.js           return reasons and seller resolutions
    analytics.js         traffic mix and seasonality
    homepage.js          hero copy and merchandising sections
  lib/                   manifest, storage, identity, catalog, activity and cleanup writers
```

The seed is deterministic with `SEED_RANDOM_SEED`. Image keys are stable for a
given product/title, so reseeding overwrites the same objects. After a successful
run it also deletes public objects under `products/`, `categories/` and
`homepage/` that are no longer referenced by the new data, so old seed or demo
uploads do not linger in MinIO.
