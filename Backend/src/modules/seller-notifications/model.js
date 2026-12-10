const { query } = require('../../config/db');

const getSellerNotificationCounts = async (sellerId) => {
  const result = await query(
    `SELECT
       (
         SELECT count(DISTINCT o.id)::int
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN products p ON p.id = oi.product_id
         WHERE p.seller_id = $1
           AND o.payment_status = 'paid'
           AND o.status <> 'cancelled'
           AND o.placed_at > COALESCE(
             (
               SELECT v.last_seen_at
               FROM seller_notification_views v
               WHERE v.seller_id = $1 AND v.kind = 'orders'
             ),
             '-infinity'::timestamptz
           )
       ) AS new_orders,
       (
         SELECT count(*)::int
         FROM product_reviews r
         JOIN products p ON p.id = r.product_id
         WHERE p.seller_id = $1
           AND r.status = 'published'
           AND r.seller_reply IS NULL
           AND r.created_at > COALESCE(
             (
               SELECT v.last_seen_at
               FROM seller_notification_views v
               WHERE v.seller_id = $1 AND v.kind = 'reviews'
             ),
             '-infinity'::timestamptz
           )
       ) AS unanswered_reviews,
       (
         SELECT count(*)::int
         FROM return_requests
         WHERE seller_id = $1
           AND status = 'requested'
           AND created_at > COALESCE(
             (
               SELECT v.last_seen_at
               FROM seller_notification_views v
               WHERE v.seller_id = $1 AND v.kind = 'returns'
             ),
             '-infinity'::timestamptz
           )
       ) AS pending_returns`,
    [sellerId],
  );

  return result.rows[0];
};

const markNotificationSeen = async (sellerId, kind) => {
  const result = await query(
    `INSERT INTO seller_notification_views (seller_id, kind, last_seen_at)
     VALUES ($1, $2, now())
     ON CONFLICT (seller_id, kind)
     DO UPDATE SET last_seen_at = now(), updated_at = now()
     RETURNING seller_id, kind, last_seen_at`,
    [sellerId, kind],
  );
  return result.rows[0];
};

module.exports = { getSellerNotificationCounts, markNotificationSeen };
