const app = require('./app');
const config = require('./src/config/env');
const { pool } = require('./src/config/db');
const ordersService = require('./src/modules/orders/service');

const server = app.listen(config.port, () => {
  console.log(`Backend listening on http://localhost:${config.port}`);
});

const expiryTimer =
  !config.isTest && config.payments.driver === 'razorpay'
    ? setInterval(() => {
        ordersService
          .expirePendingOrders()
          .catch((error) => console.error('Payment expiry sweep failed', error));
      }, 60_000)
    : null;

if (expiryTimer && typeof expiryTimer.unref === 'function') {
  expiryTimer.unref();
}

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down`);
  if (expiryTimer) {
    clearInterval(expiryTimer);
  }
  server.close(() => {
    pool
      .end()
      .catch((error) => console.error('Error closing database pool', error))
      .finally(() => process.exit(0));
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
