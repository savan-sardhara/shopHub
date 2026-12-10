const fs = require('node:fs');
const path = require('node:path');
const config = require('../config');
const categories = require('../data/categories');
const catalogData = require('../data/catalog');
const sellers = require('../data/sellers');
const { slugify } = require('../../../src/utils/slug');
const { toPaise, compareAtPaise } = require('./money');

const readManifest = () => {
  if (!fs.existsSync(config.manifestPath)) {
    throw new Error(`Product manifest not found at ${config.manifestPath}`);
  }
  return JSON.parse(fs.readFileSync(config.manifestPath, 'utf8'));
};

const categoryMap = new Map(categories.map((category) => [category.slug, category]));
const sellerNameByCategory = new Map(
  sellers.flatMap((seller) => seller.categories.map((slug) => [slug, seller.storeName])),
);
const manifestCategoryMap = new Map(
  categories.flatMap((category) =>
    category.manifestCategories.map((manifestSlug) => [manifestSlug, category]),
  ),
);

const heldBackIds = new Set(
  Object.values(catalogData.heldBack).flat().map((id) => Number(id)),
);

const uniqueSlug = (base, productId, usedSlugs) => {
  let slug = base;
  if (usedSlugs.has(slug)) {
    slug = `${base}-${productId}`;
  }
  let suffix = 2;
  while (usedSlugs.has(slug)) {
    slug = `${base}-${productId}-${suffix}`;
    suffix += 1;
  }
  usedSlugs.add(slug);
  return slug;
};

const buildDescription = (product, category) => {
  const base = String(product.description || '').replace(/\s+/g, ' ').trim();
  const extra = catalogData.categoryCopy[category.slug]?.extra || '';
  return [base, extra].filter(Boolean).join(' ');
};

const loadDataset = () => {
  const manifest = readManifest();
  const usedSlugs = new Set();
  const products = [];
  const heldBack = [];

  for (const product of [...manifest.products].sort((left, right) => left.productId - right.productId)) {
    const storeCategory = manifestCategoryMap.get(product.categorySlug);
    if (!storeCategory) {
      throw new Error(
        `No store category mapped for manifest category ${product.categorySlug} (${product.title})`,
      );
    }

    const title = catalogData.titleOverrides[product.productId] || product.title;
    const brand =
      catalogData.brandOverrides[product.productId] ||
      String(product.brand || '').trim() ||
      sellerNameByCategory.get(storeCategory.slug) ||
      'ShopHub Select';
    const slug = uniqueSlug(slugify(title), product.productId, usedSlugs);
    const pricePaise = toPaise(product.price);
    const compareAtPricePaise = compareAtPaise(pricePaise, product.discountPercentage);
    const description = buildDescription({ ...product, title }, storeCategory);
    const images = (product.imageDetails || [])
      .filter((image) => image.status === 'downloaded')
      .map((image, index) => ({
        localPath: path.join(config.datasetDir, image.localPath),
        sourcePath: image.localPath,
        fileName: image.fileName,
        role: image.role,
        position: index,
      }));

    const normalized = {
      ...product,
      title,
      brand,
      slug,
      description,
      pricePaise,
      compareAtPricePaise,
      storeCategorySlug: storeCategory.slug,
      storeCategory,
      images,
      isHeldBack: heldBackIds.has(Number(product.productId)),
    };

    if (normalized.isHeldBack) {
      heldBack.push(normalized);
    } else {
      products.push(normalized);
    }
  }

  return {
    manifest,
    products,
    heldBack,
    categories,
    categoryMap,
    missingImageFiles: products
      .flatMap((product) => product.images)
      .filter((image) => !fs.existsSync(image.localPath)),
  };
};

module.exports = { loadDataset, readManifest, categoryMap, manifestCategoryMap };
