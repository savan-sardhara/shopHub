const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const { markSeenBody } = require('./validation');

const router = Router();

router.use(authenticate, authorize('seller'));
router.get('/notifications', asyncHandler(controller.getNotifications));
router.post(
  '/notifications/seen',
  validate({ body: markSeenBody }),
  asyncHandler(controller.markNotificationsSeen),
);

module.exports = router;
