const config = require('../../config/env');
const stubPayments = require('./stub');

const adapters = {
  stub: stubPayments,
};

const payments = adapters[config.payments.driver];

module.exports = payments;
