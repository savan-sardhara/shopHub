const { query } = require('../../config/db');

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const sellerItemsJoin = `
  JOIN (
    SELECT oi.order_id,
           COALESCE(sum(oi.line_total_paise), 0)::int AS seller_subtotal_paise,
           COALESCE(sum(oi.quantity), 0)::int AS seller_item_count,
           count(*)::int AS seller_line_count
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    WHERE p.seller_id = $1
    GROUP BY oi.order_id
  ) si ON si.order_id = o.id
`;

const sellerOrderColumns = `
  o.id,
  o.order_number,
  o.user_id,
  o.status,
  o.payment_status,
  o.currency,
  o.subtotal_paise,
  o.shipping_paise,
  o.total_paise,
  o.item_count,
  o.shipping_address,
  o.placed_at,
  o.created_at,
  o.updated_at,
  u.full_name AS customer_name,
  u.email AS customer_email,
  si.seller_subtotal_paise,
  si.seller_item_count,
  si.seller_line_count,
  (SELECT count(*)::int FROM order_items ai WHERE ai.order_id = o.id) AS all_line_count,
  (
    SELECT oi.image_key
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = o.id AND p.seller_id = $1
    ORDER BY oi.created_at ASC, oi.id ASC
    LIMIT 1
  ) AS preview_image_key,
  (
    SELECT oi.title
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = o.id AND p.seller_id = $1
    ORDER BY oi.created_at ASC, oi.id ASC
    LIMIT 1
  ) AS preview_title
`;

const buildOrderFilters = (sellerId, filters) => {
  const params = [sellerId];
  const clauses = [];

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`o.status = $${params.length}`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const index = params.length;
    clauses.push(
      `(o.order_number ILIKE $${index} OR u.full_name ILIKE $${index} OR u.email ILIKE $${index})`,
    );
  }

  return { params, where: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '' };
};

const listSellerOrders = async ({ sellerId, status, q, limit, offset }) => {
  const { params, where } = buildOrderFilters(sellerId, { status, q });
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = run(
    null,
    `SELECT ${sellerOrderColumns}
     FROM orders o
     JOIN users u ON u.id = o.user_id
     ${sellerItemsJoin}
     ${where}
     ORDER BY o.placed_at DESC, o.id DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, limit, offset],
  );

  const totalPromise = run(
    null,
    `SELECT count(*)::int AS total
     FROM orders o
     JOIN users u ON u.id = o.user_id
     ${sellerItemsJoin}
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const findSellerOrder = async (orderId, sellerId, client = null) => {
  const result = await run(
    client,
    `SELECT ${sellerOrderColumns}
     FROM orders o
     JOIN users u ON u.id = o.user_id
     ${sellerItemsJoin}
     WHERE o.id = $2`,
    [sellerId, orderId],
  );
  return result.rows[0] || null;
};

const findSellerOrderForUpdate = async (orderId, sellerId, client) => {
  const result = await run(
    client,
    `SELECT o.id, o.user_id, o.status, o.payment_status
     FROM orders o
     WHERE o.id = $1
       AND EXISTS (
         SELECT 1
         FROM order_items oi
         JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = o.id AND p.seller_id = $2
       )
     FOR UPDATE`,
    [orderId, sellerId],
  );
  return result.rows[0] || null;
};

const findSellerOrderLineCounts = async (orderId, sellerId, client = null) => {
  const result = await run(
    client,
    `SELECT
       (SELECT count(*)::int FROM order_items WHERE order_id = $1) AS all_line_count,
       (
         SELECT count(*)::int
         FROM order_items oi
         JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = $1 AND p.seller_id = $2
       ) AS seller_line_count`,
    [orderId, sellerId],
  );
  return result.rows[0];
};

const findSellerOrderItems = async (orderId, sellerId, client = null) => {
  const result = await run(
    client,
    `SELECT oi.id,
            oi.order_id,
            oi.product_id,
            oi.product_slug,
            oi.title,
            oi.brand,
            oi.image_key,
            oi.unit_price_paise,
            oi.quantity,
            oi.line_total_paise,
            oi.created_at
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1 AND p.seller_id = $2
     ORDER BY oi.created_at ASC, oi.id ASC`,
    [orderId, sellerId],
  );
  return result.rows;
};

const updateSellerOrderStatus = async (orderId, status, client) => {
  const result = await run(
    client,
    `UPDATE orders
     SET status = $2, updated_at = now()
     WHERE id = $1
     RETURNING id, order_number, status, payment_status, updated_at`,
    [orderId, status],
  );
  return result.rows[0] || null;
};

const buildPaymentFilters = (sellerId, filters) => {
  const params = [sellerId];
  const clauses = [];

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`p.status = $${params.length}`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const index = params.length;
    clauses.push(
      `(o.order_number ILIKE $${index} OR u.full_name ILIKE $${index} OR u.email ILIKE $${index})`,
    );
  }

  return { params, where: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '' };
};

const listSellerPayments = async ({ sellerId, status, q, limit, offset }) => {
  const { params, where } = buildPaymentFilters(sellerId, { status, q });
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = run(
    null,
    `SELECT p.id,
            p.order_id,
            p.provider,
            p.provider_payment_id,
            p.amount_paise,
            p.currency,
            p.status,
            p.method,
            p.failure_code,
            p.failure_description,
            p.captured_at,
            p.created_at,
            o.order_number,
            o.status AS order_status,
            o.payment_status AS order_payment_status,
            u.full_name AS customer_name,
            si.seller_subtotal_paise,
            si.seller_item_count,
            COALESCE(refunds.refunded_paise, 0)::int AS refunded_paise
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     JOIN users u ON u.id = o.user_id
     ${sellerItemsJoin}
     LEFT JOIN (
       SELECT payment_id, COALESCE(sum(amount_paise), 0)::int AS refunded_paise
       FROM refunds
       GROUP BY payment_id
     ) refunds ON refunds.payment_id = p.id
     ${where}
     ORDER BY p.created_at DESC, p.id DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, limit, offset],
  );

  const totalPromise = run(
    null,
    `SELECT count(*)::int AS total
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     JOIN users u ON u.id = o.user_id
     ${sellerItemsJoin}
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const buildRefundFilters = (sellerId, filters) => {
  const params = [sellerId];
  const clauses = [];

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`r.status = $${params.length}`);
  }
  if (filters.q) {
    params.push(`%${filters.q}%`);
    const index = params.length;
    clauses.push(
      `(o.order_number ILIKE $${index} OR u.full_name ILIKE $${index} OR u.email ILIKE $${index})`,
    );
  }

  return { params, where: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '' };
};

const listSellerRefunds = async ({ sellerId, status, q, limit, offset }) => {
  const { params, where } = buildRefundFilters(sellerId, { status, q });
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = run(
    null,
    `SELECT r.id,
            r.payment_id,
            r.provider_refund_id,
            r.amount_paise,
            r.status,
            r.reason,
            r.processed_at,
            r.created_at,
            p.method,
            p.provider_payment_id,
            o.id AS order_id,
            o.order_number,
            o.status AS order_status,
            u.full_name AS customer_name,
            si.seller_subtotal_paise
     FROM refunds r
     JOIN payments p ON p.id = r.payment_id
     JOIN orders o ON o.id = p.order_id
     JOIN users u ON u.id = o.user_id
     ${sellerItemsJoin}
     ${where}
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, limit, offset],
  );

  const totalPromise = run(
    null,
    `SELECT count(*)::int AS total
     FROM refunds r
     JOIN payments p ON p.id = r.payment_id
     JOIN orders o ON o.id = p.order_id
     JOIN users u ON u.id = o.user_id
     ${sellerItemsJoin}
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const getSellerOrderStats = async (sellerId) => {
  const [orderResult, refundResult] = await Promise.all([
    run(
      null,
      `SELECT
         count(DISTINCT o.id)::int AS total_orders,
         count(DISTINCT o.id) FILTER (
           WHERE o.status IN ('placed', 'confirmed', 'packed', 'shipped')
         )::int AS open_orders,
         count(DISTINCT o.id) FILTER (WHERE o.status = 'delivered')::int AS delivered_orders,
         count(DISTINCT o.id) FILTER (WHERE o.status = 'cancelled')::int AS cancelled_orders,
         COALESCE(sum(oi.line_total_paise) FILTER (
           WHERE o.payment_status = 'paid' AND o.status <> 'cancelled'
         ), 0)::int AS sales_paise,
         COALESCE(sum(oi.line_total_paise) FILTER (
           WHERE o.status IN ('placed', 'confirmed', 'packed', 'shipped')
         ), 0)::int AS open_value_paise
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       JOIN products p ON p.id = oi.product_id
       WHERE p.seller_id = $1`,
      [sellerId],
    ),
    run(
      null,
      `SELECT
         count(*) FILTER (WHERE r.status = 'pending')::int AS pending_refunds,
         COALESCE(sum(r.amount_paise) FILTER (WHERE r.status = 'processed'), 0)::int
           AS refunded_paise
       FROM refunds r
       JOIN payments p ON p.id = r.payment_id
       JOIN orders o ON o.id = p.order_id
       WHERE EXISTS (
         SELECT 1
         FROM order_items oi
         JOIN products pr ON pr.id = oi.product_id
         WHERE oi.order_id = o.id AND pr.seller_id = $1
       )`,
      [sellerId],
    ),
  ]);

  return { ...orderResult.rows[0], ...refundResult.rows[0] };
};

module.exports = {
  listSellerOrders,
  findSellerOrder,
  findSellerOrderForUpdate,
  findSellerOrderLineCounts,
  findSellerOrderItems,
  updateSellerOrderStatus,
  listSellerPayments,
  listSellerRefunds,
  getSellerOrderStats,
};
