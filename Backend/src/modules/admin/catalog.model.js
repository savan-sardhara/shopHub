const { query } = require('../../config/db');

const categoryColumns = `
  c.id,
  c.parent_id,
  c.name,
  c.slug,
  c.description,
  c.image_key,
  c.position,
  c.is_active,
  c.created_at,
  c.updated_at,
  (
    SELECT count(*)::int
    FROM products p
    WHERE p.category_id = c.id
  ) AS product_count
`;

const productColumns = `
  p.id,
  p.slug,
  p.title,
  p.brand,
  p.price_paise,
  p.compare_at_price_paise,
  p.currency,
  p.stock_quantity,
  p.status,
  p.is_featured,
  p.created_at,
  p.updated_at,
  c.id AS category_id,
  c.name AS category_name,
  c.slug AS category_slug,
  sp.store_name AS seller_store_name,
  (
    SELECT pi.storage_key
    FROM product_images pi
    WHERE pi.product_id = p.id
    ORDER BY pi.position ASC, pi.created_at ASC
    LIMIT 1
  ) AS primary_image_key
`;

const listCategories = async () => {
  const result = await query(
    `SELECT ${categoryColumns}
     FROM categories c
     ORDER BY c.position ASC, c.name ASC`,
  );
  return result.rows;
};

const findCategoryById = async (id) => {
  const result = await query(`SELECT ${categoryColumns} FROM categories c WHERE c.id = $1`, [id]);
  return result.rows[0] || null;
};

const findCategoryBySlug = async (slug) => {
  const result = await query('SELECT id, slug FROM categories WHERE slug = $1', [slug]);
  return result.rows[0] || null;
};

const createCategory = async (data) => {
  const result = await query(
    `INSERT INTO categories (
       id, name, slug, description, image_key, position, is_active
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [data.id, data.name, data.slug, data.description, data.imageKey, data.position, data.isActive],
  );
  return findCategoryById(result.rows[0].id);
};

const updateCategory = async (id, fields) => {
  const columnMap = {
    name: 'name',
    slug: 'slug',
    description: 'description',
    imageKey: 'image_key',
    position: 'position',
    isActive: 'is_active',
  };
  const entries = Object.entries(fields).filter(([key]) => columnMap[key]);
  if (!entries.length) {
    return findCategoryById(id);
  }

  const params = [id];
  const assignments = entries.map(([key, value]) => {
    params.push(value);
    return `${columnMap[key]} = $${params.length}`;
  });
  assignments.push('updated_at = now()');

  const result = await query(
    `UPDATE categories SET ${assignments.join(', ')} WHERE id = $1 RETURNING id`,
    params,
  );
  return result.rows[0] ? findCategoryById(id) : null;
};

const buildProductFilters = (filters) => {
  const params = [];
  const clauses = [];

  if (filters.q) {
    params.push(`%${filters.q}%`);
    clauses.push(
      `(p.title ILIKE $${params.length} OR p.brand ILIKE $${params.length} OR p.slug ILIKE $${params.length})`,
    );
  }
  if (filters.status) {
    params.push(filters.status);
    clauses.push(`p.status = $${params.length}`);
  }
  if (filters.categoryId) {
    params.push(filters.categoryId);
    clauses.push(`p.category_id = $${params.length}`);
  }
  if (filters.sellerId) {
    params.push(filters.sellerId);
    clauses.push(`p.seller_id = $${params.length}`);
  }
  if (filters.featured !== undefined) {
    params.push(filters.featured);
    clauses.push(`p.is_featured = $${params.length}`);
  }

  return {
    where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  };
};

const listProducts = async (filters) => {
  const { where, params } = buildProductFilters(filters);
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const [rowsResult, totalResult] = await Promise.all([
    query(
      `SELECT ${productColumns}
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
       ${where}
       ORDER BY p.is_featured DESC, p.updated_at DESC, p.created_at DESC
       LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      [...params, filters.limit, filters.offset],
    ),
    query(
      `SELECT count(*)::int AS total
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ${where}`,
      params,
    ),
  ]);

  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const getSellerProductStats = async (sellerId) => {
  const result = await query(
    `SELECT
       count(*)::int AS total,
       count(*) FILTER (WHERE status = 'active')::int AS active,
       count(*) FILTER (WHERE status = 'draft')::int AS draft,
       count(*) FILTER (WHERE status = 'archived')::int AS archived,
       COALESCE(sum(stock_quantity), 0)::int AS units
     FROM products
     WHERE seller_id = $1`,
    [sellerId],
  );
  return result.rows[0];
};

const findProductById = async (id) => {
  const result = await query(
    `SELECT ${productColumns}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN seller_profiles sp ON sp.id = p.seller_id
     WHERE p.id = $1`,
    [id],
  );
  return result.rows[0] || null;
};

const archiveProduct = async (id) => {
  const result = await query(
    `UPDATE products
     SET status = 'archived', is_featured = false, updated_at = now()
     WHERE id = $1 AND status <> 'archived'
     RETURNING id`,
    [id],
  );
  if (result.rows[0]) {
    return findProductById(id);
  }
  const existing = await findProductById(id);
  return existing ? { archived: true, ...existing } : null;
};

const setProductFeatured = async (id, isFeatured) => {
  const result = await query(
    `UPDATE products
     SET is_featured = $2, updated_at = now()
     WHERE id = $1 AND ($2 = false OR status = 'active')
     RETURNING id`,
    [id, isFeatured],
  );
  if (result.rows[0]) {
    return findProductById(id);
  }
  const existing = await findProductById(id);
  return existing ? { blocked: true } : null;
};

module.exports = {
  listCategories,
  findCategoryById,
  findCategoryBySlug,
  createCategory,
  updateCategory,
  listProducts,
  getSellerProductStats,
  findProductById,
  archiveProduct,
  setProductFeatured,
};
