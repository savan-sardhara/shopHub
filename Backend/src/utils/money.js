const ApiError = require('./ApiError');

const toPaise = (rupees) => {
  const amount = typeof rupees === 'string' ? Number(rupees.replace(/,/g, '')) : Number(rupees);
  if (!Number.isFinite(amount)) {
    throw ApiError.badRequest('amount must be a finite number');
  }
  return Math.round(amount * 100);
};

const formatINR = (paise) => {
  const value = Number(paise);
  if (!Number.isFinite(value)) {
    throw ApiError.badRequest('paise must be a finite number');
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value / 100);
};

module.exports = { toPaise, formatINR };
