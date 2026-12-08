const { Pool } = require('pg');
const config = require('./env');

const poolConfig = config.db.url
  ? { connectionString: config.db.url }
  : {
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.database,
    };

const pool = new Pool(poolConfig);

pool.on('error', (error) => {
  console.error('Unexpected database pool error', error);
});

const query = (text, params) => pool.query(text, params);

const withTransaction = async (handler) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await handler(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const ping = async () => {
  await query('SELECT 1');
};

module.exports = { pool, query, withTransaction, ping };
