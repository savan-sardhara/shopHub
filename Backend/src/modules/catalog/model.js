const { query } = require("../../config/db");

const run = (client, text, params) =>
  client ? client.query(text, params) : query(text, params);

const categoryColumns = `
  c.id,
  c.parent_id,
  c.name,
  c.slug,
  c.description,
  c.image_key,
  c.image_url,
  c.position,
  (
    SELECT count(*)::int
    FROM products p
    WHERE p.category_id = c.id AND p.status = 'active'
  ) AS product_count
`;

const productSummaryColumns = `
  p.id,
  p.slug,
  p.title,
  p.brand,
  p.price_paise,
  p.compare_at_price_paise,
  p.currency,
  p.stock_quantity,
  p.status AS product_status,
  p.is_featured,
  p.attributes,
  p.created_at,
  c.id AS category_id,
  c.name AS category_name,
  c.slug AS category_slug,
  (
    SELECT pi.storage_key
    FROM product_images pi
    WHERE pi.product_id = p.id
    ORDER BY pi.position ASC, pi.created_at ASC
    LIMIT 1
  ) AS primary_image_key,
  (
    SELECT COALESCE(round(avg(pr.rating)::numeric, 1), 0)::float
    FROM product_reviews pr
    WHERE pr.product_id = p.id AND pr.status = 'published'
  ) AS rating_average,
  (
    SELECT count(*)::int
    FROM product_reviews pr
    WHERE pr.product_id = p.id AND pr.status = 'published'
  ) AS review_count
`;

const productDetailColumns = `
  ${productSummaryColumns},
  p.description,
  p.category_id AS category_ref_id
`;

const sortClauses = {
  featured: "p.is_featured DESC, p.created_at DESC, p.title ASC",
  newest: "p.created_at DESC, p.title ASC",
  price_asc: "p.price_paise ASC, p.title ASC",
  price_desc: "p.price_paise DESC, p.title ASC",
  name: "p.title ASC",
};

const buildProductFilters = (filters) => {
  const params = [];
  const clauses = ["p.status = 'active'", "c.is_active = true"];

  if (filters.category) {
    params.push(filters.category);
    clauses.push(`c.slug = $${params.length}`);
  }

  if (filters.q) {
    params.push(`%${filters.q}%`);
    const index = params.length;
    clauses.push(
      `(p.title ILIKE $${index} OR p.brand ILIKE $${index} OR p.description ILIKE $${index})`,
    );
  }

  if (filters.min_price !== undefined) {
    params.push(filters.min_price);
    clauses.push(`p.price_paise >= $${params.length}`);
  }

  if (filters.max_price !== undefined) {
    params.push(filters.max_price);
    clauses.push(`p.price_paise <= $${params.length}`);
  }

  if (filters.featured !== undefined) {
    params.push(filters.featured);
    clauses.push(`p.is_featured = $${params.length}`);
  }

  return { where: `WHERE ${clauses.join(" AND ")}`, params };
};

const findCategories = async () => {
  const result = await query(
    `SELECT ${categoryColumns}
     FROM categories c
     WHERE c.is_active = true
     ORDER BY c.position ASC, c.name ASC`,
  );
  return result.rows;
};

const findCategoryBySlug = async (slug) => {
  const result = await query(
    `SELECT ${categoryColumns}
     FROM categories c
     WHERE c.slug = $1 AND c.is_active = true`,
    [slug],
  );
  return result.rows[0] || null;
};

const findProducts = async (filters) => {
  const { where, params } = buildProductFilters(filters);
  const sort = sortClauses[filters.sort] || sortClauses.featured;
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = query(
    `SELECT ${productSummaryColumns}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${where}
     ORDER BY ${sort}
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, filters.limit, filters.offset],
  );

  const totalPromise = query(
    `SELECT count(*)::int AS total
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([
    rowsPromise,
    totalPromise,
  ]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const findProductBySlug = async (slug) => {
  const result = await query(
    `SELECT ${productDetailColumns}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE p.slug = $1 AND p.status = 'active' AND c.is_active = true`,
    [slug],
  );
  return result.rows[0] || null;
};

const findProductImages = async (productId) => {
  const result = await query(
    `SELECT id, storage_key, alt_text, position
     FROM product_images
     WHERE product_id = $1
     ORDER BY position ASC, created_at ASC`,
    [productId],
  );
  return result.rows;
};

const findRelatedProducts = async ({ categoryId, excludeId, limit = 4 }) => {
  const result = await query(
    `SELECT ${productSummaryColumns}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE p.category_id = $1
       AND p.id <> $2
       AND p.status = 'active'
       AND c.is_active = true
     ORDER BY p.is_featured DESC, p.created_at DESC, p.title ASC
     LIMIT $3`,
    [categoryId, excludeId, limit],
  );
  return result.rows;
};

const findPurchasableProductById = async (productId, client = null) => {
  const result = await run(
    client,
    `SELECT ${productSummaryColumns}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1 AND p.status = 'active' AND c.is_active = true`,
    [productId],
  );
  return result.rows[0] || null;
};

const decrementStock = async ({ productId, quantity }, client) => {
  const result = await run(
    client,
    `UPDATE products
     SET stock_quantity = stock_quantity - $2, updated_at = now()
     WHERE id = $1 AND status = 'active' AND stock_quantity >= $2
     RETURNING id, title, stock_quantity`,
    [productId, quantity],
  );
  return result.rows[0] || null;
};

const incrementStock = async ({ productId, quantity }, client) => {
  const result = await run(
    client,
    `UPDATE products
     SET stock_quantity = stock_quantity + $2, updated_at = now()
     WHERE id = $1
     RETURNING id, title, stock_quantity`,
    [productId, quantity],
  );
  return result.rows[0] || null;
};

module.exports = {
  findCategories,
  findCategoryBySlug,
  findProducts,
  findProductBySlug,
  findProductImages,
  findRelatedProducts,
  findPurchasableProductById,
  decrementStock,
  incrementStock,
};
