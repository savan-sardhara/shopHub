const { query } = require('../../config/db');

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const invalidateActive = async ({ userId, type }, client = null) => {
  await run(
    client,
    `UPDATE auth_action_tokens
     SET consumed_at = now()
     WHERE user_id = $1 AND type = $2 AND consumed_at IS NULL`,
    [userId, type],
  );
};

const create = async ({ id, userId, type, tokenHash, expiresAt }, client = null) => {
  const result = await run(
    client,
    `INSERT INTO auth_action_tokens (id, user_id, type, token_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, type, expires_at, created_at`,
    [id, userId, type, tokenHash, expiresAt],
  );
  return result.rows[0];
};

const consume = async ({ tokenHash, type }, client = null) => {
  const result = await run(
    client,
    `UPDATE auth_action_tokens
     SET consumed_at = now()
     WHERE token_hash = $1
       AND type = $2
       AND consumed_at IS NULL
       AND expires_at > now()
     RETURNING id, user_id, type, expires_at`,
    [tokenHash, type],
  );
  return result.rows[0] || null;
};

const deleteExpired = async (client = null) => {
  const result = await run(
    client,
    `DELETE FROM auth_action_tokens
     WHERE expires_at < now() - interval '7 days'`,
  );
  return result.rowCount;
};

module.exports = { invalidateActive, create, consume, deleteExpired };
