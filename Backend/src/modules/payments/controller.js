const { sendSuccess } = require('../../utils/response');
const ApiError = require('../../utils/ApiError');
const ordersService = require('../orders/service');
const paymentsService = require('./service');

const verifyPayment = async (req, res) => {
  const order = await ordersService.verifyPayment({
    user: req.user,
    providerOrderId: req.validated.body.razorpayOrderId,
    paymentId: req.validated.body.razorpayPaymentId,
    signature: req.validated.body.razorpaySignature,
  });

  sendSuccess(res, { order });
};

const webhook = async (req, res) => {
  if (!Buffer.isBuffer(req.rawBody)) {
    throw ApiError.badRequest('Webhook raw body is missing');
  }

  const result = await paymentsService.handleWebhook({
    rawBody: req.rawBody,
    signature: req.get('x-razorpay-signature'),
    eventId: req.get('x-razorpay-event-id'),
    log: req.log,
  });

  sendSuccess(res, {
    received: true,
    duplicate: Boolean(result.duplicate),
    eventType: result.eventType || null,
  });
};

module.exports = { verifyPayment, webhook };
