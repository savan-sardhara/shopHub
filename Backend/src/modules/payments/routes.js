const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const controller = require('./controller');
const { verifyPaymentBody } = require('./validation');

const router = Router();

router.post('/webhook', asyncHandler(controller.webhook));
router.post(
  '/verify',
  authenticate,
  validate({ body: verifyPaymentBody }),
  asyncHandler(controller.verifyPayment),
);

module.exports = router;
