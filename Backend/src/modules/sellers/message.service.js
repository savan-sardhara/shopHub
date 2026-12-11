const ApiError = require('../../utils/ApiError');
const { newId } = require('../../utils/id');
const sellerProfilesModel = require('./model');
const messageModel = require('./message.model');
const { presentSellerMessage } = require('./presenter');

const requireApproved = (seller) => {
  if (!seller) {
    throw ApiError.notFound('Seller store not found');
  }
  if (seller.status !== 'approved') {
    throw ApiError.conflict(
      'Messages are only available for approved sellers. Use the approval or rejection flow for applications.',
    );
  }
  return seller;
};

const listForProfile = async (sellerId, { approvedOnly = true } = {}) => {
  const seller = await sellerProfilesModel.findById(sellerId);
  if (!seller) {
    throw ApiError.notFound('Seller store not found');
  }
  if (approvedOnly) {
    requireApproved(seller);
  }
  const rows = await messageModel.listBySellerId(sellerId);
  return rows.map(presentSellerMessage);
};

const listForUser = async (userId) => {
  const seller = requireApproved(await sellerProfilesModel.findByUserId(userId));
  const rows = await messageModel.listBySellerId(seller.id);
  return rows.map(presentSellerMessage);
};

const createForAdmin = async ({ sellerId, adminId, body }) => {
  const seller = requireApproved(await sellerProfilesModel.findById(sellerId));
  const row = await messageModel.createMessage({
    id: newId(),
    sellerId: seller.id,
    senderId: adminId,
    senderRole: 'admin',
    body,
  });
  return presentSellerMessage(row);
};

const createForSeller = async ({ userId, body }) => {
  const seller = requireApproved(await sellerProfilesModel.findByUserId(userId));
  const row = await messageModel.createMessage({
    id: newId(),
    sellerId: seller.id,
    senderId: userId,
    senderRole: 'seller',
    body,
  });
  return presentSellerMessage(row);
};

module.exports = {
  listForProfile,
  listForUser,
  createForAdmin,
  createForSeller,
};
