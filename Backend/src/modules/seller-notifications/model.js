const { query } = require('../../config/db');

const getSellerNotificationCounts = async (sellerId) => {
  const result = await query(
    `SELECT
       (
         SELECT count(*)::int
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id
         WHERE p.seller_id = $1
           AND o.status = 'placed'
           AND o.payment_status = 'paid'
       ) AS new_orders,
       (
         SELECT count(*)::int
         FROM product_reviews r
         JOIN products p ON p.id = r.product_id
         WHERE p.seller_id = $1
           AND r.status = 'published'
           AND r.seller_reply IS NULL
       ) AS unanswered_reviews,
       (
         SELECT count(*)::int
         FROM return_requests
         WHERE seller_id = $1 AND status = 'requested'
       ) AS pending_returns`,
    [sellerId],
  );

  return result.rows[0];
};

module.exports = { getSellerNotificationCounts };
