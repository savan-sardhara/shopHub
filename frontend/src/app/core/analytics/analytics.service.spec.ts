import { normalizeAnalyticsPath } from './analytics.service';

describe('normalizeAnalyticsPath', () => {
  it('strips query strings and hashes', () => {
    expect(normalizeAnalyticsPath('/shop?category=lighting#top')).toBe('/shop');
  });

  it('normalizes product, order, and store details', () => {
    expect(normalizeAnalyticsPath('/product/stoneware-cup')).toBe('/product/:slug');
    expect(normalizeAnalyticsPath('/orders/01975f6c-4444-7000-8000-000000000001')).toBe(
      '/orders/:id',
    );
    expect(normalizeAnalyticsPath('/store/mitti-and-loomee')).toBe('/store/:slug');
  });

  it('skips admin and seller traffic', () => {
    expect(normalizeAnalyticsPath('/admin')).toBeNull();
    expect(normalizeAnalyticsPath('/seller/orders')).toBeNull();
  });
});
