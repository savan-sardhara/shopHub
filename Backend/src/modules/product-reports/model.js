const { query } = require('../../config/db');

const reportColumns = `
  pr.id,
  pr.product_id,
  pr.reporter_user_id,
  pr.seller_id,
  pr.reason,
  pr.details,
  pr.status,
  pr.admin_note,
  pr.resolved_at,
  pr.created_at,
  pr.updated_at,
  p.title AS product_title,
  p.slug AS product_slug,
  p.status AS product_status,
  (
    SELECT pi.storage_key
    FROM product_images pi
    WHERE pi.product_id = p.id
    ORDER BY pi.position ASC, pi.created_at ASC
    LIMIT 1
  ) AS product_image_key,
  sp.store_name AS seller_store_name,
  sp.store_slug AS seller_store_slug,
  reporter.full_name AS reporter_name,
  reporter.email AS reporter_email
`;

const create = async (data) => {
  const result = await query(
    `INSERT INTO product_reports (
       id, product_id, reporter_user_id, seller_id, reason, details
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [data.id, data.productId, data.reporterUserId, data.sellerId, data.reason, data.details],
  );
  return findById(result.rows[0].id);
};

const findById = async (id) => {
  const result = await query(
    `SELECT ${reportColumns}
     FROM product_reports pr
     JOIN products p ON p.id = pr.product_id
     LEFT JOIN seller_profiles sp ON sp.id = pr.seller_id
     JOIN users reporter ON reporter.id = pr.reporter_user_id
     WHERE pr.id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

const buildListQuery = ({ sellerId, status }) => {
  const params = [];
  const clauses = [];

  if (sellerId) {
    params.push(sellerId);
    clauses.push(`pr.seller_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    clauses.push(`pr.status = $${params.length}`);
  }

  return {
    params,
    where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
  };
};

const list = async ({ sellerId, status, limit, offset }) => {
  const { params, where } = buildListQuery({ sellerId, status });
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const [rowsResult, totalResult] = await Promise.all([
    query(
      `SELECT ${reportColumns}
       FROM product_reports pr
       JOIN products p ON p.id = pr.product_id
       LEFT JOIN seller_profiles sp ON sp.id = pr.seller_id
       JOIN users reporter ON reporter.id = pr.reporter_user_id
       ${where}
       ORDER BY pr.created_at DESC, pr.id DESC
       LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      [...params, limit, offset],
    ),
    query(
      `SELECT count(*)::int AS total
       FROM product_reports pr
       ${where}`,
      params,
    ),
  ]);

  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const updateStatus = async (id, { status, adminNote }) => {
  const result =
    status === undefined
      ? await query(
          `UPDATE product_reports
           SET admin_note = COALESCE($2, admin_note),
               updated_at = now()
           WHERE id = $1
           RETURNING id`,
          [id, adminNote ?? null],
        )
      : await query(
          `UPDATE product_reports
           SET status = $2::text,
               admin_note = COALESCE($3, admin_note),
               resolved_at = CASE
                 WHEN $2::text IN ('resolved', 'dismissed') THEN now()
                 ELSE NULL
               END,
               updated_at = now()
           WHERE id = $1
           RETURNING id`,
          [id, status, adminNote ?? null],
        );
  return result.rows[0] ? findById(id) : null;
};

module.exports = { create, findById, list, updateStatus };
