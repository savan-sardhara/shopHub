const { sendSuccess } = require('../../utils/response');
const service = require('./service');

const getProductReviews = async (req, res) => {
  const data = await service.listProductReviews({
    slug: req.validated.params.slug,
    viewerId: req.user?.id || null,
    filters: req.validated.query,
  });
  sendSuccess(res, data);
};

const createReview = async (req, res) => {
  const data = await service.createProductReview({
    slug: req.validated.params.slug,
    userId: req.user.id,
    input: req.validated.body,
  });
  sendSuccess(res, data, 201);
};

const vote = async (req, res) => {
  const data = await service.voteOnReview({
    reviewId: req.validated.params.id,
    userId: req.user.id,
    vote: req.validated.body.vote,
  });
  sendSuccess(res, data);
};

const listSellerReviews = async (req, res) => {
  const { items, meta } = await service.listSellerReviews(req.user.id, req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const sellerStats = async (req, res) => {
  const stats = await service.getSellerStats(req.user.id);
  sendSuccess(res, { stats });
};

const reply = async (req, res) => {
  const data = await service.replyToReview(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
  );
  sendSuccess(res, data);
};

const listAdminReviews = async (req, res) => {
  const { items, meta } = await service.listAdminReviews(req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const moderateReview = async (req, res) => {
  const data = await service.moderateReview(req.validated.params.id, req.validated.body);
  sendSuccess(res, data);
};

module.exports = {
  getProductReviews,
  createReview,
  vote,
  listSellerReviews,
  sellerStats,
  reply,
  listAdminReviews,
  moderateReview,
};
