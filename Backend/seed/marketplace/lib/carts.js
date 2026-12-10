const { newId } = require('../../../src/utils/id');
const { bulkInsert } = require('./db');
const { daysAgo, addMinutes } = require('./dates');
const { createRng, randomInt, chance, sampleUnique } = require('./random');
const config = require('../config');

const seedCarts = async ({ client, identities, catalog, now, logger }) => {
  if (!config.seedCarts) {
    logger.step('Skipping customer carts (SEED_CARTS=false)');
    return { carts: [], items: [] };
  }

  const rng = createRng(config.randomSeed + 505);
  const products = catalog.products.filter(
    (product) => product.status === 'active' && product.stock_quantity > 0,
  );
  if (products.length === 0) {
    return { carts: [], items: [] };
  }

  const carts = [];
  const items = [];
  const noOrderCustomers = identities.customers.filter((customer) => customer.orderTarget === 0);

  for (const customer of identities.customers) {
    const shouldHaveCart =
      noOrderCustomers.includes(customer) || (customer.orderTarget > 0 && chance(rng, 0.28));
    if (!shouldHaveCart) {
      continue;
    }
    const cartId = newId();
    const updatedAt = daysAgo(Math.floor(rng() * 7), now);
    carts.push({
      id: cartId,
      user_id: customer.id,
      guest_token_hash: null,
      expires_at: null,
      created_at: daysAgo(randomInt(rng, 2, 24), now),
      updated_at: updatedAt,
    });

    const count = randomInt(rng, 1, 3);
    const chosen = sampleUnique(rng, products, count);
    chosen.forEach((product, index) => {
      const createdAt = addMinutes(updatedAt, -randomInt(rng, 2, 60));
      items.push({
        id: newId(),
        cart_id: cartId,
        product_id: product.id,
        quantity: product.price_paise > 5000000 ? 1 : chance(rng, 0.2) ? 2 : 1,
        created_at: createdAt,
        updated_at: addMinutes(createdAt, randomInt(rng, 1, 30)),
      });
    });
  }

  await bulkInsert(
    client,
    'carts',
    ['id', 'user_id', 'guest_token_hash', 'expires_at', 'created_at', 'updated_at'],
    carts,
  );
  await bulkInsert(
    client,
    'cart_items',
    ['id', 'cart_id', 'product_id', 'quantity', 'created_at', 'updated_at'],
    items,
  );

  logger.step(`Created ${carts.length} customer carts with ${items.length} active items`);
  return { carts, items };
};

module.exports = { seedCarts };
