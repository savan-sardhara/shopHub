const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const controller = require('./controller');
const { orderParams, createReturnBody } = require('./validation');

const router = Router();

router.get(
  '/orders/:id/returns',
  authenticate,
  validate({ params: orderParams }),
  asyncHandler(controller.listOrderReturns),
);
router.post(
  '/orders/:id/returns',
  authenticate,
  validate({ params: orderParams, body: createReturnBody }),
  asyncHandler(controller.createReturn),
);

module.exports = router;
