const { query } = require('../../config/db');

const columns = 'id, name, description, created_at, updated_at';

const findAll = async () => {
  const result = await query(`SELECT ${columns} FROM examples ORDER BY id ASC`);
  return result.rows;
};

const findById = async (id) => {
  const result = await query(`SELECT ${columns} FROM examples WHERE id = $1`, [id]);
  return result.rows[0] || null;
};

const create = async ({ name, description }) => {
  const result = await query(
    `INSERT INTO examples (name, description)
     VALUES ($1, $2)
     RETURNING ${columns}`,
    [name, description ?? null],
  );
  return result.rows[0];
};

const update = async (id, { name, description }) => {
  const result = await query(
    `UPDATE examples
     SET name = $1, description = $2, updated_at = now()
     WHERE id = $3
     RETURNING ${columns}`,
    [name, description ?? null, id],
  );
  return result.rows[0] || null;
};

const remove = async (id) => {
  const result = await query('DELETE FROM examples WHERE id = $1', [id]);
  return result.rowCount > 0;
};

module.exports = { findAll, findById, create, update, remove };
