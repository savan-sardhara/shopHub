const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate, optionalAuth } = require('../../middleware/auth');
const controller = require('./controller');
const {
  slugParams,
  reviewListQuery,
  createReviewBody,
  reviewParams,
  voteBody,
} = require('./validation');

const router = Router();

router.get(
  '/products/:slug/reviews',
  optionalAuth,
  validate({ params: slugParams, query: reviewListQuery }),
  asyncHandler(controller.getProductReviews),
);
router.post(
  '/products/:slug/reviews',
  authenticate,
  validate({ params: slugParams, body: createReviewBody }),
  asyncHandler(controller.createReview),
);
router.patch(
  '/reviews/:id/vote',
  authenticate,
  validate({ params: reviewParams, body: voteBody }),
  asyncHandler(controller.vote),
);

module.exports = router;
