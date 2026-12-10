const { bulkInsert } = require('./db');
const { daysAgo } = require('./dates');
const { createRng, randomInt } = require('./random');
const config = require('../config');

const seedNotificationViews = async ({ client, identities, now, logger }) => {
  const rng = createRng(config.randomSeed + 606);
  const rows = [];
  for (const seller of identities.sellers) {
    for (const kind of ['orders', 'reviews', 'returns']) {
      rows.push({
        seller_id: seller.storeId,
        kind,
        last_seen_at: daysAgo(randomInt(rng, 1, 6), now),
      });
    }
  }

  await bulkInsert(client, 'seller_notification_views', ['seller_id', 'kind', 'last_seen_at'], rows);
  logger.step(`Marked ${rows.length} seller notification categories as recently seen`);
};

module.exports = { seedNotificationViews };
