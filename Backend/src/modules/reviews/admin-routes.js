const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const { adminReviewListQuery, reviewParams, moderateReviewBody } = require('./validation');

const router = Router();

router.use(authenticate, authorize('admin'));

router.get(
  '/reviews',
  validate({ query: adminReviewListQuery }),
  asyncHandler(controller.listAdminReviews),
);
router.patch(
  '/reviews/:id',
  validate({ params: reviewParams, body: moderateReviewBody }),
  asyncHandler(controller.moderateReview),
);

module.exports = router;
