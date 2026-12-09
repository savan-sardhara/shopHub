const Razorpay = require('razorpay');
const {
  validatePaymentVerification,
  validateWebhookSignature,
} = require('razorpay/dist/utils/razorpay-utils');
const config = require('../../config/env');

const options = config.payments.razorpay;
const client =
  options.keyId && options.keySecret
    ? new Razorpay({ key_id: options.keyId, key_secret: options.keySecret })
    : null;

const requireClient = () => {
  if (!client) {
    throw new Error('Razorpay is not configured');
  }
  return client;
};

const createPaymentOrder = async ({ amount, currency = 'INR', receipt, notes }) => {
  if (!Number.isInteger(amount) || amount < 100) {
    throw new Error('Razorpay order amount must be at least 100 paise');
  }

  const order = await requireClient().orders.create({
    amount,
    currency,
    receipt,
    notes,
  });

  return {
    id: order.id,
    provider: 'razorpay',
    keyId: options.keyId,
    amount: Number(order.amount),
    currency: order.currency,
    receipt: order.receipt,
    status: order.status,
  };
};

const verifyPaymentSignature = ({ orderId, paymentId, signature }) =>
  validatePaymentVerification(
    { order_id: orderId, payment_id: paymentId },
    signature,
    options.keySecret,
  );

const verifyWebhookSignature = (rawBody, signature) =>
  validateWebhookSignature(rawBody.toString(), signature, options.webhookSecret);

const fetchPayment = async (paymentId) => {
  const payment = await requireClient().payments.fetch(paymentId);
  return {
    id: payment.id,
    orderId: payment.order_id,
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    captured: payment.captured === true,
    method: payment.method || null,
    email: payment.email || null,
    contact: payment.contact || null,
    errorCode: payment.error_code || null,
    errorDescription: payment.error_description || null,
  };
};

const capturePayment = async ({ paymentId, amount, currency = 'INR' }) => {
  const payment = await requireClient().payments.capture(paymentId, amount, currency);
  return {
    id: payment.id,
    orderId: payment.order_id,
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    captured: payment.captured === true,
    method: payment.method || null,
  };
};

const refundPayment = async ({ paymentId, amount, notes }) => {
  const refund = await requireClient().payments.refund(paymentId, { amount, notes });
  return {
    id: refund.id,
    paymentId: refund.payment_id,
    amount: Number(refund.amount),
    currency: refund.currency,
    status: refund.status,
  };
};

module.exports = {
  provider: 'razorpay',
  createPaymentOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  fetchPayment,
  capturePayment,
  refundPayment,
};
