const ApiError = require('../../utils/ApiError');
const sellerProfilesModel = require('../sellers/model');
const { presentSellerProfile } = require('../sellers/presenter');
const messageService = require('../sellers/message.service');
const catalogModel = require('./catalog.model');

const getSellerDetail = async (sellerId) => {
  const row = await sellerProfilesModel.findById(sellerId);
  if (!row) {
    throw ApiError.notFound('Seller store not found');
  }

  const stats = await catalogModel.getSellerProductStats(sellerId);

  return {
    seller: presentSellerProfile(row, { includeUser: true }),
    stats,
  };
};

const getSellerMessages = async (sellerId) => messageService.listForProfile(sellerId);

const sendSellerMessage = async ({ sellerId, adminId, body }) =>
  messageService.createForAdmin({ sellerId, adminId, body });

module.exports = { getSellerDetail, getSellerMessages, sendSellerMessage };
