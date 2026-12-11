const TABLES = [
  'review_votes',
  'product_reviews',
  'return_requests',
  'seller_notification_views',
  'refunds',
  'payments',
  'payment_webhook_events',
  'order_status_history',
  'order_items',
  'orders',
  'cart_items',
  'carts',
  'addresses',
  'product_images',
  'products',
  'categories',
  'seller_messages',
  'seller_profiles',
  'auth_action_tokens',
  'refresh_tokens',
  'analytics_events',
  'homepage_settings',
  'users',
  'examples',
];

const resetDatabase = async (client) => {
  await client.query(`TRUNCATE TABLE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
};

module.exports = { resetDatabase, TABLES };
