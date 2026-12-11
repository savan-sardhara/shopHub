const { query } = require('../../config/db');

const orderRowColumns = `
  id,
  order_number,
  user_id,
  status,
  payment_status,
  currency,
  subtotal_paise,
  shipping_paise,
  total_paise,
  item_count,
  shipping_address,
  cart_id,
  payment_expires_at,
  placed_at,
  created_at,
  updated_at
`;

const orderColumns = `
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
  o.cart_id,
  o.payment_expires_at,
  o.placed_at,
  o.created_at,
  o.updated_at
`;

const orderSummaryColumns = `
  ${orderColumns},
  (
    SELECT oi.image_key
    FROM order_items oi
    WHERE oi.order_id = o.id
    ORDER BY oi.created_at ASC, oi.id ASC
    LIMIT 1
  ) AS preview_image_key,
  (
    SELECT oi.title
    FROM order_items oi
    WHERE oi.order_id = o.id
    ORDER BY oi.created_at ASC, oi.id ASC
    LIMIT 1
  ) AS preview_title
`;

const itemColumns = `
  id,
  order_id,
  product_id,
  product_slug,
  title,
  brand,
  image_key,
  unit_price_paise,
  quantity,
  line_total_paise,
  created_at
`;

const itemWithSellerColumns = `
  oi.id,
  oi.order_id,
  oi.product_id,
  oi.product_slug,
  oi.title,
  oi.brand,
  oi.image_key,
  oi.unit_price_paise,
  oi.quantity,
  oi.line_total_paise,
  oi.created_at,
  p.seller_id,
  sp.store_name AS seller_store_name,
  sp.store_slug AS seller_store_slug
`;

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const createOrder = async (data, client) => {
  const result = await run(
    client,
    `INSERT INTO orders (
       id, order_number, user_id, status, payment_status, currency, subtotal_paise,
       shipping_paise, total_paise, item_count, shipping_address, cart_id, payment_expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING ${orderRowColumns}`,
    [
      data.id,
      data.orderNumber,
      data.userId,
      data.status,
      data.paymentStatus,
      data.currency,
      data.subtotalPaise,
      data.shippingPaise,
      data.totalPaise,
      data.itemCount,
      data.shippingAddress,
      data.cartId,
      data.paymentExpiresAt,
    ],
  );
  return result.rows[0];
};

const createOrderItem = async (data, client) => {
  const result = await run(
    client,
    `INSERT INTO order_items (
       id, order_id, product_id, product_slug, title, brand, image_key,
       unit_price_paise, quantity, line_total_paise
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING ${itemColumns}`,
    [
      data.id,
      data.orderId,
      data.productId,
      data.productSlug,
      data.title,
      data.brand,
      data.imageKey,
      data.unitPricePaise,
      data.quantity,
      data.lineTotalPaise,
    ],
  );
  return result.rows[0];
};

const createStatusHistory = async (data, client) => {
  const result = await run(
    client,
    `INSERT INTO order_status_history (id, order_id, from_status, to_status, note, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, order_id, from_status, to_status, note, created_at`,
    [
      data.id,
      data.orderId,
      data.fromStatus || null,
      data.toStatus,
      data.note || null,
      data.createdBy,
    ],
  );
  return result.rows[0];
};

const findOrderByIdForUser = async (orderId, userId, client = null, { forUpdate = false } = {}) => {
  const result = await run(
    client,
    `SELECT ${orderColumns}
     FROM orders o
     WHERE o.id = $1 AND o.user_id = $2${forUpdate ? ' FOR UPDATE' : ''}`,
    [orderId, userId],
  );
  return result.rows[0] || null;
};

const findOrderById = async (orderId, client = null, { forUpdate = false } = {}) => {
  const result = await run(
    client,
    `SELECT ${orderColumns}
     FROM orders o
     WHERE o.id = $1${forUpdate ? ' FOR UPDATE' : ''}`,
    [orderId],
  );
  return result.rows[0] || null;
};

const findOrderWithUser = async (orderId, client = null) => {
  const result = await run(
    client,
    `SELECT ${orderColumns},
            u.email AS user_email,
            u.full_name AS user_full_name
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE o.id = $1`,
    [orderId],
  );
  return result.rows[0] || null;
};

const findExpiredPendingOrders = async ({ limit = 20 } = {}, client) => {
  const result = await run(
    client,
    `SELECT ${orderColumns}
     FROM orders o
     WHERE o.status = 'pending_payment'
       AND o.payment_status = 'pending'
       AND o.payment_expires_at IS NOT NULL
       AND o.payment_expires_at < now()
     ORDER BY o.payment_expires_at ASC
     LIMIT $1
     FOR UPDATE SKIP LOCKED`,
    [limit],
  );
  return result.rows;
};

const markOrderPaid = async (orderId, client) => {
  const result = await run(
    client,
    `UPDATE orders
     SET status = CASE WHEN status = 'pending_payment' THEN 'placed' ELSE status END,
         payment_status = 'paid',
         placed_at = CASE WHEN status = 'pending_payment' THEN now() ELSE placed_at END,
         updated_at = now()
     WHERE id = $1
     RETURNING ${orderRowColumns}`,
    [orderId],
  );
  return result.rows[0] || null;
};

const markOrderPendingPayment = async (orderId, { expiresAt }, client) => {
  const result = await run(
    client,
    `UPDATE orders
     SET payment_status = 'pending', payment_expires_at = $2, updated_at = now()
     WHERE id = $1
     RETURNING ${orderRowColumns}`,
    [orderId, expiresAt],
  );
  return result.rows[0] || null;
};

const markOrderCancelled = async (orderId, { paymentStatus = 'failed' } = {}, client) => {
  const result = await run(
    client,
    `UPDATE orders
     SET status = 'cancelled', payment_status = $2, updated_at = now()
     WHERE id = $1 AND status <> 'cancelled'
     RETURNING ${orderRowColumns}`,
    [orderId, paymentStatus],
  );
  return result.rows[0] || null;
};

const markOrderRefunded = async (orderId, client) => {
  const result = await run(
    client,
    `UPDATE orders
     SET status = 'cancelled', payment_status = 'refunded', updated_at = now()
     WHERE id = $1
     RETURNING ${orderRowColumns}`,
    [orderId],
  );
  return result.rows[0] || null;
};

const markOrderPaymentRefunded = async (orderId, client) => {
  const result = await run(
    client,
    `UPDATE orders
     SET payment_status = 'refunded', updated_at = now()
     WHERE id = $1
     RETURNING ${orderRowColumns}`,
    [orderId],
  );
  return result.rows[0] || null;
};

const findOrderItems = async (orderId, client = null) => {
  const result = await run(
    client,
    `SELECT ${itemWithSellerColumns}
     FROM order_items oi
     LEFT JOIN products p ON p.id = oi.product_id
     LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
     WHERE oi.order_id = $1
     ORDER BY oi.created_at ASC, oi.id ASC`,
    [orderId],
  );
  return result.rows;
};

const findStatusHistory = async (orderId, client = null) => {
  const result = await run(
    client,
    `SELECT id, order_id, from_status, to_status, note, created_by, created_at
     FROM order_status_history
     WHERE order_id = $1
     ORDER BY created_at ASC, id ASC`,
    [orderId],
  );
  return result.rows;
};

const findOrdersByUser = async ({ userId, limit, offset }) => {
  const rowsPromise = run(
    null,
    `SELECT ${orderSummaryColumns}
     FROM orders o
     WHERE o.user_id = $1
     ORDER BY o.placed_at DESC, o.id DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );
  const totalPromise = run(null, 'SELECT count(*)::int AS total FROM orders WHERE user_id = $1', [
    userId,
  ]);

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

module.exports = {
  createOrder,
  createOrderItem,
  createStatusHistory,
  findOrderByIdForUser,
  findOrderById,
  findOrderWithUser,
  findExpiredPendingOrders,
  findOrderItems,
  findStatusHistory,
  findOrdersByUser,
  markOrderPaid,
  markOrderPendingPayment,
  markOrderCancelled,
  markOrderRefunded,
  markOrderPaymentRefunded,
};
