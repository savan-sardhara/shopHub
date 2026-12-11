const { query } = require('../../config/db');

const profileColumns = `
  sp.id,
  sp.user_id,
  sp.store_name,
  sp.store_slug,
  sp.description,
  sp.status,
  sp.rejection_reason,
  sp.admin_note,
  sp.admin_note_at,
  sp.support_email,
  sp.support_phone,
  sp.order_processing_days,
  sp.return_window_days,
  sp.shipping_policy,
  sp.return_policy,
  sp.notify_new_orders,
  sp.notify_low_stock,
  sp.approved_at,
  sp.created_at,
  sp.updated_at,
  u.email AS user_email,
  u.full_name AS user_full_name,
  u.status AS user_status
`;

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const findByUserId = async (userId, client = null) => {
  const result = await run(
    client,
    `SELECT ${profileColumns}
     FROM seller_profiles sp
     JOIN users u ON u.id = sp.user_id
     WHERE sp.user_id = $1`,
    [userId],
  );
  return result.rows[0] || null;
};

const findById = async (id, client = null) => {
  const result = await run(
    client,
    `SELECT ${profileColumns}
     FROM seller_profiles sp
     JOIN users u ON u.id = sp.user_id
     WHERE sp.id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

const findBySlug = async (slug, client = null) => {
  const result = await run(
    client,
    `SELECT ${profileColumns}
     FROM seller_profiles sp
     JOIN users u ON u.id = sp.user_id
     WHERE sp.store_slug = $1`,
    [slug],
  );
  return result.rows[0] || null;
};

const createProfile = async (data, client = null) => {
  const result = await run(
    client,
    `INSERT INTO seller_profiles (id, user_id, store_name, store_slug, description, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [data.id, data.userId, data.storeName, data.storeSlug, data.description, data.status],
  );
  return findById(result.rows[0].id, client);
};

const updateProfile = async (userId, fields, client = null) => {
  const columnMap = {
    storeName: 'store_name',
    description: 'description',
    supportEmail: 'support_email',
    supportPhone: 'support_phone',
    orderProcessingDays: 'order_processing_days',
    returnWindowDays: 'return_window_days',
    shippingPolicy: 'shipping_policy',
    returnPolicy: 'return_policy',
    notifyNewOrders: 'notify_new_orders',
    notifyLowStock: 'notify_low_stock',
  };
  const entries = Object.entries(fields).filter(
    ([key, value]) => columnMap[key] && value !== undefined,
  );

  if (entries.length === 0) {
    return findByUserId(userId, client);
  }

  const params = [userId];
  const sets = entries.map(([key, value]) => {
    params.push(value);
    return `${columnMap[key]} = $${params.length}`;
  });

  const result = await run(
    client,
    `UPDATE seller_profiles SET ${sets.join(', ')}, updated_at = now()
     WHERE user_id = $1
     RETURNING id`,
    params,
  );
  return result.rows[0] ? findById(result.rows[0].id, client) : null;
};

const setStatus = async (id, fields, client = null) => {
  const result = await run(
    client,
    `UPDATE seller_profiles
     SET status = $2, rejection_reason = $3, approved_at = $4, updated_at = now()
     WHERE id = $1
     RETURNING id`,
    [id, fields.status, fields.rejectionReason ?? null, fields.approvedAt ?? null],
  );
  return result.rows[0] ? findById(result.rows[0].id, client) : null;
};

const setAdminNote = async (id, note, adminId, client = null) => {
  const result = await run(
    client,
    `UPDATE seller_profiles
     SET admin_note = $2, admin_note_at = $3, admin_note_by = $4, updated_at = now()
     WHERE id = $1
     RETURNING id`,
    [id, note, note ? new Date() : null, note ? adminId : null],
  );
  return result.rows[0] ? findById(result.rows[0].id, client) : null;
};

const listProfiles = async (filters, client = null) => {
  const params = [];
  const clauses = [];

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`sp.status = $${params.length}`);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = run(
    client,
    `SELECT ${profileColumns}
     FROM seller_profiles sp
     JOIN users u ON u.id = sp.user_id
     ${where}
     ORDER BY sp.created_at DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, filters.limit, filters.offset],
  );

  const totalPromise = run(
    client,
    `SELECT count(*)::int AS total
     FROM seller_profiles sp
     JOIN users u ON u.id = sp.user_id
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

module.exports = {
  findByUserId,
  findById,
  findBySlug,
  createProfile,
  updateProfile,
  setStatus,
  setAdminNote,
  listProfiles,
};
