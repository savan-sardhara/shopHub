const ApiError = require('../../utils/ApiError');
const { withTransaction } = require('../../config/db');
const { newId } = require('../../utils/id');
const { buildMeta } = require('../../utils/pagination');
const catalogModel = require('../catalog/model');
const { requireApprovedSeller } = require('../sellers/service');
const model = require('./model');
const {
  presentPublicReview,
  presentReviewSummary,
  presentSellerReview,
  presentSellerReviewStats,
} = require('./presenter');

const getProductOrThrow = async (slug) => {
  const product = await catalogModel.findProductBySlug(slug);
  if (!product) {
    throw ApiError.notFound(`Product ${slug} not found`);
  }
  return product;
};

const listProductReviews = async ({ slug, viewerId, filters }) => {
  const product = await getProductOrThrow(slug);

  const [summaryRow, rowsResult, purchase, existingReview] = await Promise.all([
    model.getProductReviewSummary(product.id),
    model.listProductReviews({
      productId: product.id,
      viewerId,
      sort: filters.sort,
      limit: filters.limit,
      offset: (filters.page - 1) * filters.limit,
    }),
    viewerId ? model.findDeliveredPurchase(product.id, viewerId) : Promise.resolve(null),
    viewerId ? model.findUserReview(product.id, viewerId) : Promise.resolve(null),
  ]);

  return {
    summary: presentReviewSummary(summaryRow),
    items: rowsResult.rows.map((row) => presentPublicReview(row)),
    meta: buildMeta({
      page: filters.page,
      limit: filters.limit,
      total: rowsResult.total,
    }),
    viewer: {
      canReview: Boolean(viewerId && purchase && !existingReview),
      hasPurchased: Boolean(viewerId && purchase),
      hasReviewed: Boolean(existingReview),
      reviewId: existingReview?.id || null,
    },
  };
};

const createProductReview = async ({ slug, userId, input }) => {
  const product = await getProductOrThrow(slug);

  try {
    return await withTransaction(async (client) => {
      const existing = await model.findUserReview(product.id, userId, client);
      if (existing) {
        throw ApiError.conflict('You have already reviewed this product');
      }

      const purchase = await model.findDeliveredPurchase(product.id, userId, client);
      if (!purchase) {
        throw ApiError.forbidden('Only customers with a delivered purchase can review this product');
      }

      const created = await model.createReview(
        {
          id: newId(),
          productId: product.id,
          userId,
          orderItemId: purchase.order_item_id,
          rating: input.rating,
          title: input.title,
          body: input.body,
        },
        client,
      );

      const row = await model.findProductReviewById(created.id, userId, client);
      const summaryRow = await model.getProductReviewSummary(product.id, client);
      return {
        review: presentPublicReview(row),
        summary: presentReviewSummary(summaryRow),
      };
    });
  } catch (error) {
    if (error.code === '23505') {
      throw ApiError.conflict('You have already reviewed this product');
    }
    throw error;
  }
};

const voteOnReview = async ({ reviewId, userId, vote }) => {
  const review = await model.findReviewForVote(reviewId);
  if (!review || review.status !== 'published') {
    throw ApiError.notFound('Review not found');
  }
  if (review.user_id === userId) {
    throw ApiError.badRequest('You cannot vote on your own review');
  }

  if (vote === 0) {
    await model.removeVote(reviewId, userId);
  } else {
    await model.upsertVote({ id: newId(), reviewId, userId, vote });
  }

  const aggregate = await model.getVoteAggregate(reviewId, userId);
  return {
    reviewId,
    helpfulCount: Number(aggregate.helpful_count || 0),
    unhelpfulCount: Number(aggregate.unhelpful_count || 0),
    myVote: Number(aggregate.my_vote || 0),
  };
};

const listSellerReviews = async (userId, filters) => {
  const seller = await requireApprovedSeller(userId);
  const { rows, total } = await model.listSellerReviews({
    sellerId: seller.id,
    status: filters.status,
    q: filters.q,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });

  return {
    items: rows.map(presentSellerReview),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const getSellerStats = async (userId) => {
  const seller = await requireApprovedSeller(userId);
  const row = await model.getSellerReviewStats(seller.id);
  return presentSellerReviewStats(row);
};

const replyToReview = async (userId, reviewId, input) =>
  withTransaction(async (client) => {
    const seller = await requireApprovedSeller(userId, client);
    const review = await model.findSellerReviewForUpdate(reviewId, seller.id, client);
    if (!review) {
      throw ApiError.notFound('Review not found');
    }

    await model.replyToReview(
      {
        reviewId,
        sellerId: userId,
        body: input.reply,
      },
      client,
    );

    return { reviewId, sellerReply: input.reply };
  });

const listAdminReviews = async (filters) => {
  const { rows, total } = await model.listAdminReviews({
    status: filters.status,
    q: filters.q,
    limit: filters.limit,
    offset: (filters.page - 1) * filters.limit,
  });

  return {
    items: rows.map(presentSellerReview),
    meta: buildMeta({ page: filters.page, limit: filters.limit, total }),
  };
};

const moderateReview = async (reviewId, input) => {
  const review = await model.findAdminReview(reviewId);
  if (!review) {
    throw ApiError.notFound('Review not found');
  }

  await model.setReviewStatus({ reviewId, status: input.status });
  return { reviewId, status: input.status };
};

module.exports = {
  listProductReviews,
  createProductReview,
  voteOnReview,
  listSellerReviews,
  getSellerStats,
  replyToReview,
  listAdminReviews,
  moderateReview,
};
