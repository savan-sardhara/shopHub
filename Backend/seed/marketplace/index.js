const config = require('./config');
const { pool, withTransaction } = require('../../src/config/db');
const { hashPassword } = require('../../src/utils/password');
const { resetDatabase } = require('./lib/reset');
const { seedIdentities } = require('./lib/identity');
const { seedCatalog } = require('./lib/catalog');
const { seedOrders } = require('./lib/orders');
const { seedReturns } = require('./lib/returns');
const { seedReviews } = require('./lib/reviews');
const { seedCarts } = require('./lib/carts');
const { seedNotificationViews } = require('./lib/notifications');
const { seedAnalytics } = require('./lib/analytics');
const { seedMerchandising } = require('./lib/merchandising');
const { cleanupStalePublicObjects } = require('./lib/storage-cleanup');

const defaultLogger = {
  step: (message) => console.log(`  → ${message}`),
};

const verifySeed = async (client) => {
  const result = await client.query(`
    SELECT
      (SELECT count(*)::int FROM users WHERE role = 'admin') AS admins,
      (SELECT count(*)::int FROM users WHERE role = 'seller') AS sellers,
      (SELECT count(*)::int FROM users WHERE role = 'customer') AS customers,
      (SELECT count(*)::int FROM categories) AS categories,
      (SELECT count(*)::int FROM products) AS products,
      (SELECT count(*)::int FROM product_images) AS product_images,
      (SELECT count(*)::int FROM orders) AS orders,
      (SELECT count(*)::int FROM order_items) AS order_items,
      (SELECT count(*)::int FROM payments) AS payments,
      (SELECT count(*)::int FROM refunds) AS refunds,
      (SELECT count(*)::int FROM return_requests) AS returns,
      (SELECT count(*)::int FROM product_reviews) AS reviews,
      (SELECT count(*)::int FROM review_votes) AS review_votes,
      (SELECT count(*)::int FROM carts) AS carts,
      (SELECT count(*)::int FROM analytics_events) AS analytics_events
  `);
  const counts = result.rows[0];

  const sellerProducts = await client.query(`
    SELECT sp.store_name, count(p.id)::int AS products
    FROM seller_profiles sp
    LEFT JOIN products p ON p.seller_id = sp.id
    GROUP BY sp.id, sp.store_name
    ORDER BY sp.store_name
  `);

  const badTotals = await client.query(`
    SELECT count(*)::int AS count
    FROM orders
    WHERE total_paise <> subtotal_paise + shipping_paise
       OR item_count <= 0
  `);

  if (counts.admins !== 1) {
    throw new Error(`Expected exactly one admin, found ${counts.admins}`);
  }
  if (counts.sellers !== config.sellerCount) {
    throw new Error(`Expected ${config.sellerCount} sellers, found ${counts.sellers}`);
  }
  if (counts.customers !== config.customerCount) {
    throw new Error(`Expected ${config.customerCount} customers, found ${counts.customers}`);
  }
  if (badTotals.rows[0].count > 0) {
    throw new Error('Order totals are inconsistent');
  }

  return { counts, sellerProducts: sellerProducts.rows };
};

const seedMarketplace = async ({ logger = defaultLogger } = {}) => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('The marketplace seed is destructive and refuses to run in production');
  }

  const startedAt = Date.now();
  const now = new Date();
  logger.step(`Dataset: ${config.datasetDir}`);
  logger.step(`Seed password: ${config.seedPassword}`);

  const passwordHash = await hashPassword(config.seedPassword);

  const summary = await withTransaction(async (client) => {
    logger.step('Clearing existing marketplace data');
    await resetDatabase(client);

    logger.step('Creating admin, sellers, customers and addresses');
    const identities = await seedIdentities({ client, passwordHash, now });

    logger.step('Uploading catalog imagery and inserting categories/products');
    const catalog = await seedCatalog({ client, identities, now, logger });

    const orders = await seedOrders({ client, identities, catalog, now, logger });
    const returns = await seedReturns({
      client,
      identities,
      catalog,
      orderData: orders,
      now,
      logger,
    });
    const reviews = await seedReviews({
      client,
      identities,
      catalog,
      orderData: orders,
      returnData: returns,
      now,
      logger,
    });
    const carts = await seedCarts({ client, identities, catalog, now, logger });
    await seedNotificationViews({ client, identities, now, logger });
    const analytics = await seedAnalytics({ client, identities, now, logger });
    const merchandising = await seedMerchandising({ client, catalog, logger });

    const verification = await verifySeed(client);

    return {
      identities,
      catalog,
      orders,
      returns,
      reviews,
      carts,
      analytics,
      merchandising,
      verification,
    };
  });

  const keepKeys = [
    ...summary.catalog.images.map((image) => image.storage_key),
    ...summary.catalog.categories.map((category) => category.image_key),
    summary.merchandising.config.hero.imageKey,
  ];
  try {
    await cleanupStalePublicObjects({ keepKeys, logger });
  } catch (error) {
    logger.step(`Storage cleanup skipped: ${error.message}`);
  }

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  logger.step(`Marketplace seed complete in ${elapsed}s`);
  return summary;
};

module.exports = { seedMarketplace, verifySeed, pool };
