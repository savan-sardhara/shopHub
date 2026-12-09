const { query } = require('../../config/db');

const paymentRowColumns = `
  id,
  order_id,
  provider,
  provider_order_id,
  provider_payment_id,
  amount_paise,
  currency,
  status,
  method,
  failure_code,
  failure_description,
  captured_at,
  expires_at,
  created_at,
  updated_at
`;

const paymentColumns = `
  p.id,
  p.order_id,
  p.provider,
  p.provider_order_id,
  p.provider_payment_id,
  p.amount_paise,
  p.currency,
  p.status,
  p.method,
  p.failure_code,
  p.failure_description,
  p.captured_at,
  p.expires_at,
  p.created_at,
  p.updated_at,
  o.user_id AS order_user_id,
  o.order_number AS order_number,
  o.status AS order_status,
  o.payment_status AS order_payment_status,
  o.total_paise AS order_total_paise
`;

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const createPaymentAttempt = async (data, client) => {
  const result = await run(
    client,
    `INSERT INTO payments (
       id, order_id, provider, provider_order_id, amount_paise, currency, status, expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${paymentRowColumns}`,
    [
      data.id,
      data.orderId,
      data.provider,
      data.providerOrderId,
      data.amountPaise,
      data.currency,
      data.status || 'created',
      data.expiresAt,
    ],
  );
  return result.rows[0];
};

const findByProviderOrderId = async (providerOrderId, client = null, { forUpdate = false } = {}) => {
  const result = await run(
    client,
    `SELECT ${paymentColumns}
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE p.provider_order_id = $1${forUpdate ? ' FOR UPDATE OF p' : ''}`,
    [providerOrderId],
  );
  return result.rows[0] || null;
};

const findByProviderOrderIdForUser = async (providerOrderId, userId) => {
  const result = await run(
    null,
    `SELECT ${paymentColumns}
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE p.provider_order_id = $1 AND o.user_id = $2`,
    [providerOrderId, userId],
  );
  return result.rows[0] || null;
};

const findByPaymentId = async (providerPaymentId, client = null, { forUpdate = false } = {}) => {
  const result = await run(
    client,
    `SELECT ${paymentColumns}
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE p.provider_payment_id = $1${forUpdate ? ' FOR UPDATE OF p' : ''}`,
    [providerPaymentId],
  );
  return result.rows[0] || null;
};

const findLatestByOrderId = async (orderId, client = null) => {
  const result = await run(
    client,
    `SELECT ${paymentColumns}
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE p.order_id = $1
     ORDER BY p.created_at DESC, p.id DESC
     LIMIT 1`,
    [orderId],
  );
  return result.rows[0] || null;
};

const findCapturedByOrderId = async (orderId, client = null, { forUpdate = false } = {}) => {
  const result = await run(
    client,
    `SELECT ${paymentColumns}
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE p.order_id = $1 AND p.status IN ('captured', 'refunded')
     ORDER BY p.captured_at DESC NULLS LAST, p.created_at DESC
     LIMIT 1${forUpdate ? ' FOR UPDATE OF p' : ''}`,
    [orderId],
  );
  return result.rows[0] || null;
};

const markCaptured = async (data, client) => {
  const result = await run(
    client,
    `UPDATE payments
     SET provider_payment_id = $2,
         status = 'captured',
         method = COALESCE($3, method),
         captured_at = COALESCE(captured_at, now()),
         failure_code = NULL,
         failure_description = NULL,
         updated_at = now()
     WHERE id = $1 AND status IN ('created', 'authorized', 'expired')
     RETURNING ${paymentRowColumns}`,
    [data.id, data.providerPaymentId, data.method || null],
  );
  return result.rows[0] || null;
};

const markAuthorized = async (data, client) => {
  const result = await run(
    client,
    `UPDATE payments
     SET provider_payment_id = $2,
         status = 'authorized',
         method = COALESCE($3, method),
         updated_at = now()
     WHERE id = $1 AND status = 'created'
     RETURNING ${paymentRowColumns}`,
    [data.id, data.providerPaymentId, data.method || null],
  );
  return result.rows[0] || null;
};

const markFailed = async (data, client) => {
  const result = await run(
    client,
    `UPDATE payments
     SET provider_payment_id = COALESCE($2, provider_payment_id),
         status = 'failed',
         failure_code = $3,
         failure_description = $4,
         updated_at = now()
     WHERE id = $1 AND status IN ('created', 'authorized')
     RETURNING ${paymentRowColumns}`,
    [data.id, data.providerPaymentId || null, data.failureCode || null, data.failureDescription || null],
  );
  return result.rows[0] || null;
};

const markExpiredForOrder = async (orderId, client) => {
  const result = await run(
    client,
    `UPDATE payments
     SET status = 'expired', updated_at = now()
     WHERE order_id = $1 AND status IN ('created', 'authorized')
     RETURNING id`,
    [orderId],
  );
  return result.rows;
};

const markRefunded = async (paymentId, client) => {
  const result = await run(
    client,
    `UPDATE payments
     SET status = 'refunded', updated_at = now()
     WHERE id = $1 AND status = 'captured'
     RETURNING id`,
    [paymentId],
  );
  return result.rows[0] || null;
};

const createRefund = async (data, client) => {
  const result = await run(
    client,
    `INSERT INTO refunds (
       id, payment_id, provider_refund_id, amount_paise, status, reason, created_by, processed_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, payment_id, provider_refund_id, amount_paise, status, reason, created_at`,
    [
      data.id,
      data.paymentId,
      data.providerRefundId,
      data.amountPaise,
      data.status || 'pending',
      data.reason || null,
      data.createdBy || null,
      data.processedAt || null,
    ],
  );
  return result.rows[0];
};

const insertWebhookEvent = async ({ id, eventId, eventType, payload }, client) => {
  const result = await run(
    client,
    `INSERT INTO payment_webhook_events (id, event_id, event_type, payload)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (event_id) DO NOTHING
     RETURNING id`,
    [id, eventId, eventType, payload],
  );
  return result.rows[0] || null;
};

const markWebhookProcessed = async (id, client) => {
  await run(
    client,
    'UPDATE payment_webhook_events SET processed_at = now() WHERE id = $1',
    [id],
  );
};

module.exports = {
  createPaymentAttempt,
  findByProviderOrderId,
  findByProviderOrderIdForUser,
  findByPaymentId,
  findLatestByOrderId,
  findCapturedByOrderId,
  markCaptured,
  markAuthorized,
  markFailed,
  markExpiredForOrder,
  markRefunded,
  createRefund,
  insertWebhookEvent,
  markWebhookProcessed,
};
