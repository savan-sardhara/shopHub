const ApiError = require('../../utils/ApiError');
const { newId } = require('../../utils/id');
const { slugify } = require('../../utils/slug');
const { buildMeta } = require('../../utils/pagination');
const {
  PREFIXES,
  buildObjectKey,
  createPresignedUpload,
  getPublicUrl,
} = require('../../infra/storage');
const model = require('./catalog.model');
const homepageService = require('../homepage/service');

const presentCategory = (row) => ({
  id: row.id,
  parentId: row.parent_id || null,
  name: row.name,
  slug: row.slug,
  description: row.description || null,
  imageUrl: row.image_key ? getPublicUrl(row.image_key) : null,
  imageKey: row.image_key || null,
  position: Number(row.position),
  isActive: Boolean(row.is_active),
  productCount: Number(row.product_count || 0),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const uploadPrefixes = {
  category: PREFIXES.CATEGORIES,
  homepage: PREFIXES.HOMEPAGE,
};

const presignImage = async (input) => {
  const prefix = uploadPrefixes[input.usage || 'category'];
  const key = buildObjectKey(prefix, input.filename);
  return createPresignedUpload({ key, contentType: input.contentType });
};

const presentProduct = (row) => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  brand: row.brand,
  category: {
    id: row.category_id,
    name: row.category_name,
    slug: row.category_slug,
  },
  sellerStoreName: row.seller_store_name || null,
  pricePaise: Number(row.price_paise),
  compareAtPricePaise:
    row.compare_at_price_paise === null || row.compare_at_price_paise === undefined
      ? null
      : Number(row.compare_at_price_paise),
  currency: row.currency,
  stockQuantity: Number(row.stock_quantity),
  status: row.status,
  isFeatured: Boolean(row.is_featured),
  primaryImageUrl: row.primary_image_key ? getPublicUrl(row.primary_image_key) : null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const uniqueSlug = async (value, excludeId = null) => {
  const base = slugify(value);
  if (!base) {
    throw ApiError.badRequest('Add a name or slug for the category');
  }

  const existing = await model.findCategoryBySlug(base);
  if (!existing || existing.id === excludeId) {
    return base;
  }

  for (let suffix = 2; suffix <= 50; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    const match = await model.findCategoryBySlug(candidate);
    if (!match || match.id === excludeId) {
      return candidate;
    }
  }

  return `${base}-${newId().slice(0, 6)}`;
};

const listCategories = async () => {
  const rows = await model.listCategories();
  return rows.map(presentCategory);
};

const createCategory = async (input) => {
  const slug = await uniqueSlug(input.slug || input.name);
  const row = await model.createCategory({
    id: newId(),
    name: input.name,
    slug,
    description: input.description ?? null,
    imageKey: input.imageKey ?? null,
    position: input.position ?? 0,
    isActive: input.isActive ?? true,
  });
  return presentCategory(row);
};

const updateCategory = async (id, input) => {
  const existing = await model.findCategoryById(id);
  if (!existing) {
    throw ApiError.notFound('Category not found');
  }

  const fields = {};
  if (input.name !== undefined) fields.name = input.name;
  if (input.slug !== undefined || input.name !== undefined) {
    const requested = input.slug || input.name;
    fields.slug = input.slug ? await uniqueSlug(requested, id) : existing.slug;
    if (input.name !== undefined && input.slug === undefined) {
      fields.slug = existing.slug;
    }
  }
  if (input.description !== undefined) fields.description = input.description ?? null;
  if (input.imageKey !== undefined) fields.imageKey = input.imageKey ?? null;
  if (input.position !== undefined) fields.position = input.position;
  if (input.isActive !== undefined) fields.isActive = input.isActive;

  const row = await model.updateCategory(id, fields);
  return presentCategory(row);
};

const listProducts = async (filters) => {
  const offset = (filters.page - 1) * filters.limit;
  const { rows, total } = await model.listProducts({
    ...filters,
    offset,
  });
  return {
    items: rows.map(presentProduct),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const archiveProduct = async (id) => {
  const row = await model.archiveProduct(id);
  if (!row) {
    throw ApiError.notFound('Product not found');
  }
  return presentProduct(row);
};

const setProductFeatured = async (id, isFeatured) => {
  const row = await model.setProductFeatured(id, isFeatured);
  if (!row) {
    throw ApiError.notFound('Product not found');
  }
  if (row.blocked) {
    throw ApiError.badRequest('Only active products can be featured');
  }
  return presentProduct(row);
};

const getHomepage = async () => homepageService.getAdminHomepage();

const updateHomepage = async (config) => homepageService.updateHomepage(config);

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  listProducts,
  presentProduct,
  archiveProduct,
  setProductFeatured,
  getHomepage,
  updateHomepage,
  presignImage,
};
