import { PricePipe } from './price.pipe';

describe('PricePipe', () => {
  const pipe = new PricePipe();

  it('formats paise as Indian rupees', () => {
    expect(pipe.transform(1499900)).toBe('₹14,999');
    expect(pipe.transform(149999)).toBe('₹1,499.99');
  });

  it('handles empty values', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform(Number.NaN)).toBe('');
  });
});
