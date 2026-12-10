import { calculateTotals, FREE_SHIPPING_THRESHOLD_PAISE, STANDARD_SHIPPING_PAISE } from './pricing';

describe('calculateTotals', () => {
  it('adds standard shipping below the free-shipping threshold', () => {
    expect(calculateTotals(FREE_SHIPPING_THRESHOLD_PAISE - 1)).toEqual({
      subtotalPaise: FREE_SHIPPING_THRESHOLD_PAISE - 1,
      shippingPaise: STANDARD_SHIPPING_PAISE,
      totalPaise: FREE_SHIPPING_THRESHOLD_PAISE - 1 + STANDARD_SHIPPING_PAISE,
    });
  });

  it('waives shipping at the threshold and for empty totals', () => {
    expect(calculateTotals(FREE_SHIPPING_THRESHOLD_PAISE).shippingPaise).toBe(0);
    expect(calculateTotals(0)).toEqual({
      subtotalPaise: 0,
      shippingPaise: 0,
      totalPaise: 0,
    });
  });

  it('rounds subtotal paise and never goes negative', () => {
    expect(calculateTotals(1999.6).subtotalPaise).toBe(2000);
    expect(calculateTotals(-500).subtotalPaise).toBe(0);
  });
});
