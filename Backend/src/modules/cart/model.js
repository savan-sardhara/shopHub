const { query } = require('../../config/db');

const cartColumns = `
  id,
  user_id,
  guest_token_hash,
  expires_at,
  created_at,
  updated_at
`;

const itemColumns = `
  ci.id,
  ci.cart_id,
  ci.product_id,
  ci.quantity,
  ci.created_at,
  ci.updated_at,
  p.slug AS product_slug,
  p.title AS product_title,
  p.brand AS product_brand,
  p.price_paise,
  p.currency,
  p.stock_quantity,
  p.status AS product_status,
  (
    SELECT pi.storage_key
    FROM product_images pi
    WHERE pi.product_id = p.id
    ORDER BY pi.position ASC, pi.created_at ASC
    LIMIT 1
  ) AS primary_image_key
`;

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const findUserCart = async (userId, client = null, { forUpdate = false } = {}) => {
  const result = await run(
    client,
    `SELECT ${cartColumns} FROM carts WHERE user_id = $1${forUpdate ? ' FOR UPDATE' : ''}`,
    [userId],
  );
  return result.rows[0] || null;
};

const findCartById = async (id, client = null, { forUpdate = false } = {}) => {
  const result = await run(
    client,
    `SELECT ${cartColumns} FROM carts WHERE id = $1${forUpdate ? ' FOR UPDATE' : ''}`,
    [id],
  );
  return result.rows[0] || null;
};

const findGuestCart = async (guestTokenHash, client = null, { forUpdate = false } = {}) => {
  const result = await run(
    client,
    `SELECT ${cartColumns}
     FROM carts
     WHERE guest_token_hash = $1
       AND (expires_at IS NULL OR expires_at > now())
     ${forUpdate ? 'FOR UPDATE' : ''}`,
    [guestTokenHash],
  );
  return result.rows[0] || null;
};

const createCart = async ({ id, userId = null, guestTokenHash = null, expiresAt = null }, client) => {
  const result = await run(
    client,
    `INSERT INTO carts (id, user_id, guest_token_hash, expires_at)
     VALUES ($1, $2, $3, $4)
     RETURNING ${cartColumns}`,
    [id, userId, guestTokenHash, expiresAt],
  );
  return result.rows[0];
};

const touchCart = async (id, { expiresAt = null } = {}, client = null) => {
  const result = await run(
    client,
    `UPDATE carts
     SET updated_at = now(),
         expires_at = COALESCE($2, expires_at)
     WHERE id = $1
     RETURNING ${cartColumns}`,
    [id, expiresAt],
  );
  return result.rows[0] || null;
};

const deleteCart = async (id, client = null) => {
  const result = await run(client, 'DELETE FROM carts WHERE id = $1 RETURNING id', [id]);
  return result.rows[0] || null;
};

const findCartItems = async (cartId, client = null) => {
  const result = await run(
    client,
    `SELECT ${itemColumns}
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.cart_id = $1
     ORDER BY ci.created_at ASC, ci.id ASC`,
    [cartId],
  );
  return result.rows;
};

const findCartItemById = async (cartId, itemId, client = null) => {
  const result = await run(
    client,
    `SELECT ${itemColumns}
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.cart_id = $1 AND ci.id = $2`,
    [cartId, itemId],
  );
  return result.rows[0] || null;
};

const findCartItemByProduct = async (cartId, productId, client = null) => {
  const result = await run(
    client,
    `SELECT ${itemColumns}
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.cart_id = $1 AND ci.product_id = $2`,
    [cartId, productId],
  );
  return result.rows[0] || null;
};

const countCartItems = async (cartId, client = null) => {
  const result = await run(
    client,
    'SELECT count(*)::int AS count FROM cart_items WHERE cart_id = $1',
    [cartId],
  );
  return result.rows[0].count;
};

const insertCartItem = async ({ id, cartId, productId, quantity }, client = null) => {
  const result = await run(
    client,
    `INSERT INTO cart_items (id, cart_id, product_id, quantity)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [id, cartId, productId, quantity],
  );
  return result.rows[0];
};

const upsertCartItem = async ({ id, cartId, productId, quantity }, client = null) => {
  const result = await run(
    client,
    `INSERT INTO cart_items (id, cart_id, product_id, quantity)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (cart_id, product_id)
     DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = now()
     RETURNING id`,
    [id, cartId, productId, quantity],
  );
  return result.rows[0];
};

const addCartItemQuantity = async ({ id, cartId, productId, quantity }, client = null) => {
  const result = await run(
    client,
    `INSERT INTO cart_items (id, cart_id, product_id, quantity)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (cart_id, product_id)
     DO UPDATE SET quantity = LEAST(cart_items.quantity + EXCLUDED.quantity, 10), updated_at = now()
     RETURNING id`,
    [id, cartId, productId, quantity],
  );
  return result.rows[0];
};

const updateCartItemQuantity = async ({ cartId, itemId, quantity }, client = null) => {
  const result = await run(
    client,
    `UPDATE cart_items
     SET quantity = $3, updated_at = now()
     WHERE cart_id = $1 AND id = $2
     RETURNING id`,
    [cartId, itemId, quantity],
  );
  return result.rows[0] || null;
};

const deleteCartItem = async (cartId, itemId, client = null) => {
  const result = await run(
    client,
    'DELETE FROM cart_items WHERE cart_id = $1 AND id = $2 RETURNING id',
    [cartId, itemId],
  );
  return result.rows[0] || null;
};

const deleteCartItems = async (cartId, itemIds, client = null) => {
  const result = await run(
    client,
    'DELETE FROM cart_items WHERE cart_id = $1 AND id = ANY($2::uuid[]) RETURNING id',
    [cartId, itemIds],
  );
  return result.rows;
};

const clearCartItems = async (cartId, client = null) => {
  await run(client, 'DELETE FROM cart_items WHERE cart_id = $1', [cartId]);
};

module.exports = {
  findUserCart,
  findCartById,
  findGuestCart,
  createCart,
  touchCart,
  deleteCart,
  findCartItems,
  findCartItemById,
  findCartItemByProduct,
  countCartItems,
  insertCartItem,
  upsertCartItem,
  addCartItemQuantity,
  updateCartItemQuantity,
  deleteCartItem,
  deleteCartItems,
  clearCartItems,
};
