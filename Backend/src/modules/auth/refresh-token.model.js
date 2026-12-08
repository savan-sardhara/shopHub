const { query } = require('../../config/db');

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const create = async (data, client = null) => {
  await run(
    client,
    `INSERT INTO refresh_tokens (
       id, user_id, token_hash, user_agent, ip_address, expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [data.id, data.userId, data.tokenHash, data.userAgent, data.ipAddress, data.expiresAt],
  );
};

const claimForRotation = async ({ id, userId, tokenHash }, client = null) => {
  const result = await run(
    client,
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE id = $1 AND user_id = $2 AND token_hash = $3
       AND revoked_at IS NULL AND expires_at > now()
     RETURNING id, user_id, expires_at`,
    [id, userId, tokenHash],
  );
  return result.rows[0] || null;
};

const revoke = async ({ id, userId, tokenHash }, client = null) => {
  const result = await run(
    client,
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE id = $1 AND user_id = $2 AND token_hash = $3 AND revoked_at IS NULL
     RETURNING id`,
    [id, userId, tokenHash],
  );
  return result.rows[0] || null;
};

const revokeAllForUser = async (userId, client = null) => {
  await run(
    client,
    'UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
    [userId],
  );
};

module.exports = { create, claimForRotation, revoke, revokeAllForUser };
