const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');

const router = Router();

router.use(authenticate, authorize('seller'));
router.get('/notifications', asyncHandler(controller.getNotifications));

module.exports = router;
