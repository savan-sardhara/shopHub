const path = require('node:path');

const defaultDatasetDir = path.resolve(__dirname, '../../../products');
const datasetDir = process.env.MARKETPLACE_DATASET_DIR
  ? path.resolve(process.env.MARKETPLACE_DATASET_DIR)
  : defaultDatasetDir;

module.exports = {
  datasetDir,
  manifestPath: path.join(datasetDir, 'manifest.json'),
  historyDays: process.env.SEED_HISTORY_DAYS
    ? Number(process.env.SEED_HISTORY_DAYS)
    : 200,
  analyticsDays: process.env.SEED_ANALYTICS_DAYS
    ? Number(process.env.SEED_ANALYTICS_DAYS)
    : 120,
  orderTarget: 120,
  randomSeed: process.env.SEED_RANDOM_SEED ? Number(process.env.SEED_RANDOM_SEED) : 20261210,
  seedPassword: process.env.SEED_PASSWORD || 'Password123!',
  seedOrders: process.env.SEED_ORDERS !== 'false',
  seedReturns: process.env.SEED_RETURNS !== 'false',
  seedCarts: process.env.SEED_CARTS !== 'false',
  seedAnalytics: process.env.SEED_ANALYTICS !== 'false',
  customerCount: 20,
  sellerCount: 8,
  imageConcurrency: 8,
  admin: {
    email: 'admin@shophub.local',
    fullName: 'ShopHub Admin',
    phone: '+919800000001',
  },
  collectionPrefix: 'marketplace',
};
