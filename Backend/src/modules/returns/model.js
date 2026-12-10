const { query } = require('../../config/db');

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const returnColumns = `
  r.id,
  r.return_number,
  r.order_id,
  r.order_item_id,
  r.user_id,
  r.seller_id,
  r.product_id,
  r.quantity,
  r.reason,
  r.comment,
  r.status,
  r.resolution_note,
  r.refund_amount_paise,
  r.refund_id,
  r.reviewed_at,
  r.refunded_at,
  r.created_at,
  r.updated_at,
  oi.title AS product_title,
  oi.product_slug,
  oi.image_key,
  oi.unit_price_paise,
  oi.quantity AS ordered_quantity,
  o.order_number,
  o.status AS order_status,
  o.payment_status AS order_payment_status,
  u.full_name AS customer_name,
  u.email AS customer_email,
  sp.store_name AS seller_store_name
`;

const returnJoins = `
  FROM return_requests r
  JOIN orders o ON o.id = r.order_id
  JOIN order_items oi ON oi.id = r.order_item_id
  JOIN users u ON u.id = r.user_id
  LEFT JOIN seller_profiles sp ON sp.id = r.seller_id
`;

const findOrderItemForReturn = async ({ orderId, orderItemId, userId }, client) => {
  const result = await run(
    client,
    `SELECT oi.id AS order_item_id,
            oi.product_id,
            oi.unit_price_paise,
            oi.quantity,
            o.status,
            p.seller_id,
            sp.return_window_days,
            (
              SELECT osh.created_at
              FROM order_status_history osh
              WHERE osh.order_id = o.id AND osh.to_status = 'delivered'
              ORDER BY osh.created_at DESC, osh.id DESC
              LIMIT 1
            ) AS delivered_at
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN products p ON p.id = oi.product_id
     LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
     WHERE o.id = $1 AND oi.id = $2 AND o.user_id = $3
     FOR UPDATE OF o`,
    [orderId, orderItemId, userId],
  );
  return result.rows[0] || null;
};

const findExistingReturnForItem = async (orderItemId, client = null) => {
  const result = await run(
    client,
    `SELECT id, return_number, status
     FROM return_requests
     WHERE order_item_id = $1`,
    [orderItemId],
  );
  return result.rows[0] || null;
};

const createReturn = async (data, client) => {
  const result = await run(
    client,
    `INSERT INTO return_requests (
       id, return_number, order_id, order_item_id, user_id, seller_id, product_id,
       quantity, reason, comment, refund_amount_paise
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      data.id,
      data.returnNumber,
      data.orderId,
      data.orderItemId,
      data.userId,
      data.sellerId,
      data.productId,
      data.quantity,
      data.reason,
      data.comment || null,
      data.refundAmountPaise,
    ],
  );
  return result.rows[0];
};

const findReturnById = async (returnId, client = null) => {
  const result = await run(
    client,
    `SELECT ${returnColumns}
     ${returnJoins}
     WHERE r.id = $1`,
    [returnId],
  );
  return result.rows[0] || null;
};

const findOrderReturns = async (orderId, userId) => {
  const result = await query(
    `SELECT ${returnColumns}
     ${returnJoins}
     WHERE r.order_id = $1 AND r.user_id = $2
     ORDER BY r.created_at DESC, r.id DESC`,
    [orderId, userId],
  );
  return result.rows;
};

const buildReturnFilters = ({ sellerId, status, q }) => {
  const params = [];
  const clauses = [];

  if (sellerId) {
    params.push(sellerId);
    clauses.push(`r.seller_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    clauses.push(`r.status = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    const index = params.length;
    clauses.push(
      `(r.return_number ILIKE $${index} OR o.order_number ILIKE $${index} OR oi.title ILIKE $${index} OR u.full_name ILIKE $${index} OR u.email ILIKE $${index})`,
    );
  }

  return { params, where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '' };
};

const listReturns = async ({ sellerId, status, q, limit, offset }) => {
  const { params, where } = buildReturnFilters({ sellerId, status, q });
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = run(
    null,
    `SELECT ${returnColumns}
     ${returnJoins}
     ${where}
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, limit, offset],
  );

  const totalPromise = run(
    null,
    `SELECT count(*)::int AS total
     ${returnJoins}
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const findReturnForUpdate = async ({ returnId, sellerId = null }, client) => {
  const params = [returnId];
  let sellerClause = '';
  if (sellerId) {
    params.push(sellerId);
    sellerClause = 'AND r.seller_id = $2';
  }

  const result = await run(
    client,
    `SELECT ${returnColumns}
     ${returnJoins}
     WHERE r.id = $1 ${sellerClause}
     FOR UPDATE OF r`,
    params,
  );
  return result.rows[0] || null;
};

const updateReturnStatus = async ({ returnId, status, resolutionNote }, client) => {
  const result = await run(
    client,
    `UPDATE return_requests
     SET status = $2, resolution_note = $3, reviewed_at = now(), updated_at = now()
     WHERE id = $1
     RETURNING id`,
    [returnId, status, resolutionNote || null],
  );
  return result.rows[0] || null;
};

const attachRefund = async ({ returnId, refundId }, client) => {
  const result = await run(
    client,
    `UPDATE return_requests
     SET status = 'refunded', refund_id = $2, reviewed_at = COALESCE(reviewed_at, now()),
         refunded_at = now(), updated_at = now()
     WHERE id = $1
     RETURNING id`,
    [returnId, refundId],
  );
  return result.rows[0] || null;
};

const sumRefundedForPayment = async (paymentId, client = null) => {
  const result = await run(
    client,
    `SELECT COALESCE(sum(amount_paise), 0)::int AS refunded_paise
     FROM refunds
     WHERE payment_id = $1`,
    [paymentId],
  );
  return Number(result.rows[0]?.refunded_paise || 0);
};

module.exports = {
  findOrderItemForReturn,
  findExistingReturnForItem,
  createReturn,
  findReturnById,
  findOrderReturns,
  listReturns,
  findReturnForUpdate,
  updateReturnStatus,
  attachRefund,
  sumRefundedForPayment,
};
