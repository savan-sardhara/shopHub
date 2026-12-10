const { roundTo } = require('./random');

const toPaise = (usdPrice) => Math.max(100, Math.round(Number(usdPrice) * 100) * 100);

const compareAtPaise = (pricePaise, discountPercentage) => {
  const discount = Number(discountPercentage);
  if (!discount || discount < 3) {
    return null;
  }
  const original = pricePaise / (1 - Math.min(discount, 45) / 100);
  const rounded = roundTo(original, 10000);
  return rounded > pricePaise ? rounded : null;
};

const formatInr = (paise) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(paise) / 100);

module.exports = { toPaise, compareAtPaise, formatInr };
