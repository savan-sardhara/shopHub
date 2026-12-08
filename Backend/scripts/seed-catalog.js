const config = require('../src/config/env');
const { pool } = require('../src/config/db');
const storage = require('../src/infra/storage');
const { newId } = require('../src/utils/id');
const { slugify } = require('../src/utils/slug');
const { categories, products } = require('../seed/catalog');

const escapeXml = (value) =>
  String(value).replace(
    /[<>&'"]/g,
    (character) =>
      ({
        '<': '&lt;',
        '>': '&gt;',
        '&': '&amp;',
        "'": '&apos;',
        '"': '&quot;',
      })[character],
  );

const wrapText = (value, maxChars) => {
  const words = String(value).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }

  if (line) {
    lines.push(line);
  }

  return lines.slice(0, 3);
};

const titleMarkup = (title, x, y, fill, size = 62) =>
  wrapText(title, 21)
    .map(
      (line, index) =>
        `<tspan x="${x}" ${index === 0 ? `y="${y}"` : `dy="${size + 8}"`}>${escapeXml(line)}</tspan>`,
    )
    .join('');

const productSvg = ({ product, category, index, variant }) => {
  const palette = category.palette;
  const isAccent = variant === 2;
  const background = isAccent ? palette.accent : palette.bg;
  const foreground = isAccent ? palette.bg : palette.ink;
  const soft = isAccent ? palette.bg : palette.accent;
  const edition = String(index + 1).padStart(2, '0');
  const circleX = 820 + (index % 3) * 60;
  const circleY = 380 + (index % 4) * 80;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500" viewBox="0 0 1200 1500">
  <rect width="1200" height="1500" fill="${background}"/>
  <circle cx="${circleX}" cy="${circleY}" r="330" fill="${soft}" opacity="${isAccent ? 0.16 : 0.12}"/>
  <circle cx="${180 + (index % 5) * 40}" cy="${1040 - (index % 4) * 90}" r="150" fill="${soft}" opacity="0.1"/>
  <path d="M 720 980 C 860 860, 1030 900, 1110 1040" fill="none" stroke="${soft}" stroke-width="3" opacity="0.35"/>
  <text x="72" y="102" font-family="Manrope, Arial, sans-serif" font-size="22" letter-spacing="6" fill="${foreground}" opacity="0.62">SHOPHUB / ${escapeXml(category.name.toUpperCase())}</text>
  <text x="72" y="1180" font-family="Georgia, serif" font-size="62" fill="${foreground}">${titleMarkup(product.title, 72, 1180, foreground)}</text>
  <text x="72" y="1338" font-family="Manrope, Arial, sans-serif" font-size="26" letter-spacing="1" fill="${foreground}" opacity="0.72">${escapeXml(product.brand)}</text>
  <line x1="72" y1="1392" x2="1128" y2="1392" stroke="${foreground}" stroke-width="1" opacity="0.25"/>
  <text x="72" y="1442" font-family="Manrope, Arial, sans-serif" font-size="18" letter-spacing="4" fill="${foreground}" opacity="0.58">EDITION ${edition} · MADE IN INDIA</text>
</svg>`;
};

const categorySvg = ({ category, index }) => {
  const palette = category.palette;
  const collection = String(index + 1).padStart(2, '0');
  const offset = 140 + index * 38;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <rect width="1200" height="900" fill="${palette.bg}"/>
  <circle cx="${860 - index * 18}" cy="${260 + index * 12}" r="250" fill="${palette.accent}" opacity="0.12"/>
  <circle cx="${980 - index * 24}" cy="${520 + index * 20}" r="170" fill="${palette.accent}" opacity="0.08"/>
  <rect x="${offset}" y="${offset}" width="360" height="480" rx="180" fill="none" stroke="${palette.accent}" stroke-width="2" opacity="0.4"/>
  <path d="M ${offset - 40} ${700 - index * 18} C ${offset + 120} ${520 + index * 22}, ${offset + 420} ${540 - index * 12}, ${offset + 560} ${760}" fill="none" stroke="${palette.accent}" stroke-width="3" opacity="0.3"/>
  <text x="72" y="102" font-family="Manrope, Arial, sans-serif" font-size="22" letter-spacing="6" fill="${palette.accent}" opacity="0.7">SHOPHUB / COLLECTION ${collection}</text>
  <text x="72" y="812" font-family="Manrope, Arial, sans-serif" font-size="18" letter-spacing="4" fill="${palette.accent}" opacity="0.6">CONSIDERED OBJECTS · INDIA</text>
</svg>`;
};

const uploadSeedImage = async ({ key, body }) =>
  storage.putObject({
    key,
    body,
    contentType: 'image/svg+xml',
    cacheControl: 'public, max-age=31536000, immutable',
  });

const clearCatalog = async (client) => {
  await client.query('DELETE FROM product_images');
  await client.query('DELETE FROM products');
  await client.query('DELETE FROM categories');
};

const insertCategory = async (client, category, index) => {
  const id = newId();
  const imageKey = `${storage.PREFIXES.CATEGORIES}/seed/${category.slug}.svg`;

  await uploadSeedImage({
    key: imageKey,
    body: categorySvg({ category, index }),
  });

  await client.query(
    `INSERT INTO categories (id, name, slug, description, image_key, position)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, category.name, category.slug, category.description, imageKey, category.position],
  );

  return id;
};

const insertProduct = async ({ client, product, category, categoryId, index }) => {
  const id = newId();
  const slug = slugify(product.title);
  const createdAt = new Date(Date.now() - index * 12 * 60 * 60 * 1000);

  await client.query(
    `INSERT INTO products (
       id, category_id, brand, title, slug, description, price_paise,
       compare_at_price_paise, currency, stock_quantity, status, is_featured,
       attributes, created_at, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'INR', $9, 'active', $10, $11, $12, $12)`,
    [
      id,
      categoryId,
      product.brand,
      product.title,
      slug,
      product.description,
      product.price,
      product.compareAt ?? null,
      product.stock,
      product.featured,
      JSON.stringify(product.attributes),
      createdAt,
    ],
  );

  for (let variant = 1; variant <= 2; variant += 1) {
    const imageKey = `${storage.PREFIXES.PRODUCTS}/seed/${slug}-${variant}.svg`;
    await uploadSeedImage({
      key: imageKey,
      body: productSvg({ product, category, index, variant }),
    });

    await client.query(
      `INSERT INTO product_images (id, product_id, storage_key, alt_text, position)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        newId(),
        id,
        imageKey,
        `${product.title} by ${product.brand}, image ${variant}`,
        variant - 1,
      ],
    );
  }

  return slug;
};

const main = async () => {
  if (config.isProduction) {
    throw new Error('Refusing to seed catalog data in production');
  }

  await storage.bootstrapStorage();

  const client = await pool.connect();
  const categoryIds = new Map();
  const productSlugs = [];

  try {
    await client.query('BEGIN');
    await clearCatalog(client);

    for (const [index, category] of categories.entries()) {
      const categoryId = await insertCategory(client, category, index);
      categoryIds.set(category.slug, categoryId);
    }

    for (const [index, product] of products.entries()) {
      const categoryId = categoryIds.get(product.categorySlug);
      if (!categoryId) {
        throw new Error(`Unknown category ${product.categorySlug} for ${product.title}`);
      }

      const category = categories.find((item) => item.slug === product.categorySlug);
      const slug = await insertProduct({
        client,
        product,
        category,
        categoryId,
        index,
      });
      productSlugs.push(slug);
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  console.log(`Seeded ${categories.length} categories and ${productSlugs.length} products`);
  console.log(`Featured products: ${products.filter((product) => product.featured).length}`);
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
