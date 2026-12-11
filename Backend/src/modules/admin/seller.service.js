const ApiError = require('../../utils/ApiError');
const sellerProfilesModel = require('../sellers/model');
const { presentSellerProfile } = require('../sellers/presenter');
const catalogModel = require('./catalog.model');
const catalogService = require('./catalog.service');

const getSellerDetail = async (sellerId) => {
  const row = await sellerProfilesModel.findById(sellerId);
  if (!row) {
    throw ApiError.notFound('Seller application not found');
  }

  const { rows, total } = await catalogModel.listProducts({
    sellerId,
    page: 1,
    limit: 100,
    offset: 0,
  });

  const products = rows.map(catalogService.presentProduct);
  const stats = products.reduce(
    (summary, product) => {
      summary[product.status] = (summary[product.status] || 0) + 1;
      summary.units += product.stockQuantity;
      return summary;
    },
    { active: 0, draft: 0, archived: 0, units: 0 },
  );

  return {
    seller: presentSellerProfile(row, { includeUser: true }),
    products,
    stats: { ...stats, total },
  };
};

const setAdminNote = async (sellerId, note, adminId) => {
  const row = await sellerProfilesModel.setAdminNote(sellerId, note, adminId);
  if (!row) {
    throw ApiError.notFound('Seller application not found');
  }
  return presentSellerProfile(row, { includeUser: true });
};

module.exports = { getSellerDetail, setAdminNote };
