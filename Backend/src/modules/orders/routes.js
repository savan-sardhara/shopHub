const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const controller = require('./controller');
const {
  createOrderBody,
  cancelOrderBody,
  orderParams,
  orderListQuery,
} = require('./validation');

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: orderListQuery }), asyncHandler(controller.listOrders));
router.post('/', validate({ body: createOrderBody }), asyncHandler(controller.createOrder));
router.get('/:id', validate({ params: orderParams }), asyncHandler(controller.getOrder));
router.post(
  '/:id/payments',
  validate({ params: orderParams }),
  asyncHandler(controller.createPayment),
);
router.post(
  '/:id/cancel',
  validate({ params: orderParams, body: cancelOrderBody }),
  asyncHandler(controller.cancelOrder),
);

module.exports = router;
