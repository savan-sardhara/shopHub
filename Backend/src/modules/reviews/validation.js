const { z } = require('zod');
const { slugParams } = require('../catalog/validation');

const reviewStatus = z.enum(['published', 'hidden']);

const reviewListQuery = z.object({
  sort: z.enum(['recent', 'helpful', 'rating_desc', 'rating_low']).default('recent'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const createReviewBody = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  title: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(160).optional(),
  ),
  body: z.string().trim().min(10, 'Share at least 10 characters').max(2000),
});

const reviewParams = z.object({
  id: z.string().uuid('must be a valid review id'),
});

const voteBody = z.object({
  vote: z
    .coerce
    .number()
    .int()
    .refine((value) => value === -1 || value === 0 || value === 1, 'must be -1, 0, or 1'),
});

const sellerReviewListQuery = z.object({
  status: reviewStatus.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const replyBody = z.object({
  reply: z.string().trim().min(2).max(2000),
});

const adminReviewListQuery = z.object({
  status: reviewStatus.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const moderateReviewBody = z.object({
  status: reviewStatus,
});

module.exports = {
  slugParams,
  reviewListQuery,
  createReviewBody,
  reviewParams,
  voteBody,
  sellerReviewListQuery,
  replyBody,
  adminReviewListQuery,
  moderateReviewBody,
};
