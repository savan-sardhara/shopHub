const ApiError = require('../../utils/ApiError');
const { newId } = require('../../utils/id');
const { slugify } = require('../../utils/slug');
const { withTransaction } = require('../../config/db');
const { buildMeta } = require('../../utils/pagination');
const { PREFIXES, buildObjectKey, createPresignedUpload } = require('../../infra/storage');
const { requireApprovedSeller } = require('../sellers/service');
const model = require('./model');
const {
  presentSellerProductDetail,
  presentSellerProductSummary,
  presentSellerProductStats,
} = require('./presenter');

const LOW_STOCK_THRESHOLD = 5;
const LOW_STOCK_LIMIT = 4;

const approvedSeller = requireApprovedSeller;

const uniqueSlug = async (title, client) => {
  const base = slugify(title) || `product-${newId().slice(0, 8)}`;
  if (!(await model.slugExists(base, client))) {
    return base;
  }

  for (let suffix = 2; suffix <= 50; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!(await model.slugExists(candidate, client))) {
      return candidate;
    }
  }

  return `${base}-${newId().slice(0, 8)}`;
};

const mapImages = (images) =>
  images.map((image) => ({
    id: newId(),
    storageKey: image.storageKey,
    alt: image.alt,
  }));

const detailFor = async (id, sellerId, client = null) => {
  const row = await model.findOwnedById(id, sellerId, client);
  if (!row) {
    throw ApiError.notFound('Product not found');
  }
  const images = await model.findImages(id, client);
  return presentSellerProductDetail(row, images);
};

const listMyProducts = async (userId, filters) => {
  const seller = await approvedSeller(userId);
  const offset = (filters.page - 1) * filters.limit;
  const { rows, total } = await model.listOwned({
    sellerId: seller.id,
    status: filters.status,
    q: filters.q,
    limit: filters.limit,
    offset,
  });

  return {
    items: rows.map(presentSellerProductSummary),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const getMyProduct = async (userId, productId) => {
  const seller = await approvedSeller(userId);
  return detailFor(productId, seller.id);
};

const getMyProductStats = async (userId) => {
  const seller = await approvedSeller(userId);
  const [statsRow, lowStockRows] = await Promise.all([
    model.getOwnedStats(seller.id, LOW_STOCK_THRESHOLD),
    model.listLowStock(seller.id, LOW_STOCK_THRESHOLD, LOW_STOCK_LIMIT),
  ]);
  return presentSellerProductStats(statsRow, LOW_STOCK_THRESHOLD, lowStockRows);
};

const createMyProduct = async (userId, input) =>
  withTransaction(async (client) => {
    const seller = await approvedSeller(userId, client);
    const category = await model.findActiveCategory(input.categoryId, client);
    if (!category) {
      throw ApiError.badRequest('Choose an active category');
    }

    const productId = newId();
    const slug = await uniqueSlug(input.title, client);
    await model.createProduct(
      {
        id: productId,
        sellerId: seller.id,
        categoryId: input.categoryId,
        brand: input.brand,
        title: input.title,
        slug,
        description: input.description,
        pricePaise: input.pricePaise,
        compareAtPricePaise: input.compareAtPricePaise ?? null,
        stockQuantity: input.stockQuantity,
        status: input.status,
        attributes: input.attributes ?? {},
        images: mapImages(input.images),
      },
      client,
    );

    return detailFor(productId, seller.id, client);
  });

const updateMyProduct = async (userId, productId, input) =>
  withTransaction(async (client) => {
    const seller = await approvedSeller(userId, client);
    const existing = await model.findOwnedById(productId, seller.id, client);
    if (!existing) {
      throw ApiError.notFound('Product not found');
    }
    if (existing.status === 'archived') {
      const restoring = input.status === 'draft' && Object.keys(input).length === 1;
      if (!restoring) {
        throw ApiError.badRequest('Archived products can only be restored to draft');
      }
      await model.updateProduct(productId, seller.id, { status: 'draft' }, client);
      return detailFor(productId, seller.id, client);
    }

    if (input.categoryId) {
      const category = await model.findActiveCategory(input.categoryId, client);
      if (!category) {
        throw ApiError.badRequest('Choose an active category');
      }
    }

    const finalPrice = input.pricePaise ?? Number(existing.price_paise);
    const finalCompareAt =
      input.compareAtPricePaise === undefined
        ? existing.compare_at_price_paise
        : input.compareAtPricePaise;
    if (finalCompareAt !== null && finalCompareAt !== undefined && finalCompareAt <= finalPrice) {
      throw ApiError.badRequest('Compare-at price must be greater than the selling price');
    }

    const existingImages = await model.findImages(productId, client);
    const finalImageCount = input.images ? input.images.length : existingImages.length;
    const finalStatus = input.status ?? existing.status;
    if (finalStatus === 'active' && finalImageCount === 0) {
      throw ApiError.badRequest('Add at least one image before publishing');
    }

    const fields = { ...input };
    if (input.images) {
      fields.images = mapImages(input.images);
    }

    await model.updateProduct(productId, seller.id, fields, client);
    return detailFor(productId, seller.id, client);
  });

const archiveMyProduct = async (userId, productId) => {
  const seller = await approvedSeller(userId);
  const row = await model.archiveProduct(productId, seller.id);
  if (!row) {
    throw ApiError.notFound('Product not found');
  }
  return detailFor(productId, seller.id);
};

const presignImage = async (input) => {
  const key = buildObjectKey(PREFIXES.PRODUCTS, input.filename);
  return createPresignedUpload({ key, contentType: input.contentType });
};

module.exports = {
  listMyProducts,
  getMyProduct,
  getMyProductStats,
  createMyProduct,
  updateMyProduct,
  archiveMyProduct,
  presignImage,
};
