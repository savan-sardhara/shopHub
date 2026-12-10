const { query } = require('../../config/db');

const run = (client, text, params) => (client ? client.query(text, params) : query(text, params));

const productColumns = `
  p.id,
  p.category_id,
  p.brand,
  p.title,
  p.slug,
  p.description,
  p.price_paise,
  p.compare_at_price_paise,
  p.currency,
  p.stock_quantity,
  p.status,
  p.attributes,
  p.is_featured,
  p.created_at,
  p.updated_at,
  c.name AS category_name,
  c.slug AS category_slug,
  (
    SELECT pi.storage_key
    FROM product_images pi
    WHERE pi.product_id = p.id
    ORDER BY pi.position ASC, pi.created_at ASC
    LIMIT 1
  ) AS primary_image_key
`;

const findActiveCategory = async (categoryId, client = null) => {
  const result = await run(
    client,
    `SELECT id, name, slug
     FROM categories
     WHERE id = $1 AND is_active = true`,
    [categoryId],
  );
  return result.rows[0] || null;
};

const slugExists = async (slug, client = null) => {
  const result = await run(client, 'SELECT 1 FROM products WHERE slug = $1 LIMIT 1', [slug]);
  return result.rows.length > 0;
};

const listOwned = async (filters, client = null) => {
  const params = [filters.sellerId];
  const clauses = ['p.seller_id = $1'];

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`p.status = $${params.length}`);
  }

  if (filters.q) {
    params.push(`%${filters.q}%`);
    clauses.push(`(p.title ILIKE $${params.length} OR p.brand ILIKE $${params.length})`);
  }

  const where = `WHERE ${clauses.join(' AND ')}`;
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const rowsPromise = run(
    client,
    `SELECT ${productColumns}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${where}
     ORDER BY p.updated_at DESC, p.created_at DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    [...params, filters.limit, filters.offset],
  );

  const totalPromise = run(
    client,
    `SELECT count(*)::int AS total
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${where}`,
    params,
  );

  const [rowsResult, totalResult] = await Promise.all([rowsPromise, totalPromise]);
  return { rows: rowsResult.rows, total: totalResult.rows[0].total };
};

const findOwnedById = async (id, sellerId, client = null) => {
  const result = await run(
    client,
    `SELECT ${productColumns}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1 AND p.seller_id = $2`,
    [id, sellerId],
  );
  return result.rows[0] || null;
};

const findImages = async (productId, client = null) => {
  const result = await run(
    client,
    `SELECT id, storage_key, alt_text, position
     FROM product_images
     WHERE product_id = $1
     ORDER BY position ASC, created_at ASC`,
    [productId],
  );
  return result.rows;
};

const insertImages = async (productId, images, client) => {
  for (const [position, image] of images.entries()) {
    await run(
      client,
      `INSERT INTO product_images (id, product_id, storage_key, alt_text, position)
       VALUES ($1, $2, $3, $4, $5)`,
      [image.id, productId, image.storageKey, image.alt, position],
    );
  }
};

const createProduct = async (data, client) => {
  const result = await run(
    client,
    `INSERT INTO products (
       id, seller_id, category_id, brand, title, slug, description,
       price_paise, compare_at_price_paise, currency, stock_quantity, status, attributes
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'INR', $10, $11, $12)
     RETURNING id`,
    [
      data.id,
      data.sellerId,
      data.categoryId,
      data.brand,
      data.title,
      data.slug,
      data.description,
      data.pricePaise,
      data.compareAtPricePaise ?? null,
      data.stockQuantity,
      data.status,
      data.attributes ?? {},
    ],
  );

  await insertImages(data.id, data.images, client);
  return result.rows[0].id;
};

const updateProduct = async (id, sellerId, fields, client) => {
  const columnMap = {
    categoryId: 'category_id',
    brand: 'brand',
    title: 'title',
    description: 'description',
    pricePaise: 'price_paise',
    compareAtPricePaise: 'compare_at_price_paise',
    stockQuantity: 'stock_quantity',
    status: 'status',
    attributes: 'attributes',
  };

  const entries = Object.entries(fields).filter(
    ([key, value]) => columnMap[key] && value !== undefined,
  );

  if (entries.length > 0) {
    const params = [id, sellerId];
    const sets = entries.map(([key, value]) => {
      params.push(value);
      return `${columnMap[key]} = $${params.length}`;
    });

    await run(
      client,
      `UPDATE products
       SET ${sets.join(', ')}, updated_at = now()
       WHERE id = $1 AND seller_id = $2`,
      params,
    );
  }

  if (fields.images) {
    await run(client, 'DELETE FROM product_images WHERE product_id = $1', [id]);
    await insertImages(id, fields.images, client);
    await run(client, 'UPDATE products SET updated_at = now() WHERE id = $1', [id]);
  }
};

const archiveProduct = async (id, sellerId, client = null) => {
  const result = await run(
    client,
    `UPDATE products
     SET status = 'archived', updated_at = now()
     WHERE id = $1 AND seller_id = $2
     RETURNING id`,
    [id, sellerId],
  );
  return result.rows[0] || null;
};

const getOwnedStats = async (sellerId, lowStockThreshold, client = null) => {
  const result = await run(
    client,
    `SELECT
       count(*)::int AS total,
       (count(*) FILTER (WHERE status = 'active'))::int AS active,
       (count(*) FILTER (WHERE status = 'draft'))::int AS draft,
       (count(*) FILTER (WHERE status = 'archived'))::int AS archived,
       (count(*) FILTER (WHERE status = 'active' AND stock_quantity = 0))::int AS out_of_stock,
       (count(*) FILTER (
         WHERE status = 'active' AND stock_quantity > 0 AND stock_quantity <= $2
       ))::int AS low_stock,
       COALESCE(sum(stock_quantity) FILTER (WHERE status = 'active'), 0)::int AS active_stock_units
     FROM products
     WHERE seller_id = $1`,
    [sellerId, lowStockThreshold],
  );
  return result.rows[0];
};

const listLowStock = async (sellerId, lowStockThreshold, limit, client = null) => {
  const result = await run(
    client,
    `SELECT ${productColumns}
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE p.seller_id = $1
       AND p.status = 'active'
       AND p.stock_quantity <= $2
     ORDER BY p.stock_quantity ASC, p.updated_at DESC
     LIMIT $3`,
    [sellerId, lowStockThreshold, limit],
  );
  return result.rows;
};

module.exports = {
  findActiveCategory,
  slugExists,
  listOwned,
  findOwnedById,
  findImages,
  createProduct,
  updateProduct,
  archiveProduct,
  getOwnedStats,
  listLowStock,
};
