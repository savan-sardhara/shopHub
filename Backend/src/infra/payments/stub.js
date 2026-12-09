const { newId } = require('../../utils/id');

const notSupported = (operation) => {
  throw new Error(`Stub payment adapter cannot ${operation}`);
};

const createPaymentOrder = async ({ amount, currency = 'INR', receipt }) => ({
  id: `stub_${newId()}`,
  provider: 'stub',
  keyId: null,
  amount,
  currency,
  receipt,
  status: 'created',
});

const verifyPaymentSignature = async () => notSupported('verify signatures');
const verifyWebhookSignature = async () => notSupported('verify webhook signatures');
const fetchPayment = async () => notSupported('fetch payments');
const capturePayment = async () => notSupported('capture payments');
const refundPayment = async () => notSupported('refund payments');

module.exports = {
  provider: 'stub',
  createPaymentOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  fetchPayment,
  capturePayment,
  refundPayment,
};
