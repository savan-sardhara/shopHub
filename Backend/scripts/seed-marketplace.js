const config = require('../src/config/env');
const storage = require('../src/infra/storage');
const { seedMarketplace, pool } = require('../seed/marketplace');
const marketplaceConfig = require('../seed/marketplace/config');

const printSummary = (summary) => {
  const { counts, sellerProducts } = summary.verification;
  console.log('');
  console.log('Marketplace seed ready');
  console.log(`  Admin:    ${marketplaceConfig.admin.email}`);
  console.log(`  Password: ${marketplaceConfig.seedPassword}`);
  console.log(
    `  Data:     ${counts.sellers} sellers, ${counts.customers} customers, ${counts.categories} categories, ${counts.products} products`,
  );
  console.log(
    `  Activity: ${counts.orders} orders, ${counts.returns} returns, ${counts.reviews} reviews, ${counts.analytics_events} analytics events`,
  );
  console.log('  Seller catalog:');
  for (const seller of sellerProducts) {
    console.log(`    ${seller.store_name}: ${seller.products} products`);
  }
  console.log('');
};

const main = async () => {
  if (config.isProduction) {
    throw new Error('Refusing to seed marketplace data in production');
  }
  await storage.bootstrapStorage();
  const summary = await seedMarketplace();
  printSummary(summary);
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
