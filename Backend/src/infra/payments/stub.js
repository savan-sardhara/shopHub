const { newId } = require('../../utils/id');

const createPaymentOrder = async ({ amount, currency = 'INR', receipt }) => ({
  id: `stub_${newId()}`,
  provider: 'stub',
  amount,
  currency,
  receipt,
  status: 'created',
});

const verifyPaymentSignature = async () => {
  throw new Error('Stub payment adapter cannot verify signatures');
};

module.exports = { createPaymentOrder, verifyPaymentSignature };
