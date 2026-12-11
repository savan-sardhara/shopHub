const { query } = require('../../config/db');

const getDashboardMetrics = async (days) => {
  const params = [days];

  const [trafficResult, orderResult, sellerResult, catalogResult, seriesResult, topProductsResult] =
    await Promise.all([
      query(
        `SELECT
         count(DISTINCT visitor_id) FILTER (WHERE event_type = 'page_view')::int AS visitors,
         count(DISTINCT session_id) FILTER (WHERE event_type = 'page_view')::int AS sessions,
         count(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
         count(*) FILTER (WHERE event_type = 'login')::int AS logins,
         count(*) FILTER (WHERE event_type = 'register')::int AS signups
       FROM analytics_events
       WHERE occurred_at >= now() - ($1::int * interval '1 day')`,
        params,
      ),
      query(
        `SELECT
         count(*)::int AS orders,
         count(*) FILTER (
           WHERE payment_status = 'paid' AND status <> 'cancelled'
         )::int AS paid_orders,
         coalesce(
           sum(total_paise) FILTER (
             WHERE payment_status = 'paid' AND status <> 'cancelled'
           ),
           0
         )::bigint AS gmv_paise
       FROM orders
       WHERE created_at >= now() - ($1::int * interval '1 day')`,
        params,
      ),
      query(
        `SELECT
         count(*) FILTER (WHERE status = 'approved')::int AS active_sellers,
         count(*) FILTER (WHERE status = 'pending')::int AS pending_sellers
       FROM seller_profiles`,
      ),
      query(
        `SELECT
         count(*) FILTER (WHERE status = 'active')::int AS active_products,
         count(*) FILTER (
           WHERE status = 'active' AND is_featured = true
         )::int AS featured_products,
         (SELECT count(*)::int FROM categories WHERE is_active = true) AS active_categories
       FROM products`,
      ),
      query(
        `WITH days AS (
         SELECT generate_series(
           (now() AT TIME ZONE 'Asia/Kolkata')::date - ($1::int - 1),
           (now() AT TIME ZONE 'Asia/Kolkata')::date,
           interval '1 day'
         )::date AS day
       ),
       traffic AS (
         SELECT
           (occurred_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
           count(DISTINCT visitor_id) FILTER (WHERE event_type = 'page_view')::int AS visitors,
           count(DISTINCT session_id) FILTER (WHERE event_type = 'page_view')::int AS sessions,
           count(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
           count(*) FILTER (WHERE event_type = 'login')::int AS logins,
           count(*) FILTER (WHERE event_type = 'register')::int AS signups
         FROM analytics_events
         WHERE occurred_at >= now() - ($1::int * interval '1 day')
         GROUP BY 1
       ),
       sales AS (
         SELECT
           (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
           count(*)::int AS orders,
           count(*) FILTER (
             WHERE payment_status = 'paid' AND status <> 'cancelled'
           )::int AS paid_orders,
           coalesce(
             sum(total_paise) FILTER (
               WHERE payment_status = 'paid' AND status <> 'cancelled'
             ),
             0
           )::bigint AS gmv_paise
         FROM orders
         WHERE created_at >= now() - ($1::int * interval '1 day')
         GROUP BY 1
       )
       SELECT
         to_char(d.day, 'YYYY-MM-DD') AS date,
         coalesce(t.visitors, 0) AS visitors,
         coalesce(t.sessions, 0) AS sessions,
         coalesce(t.page_views, 0) AS page_views,
         coalesce(t.logins, 0) AS logins,
         coalesce(t.signups, 0) AS signups,
         coalesce(s.orders, 0) AS orders,
         coalesce(s.paid_orders, 0) AS paid_orders,
         coalesce(s.gmv_paise, 0) AS gmv_paise
       FROM days d
       LEFT JOIN traffic t ON t.day = d.day
       LEFT JOIN sales s ON s.day = d.day
       ORDER BY d.day ASC`,
        params,
      ),
      query(
        `SELECT
         oi.product_slug AS slug,
         oi.title,
         oi.image_key,
         p.id AS product_id,
         sp.id AS seller_id,
         sp.store_name AS seller_store_name,
         sp.store_slug AS seller_store_slug,
         (array_agg(o.order_number ORDER BY o.created_at DESC, o.id DESC))[1]
           AS latest_order_number,
         (array_agg(o.id ORDER BY o.created_at DESC, o.id DESC))[1]
           AS latest_order_id,
         sum(oi.quantity)::int AS units,
         sum(oi.line_total_paise)::bigint AS revenue_paise
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products p ON p.id = oi.product_id
       LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
       WHERE o.created_at >= now() - ($1::int * interval '1 day')
         AND o.payment_status = 'paid'
         AND o.status <> 'cancelled'
       GROUP BY oi.product_slug, oi.title, oi.image_key, p.id, sp.id, sp.store_name, sp.store_slug
       ORDER BY revenue_paise DESC, units DESC
       LIMIT 5`,
        params,
      ),
    ]);

  return {
    traffic: trafficResult.rows[0],
    orders: orderResult.rows[0],
    sellers: sellerResult.rows[0],
    catalog: catalogResult.rows[0],
    series: seriesResult.rows,
    topProducts: topProductsResult.rows,
  };
};

module.exports = { getDashboardMetrics };
