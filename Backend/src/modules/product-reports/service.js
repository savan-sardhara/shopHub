const ApiError = require('../../utils/ApiError');
const { newId } = require('../../utils/id');
const { buildMeta } = require('../../utils/pagination');
const catalogModel = require('../catalog/model');
const sellerProfilesModel = require('../sellers/model');
const { requireApprovedSeller } = require('../sellers/service');
const model = require('./model');
const { presentReport } = require('./presenter');

const createReport = async ({ slug, userId, input }) => {
  const product = await catalogModel.findProductBySlug(slug);
  if (!product) {
    throw ApiError.notFound(`Product ${slug} not found`);
  }
  if (product.seller_id) {
    const seller = await sellerProfilesModel.findByUserId(userId);
    if (seller?.status === 'approved' && seller.id === product.seller_id) {
      throw ApiError.badRequest('You cannot report your own product');
    }
  }

  const row = await model.create({
    id: newId(),
    productId: product.id,
    reporterUserId: userId,
    sellerId: product.seller_id || null,
    reason: input.reason,
    details: input.details,
  });
  return presentReport(row);
};

const listSellerReports = async (userId, filters) => {
  const seller = await requireApprovedSeller(userId);
  const { rows, total } = await model.list({
    sellerId: seller.id,
    status: filters.status,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });
  return {
    items: rows.map(presentReport),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const listAdminReports = async (filters) => {
  const { rows, total } = await model.list({
    status: filters.status,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });
  return {
    items: rows.map(presentReport),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const updateReport = async (reportId, input) => {
  const row = await model.updateStatus(reportId, input);
  if (!row) {
    throw ApiError.notFound('Product report not found');
  }
  return presentReport(row);
};

module.exports = { createReport, listSellerReports, listAdminReports, updateReport };
