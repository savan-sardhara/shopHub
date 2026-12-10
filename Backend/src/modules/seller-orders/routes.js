const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const {
  listQuery,
  paymentListQuery,
  refundListQuery,
  orderParams,
  updateStatusBody,
  refundBody,
} = require('./validation');

const router = Router();

router.use(authenticate, authorize('seller'));

router.get('/orders', validate({ query: listQuery }), asyncHandler(controller.listOrders));
router.get('/orders/stats', asyncHandler(controller.stats));
router.get(
  '/orders/:id',
  validate({ params: orderParams }),
  asyncHandler(controller.getOrder),
);
router.patch(
  '/orders/:id/status',
  validate({ params: orderParams, body: updateStatusBody }),
  asyncHandler(controller.updateStatus),
);
router.post(
  '/orders/:id/refund',
  validate({ params: orderParams, body: refundBody }),
  asyncHandler(controller.refund),
);
router.get(
  '/payments',
  validate({ query: paymentListQuery }),
  asyncHandler(controller.listPayments),
);
router.get('/refunds', validate({ query: refundListQuery }), asyncHandler(controller.listRefunds));

module.exports = router;
