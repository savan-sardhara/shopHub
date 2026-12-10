const { requireApprovedSeller } = require('../sellers/service');
const model = require('./model');

const getCounts = async (userId) => {
  const seller = await requireApprovedSeller(userId);
  const row = await model.getSellerNotificationCounts(seller.id);
  return {
    newOrders: Number(row?.new_orders || 0),
    unansweredReviews: Number(row?.unanswered_reviews || 0),
    pendingReturns: Number(row?.pending_returns || 0),
  };
};

module.exports = { getCounts };
