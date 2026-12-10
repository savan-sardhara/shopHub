export const FREE_SHIPPING_THRESHOLD_PAISE = 200000;
export const STANDARD_SHIPPING_PAISE = 9900;

export interface OrderTotals {
  subtotalPaise: number;
  shippingPaise: number;
  totalPaise: number;
}

export const calculateTotals = (subtotalPaise: number): OrderTotals => {
  const subtotal = Math.max(0, Math.round(subtotalPaise));
  const shippingPaise =
    subtotal <= 0 || subtotal >= FREE_SHIPPING_THRESHOLD_PAISE ? 0 : STANDARD_SHIPPING_PAISE;

  return {
    subtotalPaise: subtotal,
    shippingPaise,
    totalPaise: subtotal + shippingPaise,
  };
};
