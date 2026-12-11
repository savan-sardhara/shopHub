const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const { sellerReviewListQuery, reviewParams, replyBody } = require('./validation');

const router = Router();

router.use(authenticate, authorize('seller'));

router.get(
  '/reviews',
  validate({ query: sellerReviewListQuery }),
  asyncHandler(controller.listSellerReviews),
);
router.get('/reviews/stats', asyncHandler(controller.sellerStats));
router.get('/reviews/products', asyncHandler(controller.sellerReviewProducts));
router.post(
  '/reviews/:id/reply',
  validate({ params: reviewParams, body: replyBody }),
  asyncHandler(controller.reply),
);

module.exports = router;
