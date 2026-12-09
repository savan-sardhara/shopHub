const config = require('../../config/env');
const razorpay = require('./razorpay');
const stubPayments = require('./stub');

const adapters = {
  razorpay,
  stub: stubPayments,
};

const payments = adapters[config.payments.driver];

module.exports = payments;
