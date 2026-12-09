const ApiError = require('../../utils/ApiError');
const { buildMeta } = require('../../utils/pagination');
const catalogModel = require('./model');
const { presentCategory, presentProductSummary, presentProductDetail } = require('./presenter');

const listCategories = async () => {
  const rows = await catalogModel.findCategories();
  return rows.map(presentCategory);
};

const getCategoryBySlug = async (slug) => {
  const row = await catalogModel.findCategoryBySlug(slug);
  if (!row) {
    throw ApiError.notFound(`Category ${slug} not found`);
  }
  return presentCategory(row);
};

const listProducts = async (filters) => {
  const { rows, total } = await catalogModel.findProducts(filters);
  return {
    items: rows.map(presentProductSummary),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const getProductBySlug = async (slug) => {
  const row = await catalogModel.findProductBySlug(slug);
  if (!row) {
    throw ApiError.notFound(`Product ${slug} not found`);
  }

  const [images, related] = await Promise.all([
    catalogModel.findProductImages(row.id),
    catalogModel.findRelatedProducts({
      categoryId: row.category_ref_id,
      excludeId: row.id,
      limit: 4,
    }),
  ]);

  return {
    product: presentProductDetail(row, images),
    related: related.map(presentProductSummary),
  };
};

const getProductForCart = async (productId, client = null) => {
  const row = await catalogModel.findPurchasableProductById(productId, client);
  if (!row) {
    throw ApiError.notFound('Product is no longer available');
  }
  return row;
};

const reserveStock = async (productId, quantity, client) => {
  const row = await catalogModel.decrementStock({ productId, quantity }, client);
  if (!row) {
    throw ApiError.conflict('One of the items is no longer available in the requested quantity');
  }
  return row;
};

const restoreStock = async (productId, quantity, client) => {
  await catalogModel.incrementStock({ productId, quantity }, client);
};

module.exports = {
  listCategories,
  getCategoryBySlug,
  listProducts,
  getProductBySlug,
  getProductForCart,
  reserveStock,
  restoreStock,
};
