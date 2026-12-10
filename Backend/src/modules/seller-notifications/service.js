const { requireApprovedSeller } = require('../sellers/service');
const model = require('./model');

const presentCounts = (row) => ({
  newOrders: Number(row?.new_orders || 0),
  unansweredReviews: Number(row?.unanswered_reviews || 0),
  pendingReturns: Number(row?.pending_returns || 0),
});

const countsForSeller = async (sellerId) => {
  const row = await model.getSellerNotificationCounts(sellerId);
  return presentCounts(row);
};

const getCounts = async (userId) => {
  const seller = await requireApprovedSeller(userId);
  return countsForSeller(seller.id);
};

const markSeen = async (userId, kind) => {
  const seller = await requireApprovedSeller(userId);
  await model.markNotificationSeen(seller.id, kind);
  return countsForSeller(seller.id);
};

module.exports = { getCounts, markSeen };
