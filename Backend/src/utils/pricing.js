const FREE_SHIPPING_THRESHOLD_PAISE = 200000;
const STANDARD_SHIPPING_PAISE = 9900;
const MAX_CART_QUANTITY = 10;
const CURRENCY = 'INR';

const calculateTotals = (subtotalPaise) => {
  const subtotal = Number(subtotalPaise);
  const shippingPaise =
    subtotal <= 0
      ? 0
      : subtotal >= FREE_SHIPPING_THRESHOLD_PAISE
        ? 0
        : STANDARD_SHIPPING_PAISE;

  return {
    subtotalPaise: subtotal,
    shippingPaise,
    totalPaise: subtotal + shippingPaise,
    currency: CURRENCY,
    freeShippingThresholdPaise: FREE_SHIPPING_THRESHOLD_PAISE,
  };
};

module.exports = {
  FREE_SHIPPING_THRESHOLD_PAISE,
  STANDARD_SHIPPING_PAISE,
  MAX_CART_QUANTITY,
  CURRENCY,
  calculateTotals,
};
