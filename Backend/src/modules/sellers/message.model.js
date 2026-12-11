const { query } = require('../../config/db');

const messageColumns = `
  sm.id,
  sm.seller_id,
  sm.sender_id,
  sm.sender_role,
  sm.body,
  sm.created_at,
  u.full_name AS sender_name,
  u.email AS sender_email
`;

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const listBySellerId = async (sellerId, client = null) => {
  const result = await run(
    client,
    `SELECT ${messageColumns}
     FROM seller_messages sm
     LEFT JOIN users u ON u.id = sm.sender_id
     WHERE sm.seller_id = $1
     ORDER BY sm.created_at ASC, sm.id ASC`,
    [sellerId],
  );
  return result.rows;
};

const findById = async (id, client = null) => {
  const result = await run(
    client,
    `SELECT ${messageColumns}
     FROM seller_messages sm
     LEFT JOIN users u ON u.id = sm.sender_id
     WHERE sm.id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

const createMessage = async ({ id, sellerId, senderId, senderRole, body }, client = null) => {
  const result = await run(
    client,
    `INSERT INTO seller_messages (id, seller_id, sender_id, sender_role, body)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [id, sellerId, senderId, senderRole, body],
  );
  return findById(result.rows[0].id, client);
};

module.exports = { listBySellerId, findById, createMessage };
