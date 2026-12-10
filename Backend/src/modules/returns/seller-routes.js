const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const { returnListQuery, returnParams, updateReturnStatusBody } = require('./validation');

const router = Router();

router.use(authenticate, authorize('seller'));

router.get(
  '/returns',
  validate({ query: returnListQuery }),
  asyncHandler(controller.listSellerReturns),
);
router.patch(
  '/returns/:id/status',
  validate({ params: returnParams, body: updateReturnStatusBody }),
  asyncHandler(controller.updateSellerStatus),
);
router.post(
  '/returns/:id/refund',
  validate({ params: returnParams }),
  asyncHandler(controller.refundSellerReturn),
);

module.exports = router;
