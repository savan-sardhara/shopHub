const { query } = require('../../config/db');

const userColumns = `
  id,
  email,
  password_hash,
  full_name,
  phone,
  role,
  status,
  email_verified_at,
  last_login_at,
  created_at,
  updated_at
`;

const addressColumns = `
  id,
  user_id,
  label,
  full_name,
  phone,
  line1,
  line2,
  city,
  state,
  postal_code,
  country,
  is_default,
  created_at,
  updated_at
`;

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const findUserById = async (id, client = null) => {
  const result = await run(client, `SELECT ${userColumns} FROM users WHERE id = $1`, [id]);
  return result.rows[0] || null;
};

const findUserByEmail = async (email, client = null) => {
  const result = await run(client, `SELECT ${userColumns} FROM users WHERE email = $1`, [email]);
  return result.rows[0] || null;
};

const createUser = async (
  {
    id,
    email,
    passwordHash,
    fullName,
    phone = null,
    role = 'customer',
    status = 'active',
    emailVerifiedAt = null,
  },
  client = null,
) => {
  const result = await run(
    client,
    `INSERT INTO users (
       id, email, password_hash, full_name, phone, role, status, email_verified_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${userColumns}`,
    [id, email, passwordHash, fullName, phone, role, status, emailVerifiedAt],
  );
  return result.rows[0];
};

const updateUser = async (id, fields, client = null) => {
  const columnMap = {
    fullName: 'full_name',
    email: 'email',
    phone: 'phone',
    role: 'role',
    status: 'status',
  };
  const entries = Object.entries(fields).filter(
    ([key, value]) => columnMap[key] && value !== undefined,
  );

  if (entries.length === 0) {
    return findUserById(id, client);
  }

  const params = [id];
  const sets = entries.map(([key, value]) => {
    params.push(value);
    return `${columnMap[key]} = $${params.length}`;
  });

  const result = await run(
    client,
    `UPDATE users SET ${sets.join(', ')}, updated_at = now()
     WHERE id = $1
     RETURNING ${userColumns}`,
    params,
  );
  return result.rows[0] || null;
};

const markEmailVerified = async (id, client = null) => {
  const result = await run(
    client,
    `UPDATE users
     SET email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
     WHERE id = $1
     RETURNING ${userColumns}`,
    [id],
  );
  return result.rows[0] || null;
};

const updatePassword = async (id, passwordHash, client = null) => {
  const result = await run(
    client,
    `UPDATE users SET password_hash = $2, updated_at = now()
     WHERE id = $1
     RETURNING ${userColumns}`,
    [id, passwordHash],
  );
  return result.rows[0] || null;
};

const touchLastLogin = async (id, client = null) => {
  await run(client, 'UPDATE users SET last_login_at = now(), updated_at = now() WHERE id = $1', [
    id,
  ]);
};

const findAddresses = async (userId, client = null) => {
  const result = await run(
    client,
    `SELECT ${addressColumns} FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, created_at DESC`,
    [userId],
  );
  return result.rows;
};

const findAddressById = async (id, userId, client = null) => {
  const result = await run(
    client,
    `SELECT ${addressColumns} FROM addresses WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );
  return result.rows[0] || null;
};

const countAddresses = async (userId, client = null) => {
  const result = await run(
    client,
    'SELECT count(*)::int AS count FROM addresses WHERE user_id = $1',
    [userId],
  );
  return result.rows[0].count;
};

const createAddress = async (data, client = null) => {
  const result = await run(
    client,
    `INSERT INTO addresses (
       id, user_id, label, full_name, phone, line1, line2, city, state, postal_code,
       country, is_default
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING ${addressColumns}`,
    [
      data.id,
      data.userId,
      data.label,
      data.fullName,
      data.phone,
      data.line1,
      data.line2,
      data.city,
      data.state,
      data.postalCode,
      data.country,
      data.isDefault,
    ],
  );
  return result.rows[0];
};

const updateAddress = async (id, userId, fields, client = null) => {
  const columnMap = {
    label: 'label',
    fullName: 'full_name',
    phone: 'phone',
    line1: 'line1',
    line2: 'line2',
    city: 'city',
    state: 'state',
    postalCode: 'postal_code',
    country: 'country',
    isDefault: 'is_default',
  };
  const entries = Object.entries(fields).filter(
    ([key, value]) => columnMap[key] && value !== undefined,
  );

  if (entries.length === 0) {
    return findAddressById(id, userId, client);
  }

  const params = [id, userId];
  const sets = entries.map(([key, value]) => {
    params.push(value);
    return `${columnMap[key]} = $${params.length}`;
  });

  const result = await run(
    client,
    `UPDATE addresses SET ${sets.join(', ')}, updated_at = now()
     WHERE id = $1 AND user_id = $2
     RETURNING ${addressColumns}`,
    params,
  );
  return result.rows[0] || null;
};

const deleteAddress = async (id, userId, client = null) => {
  const result = await run(
    client,
    'DELETE FROM addresses WHERE id = $1 AND user_id = $2 RETURNING id',
    [id, userId],
  );
  return result.rows[0] || null;
};

const clearDefaultAddress = async (userId, exceptId = null, client = null) => {
  if (exceptId) {
    await run(
      client,
      'UPDATE addresses SET is_default = false, updated_at = now() WHERE user_id = $1 AND id <> $2',
      [userId, exceptId],
    );
    return;
  }
  await run(
    client,
    'UPDATE addresses SET is_default = false, updated_at = now() WHERE user_id = $1',
    [userId],
  );
};

module.exports = {
  findUserById,
  findUserByEmail,
  createUser,
  updateUser,
  markEmailVerified,
  updatePassword,
  touchLastLogin,
  findAddresses,
  findAddressById,
  countAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  clearDefaultAddress,
};
