import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProductSummary } from '../models/catalog.models';
import { WishlistService } from './wishlist.service';

const product: ProductSummary = {
  id: 'product-1',
  slug: 'ceramic-lamp',
  title: 'Ceramic Lamp',
  brand: 'Atelier',
  category: { id: 'category-1', name: 'Lighting', slug: 'lighting' },
  pricePaise: 250000,
  compareAtPricePaise: null,
  discountPercent: null,
  currency: 'INR',
  inStock: true,
  stockQuantity: 4,
  isFeatured: false,
  primaryImageUrl: null,
  ratingAverage: 0,
  reviewCount: 0,
  attributes: [],
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('WishlistService', () => {
  beforeEach(() => {
    localStorage.removeItem('shophub_wishlist');
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: 'browser' }],
    });
  });

  it('toggles a piece and persists it to local storage', () => {
    const service = TestBed.inject(WishlistService);

    expect(service.toggle(product)).toBe(true);
    expect(service.has(product.id)).toBe(true);
    expect(service.count()).toBe(1);
    expect(JSON.parse(localStorage.getItem('shophub_wishlist') || '[]')).toHaveLength(1);

    expect(service.toggle(product)).toBe(false);
    expect(service.has(product.id)).toBe(false);
    expect(service.count()).toBe(0);
  });

  it('restores saved pieces when the service starts', () => {
    localStorage.setItem('shophub_wishlist', JSON.stringify([product]));

    const service = TestBed.inject(WishlistService);

    expect(service.items()).toEqual([product]);
    expect(service.count()).toBe(1);
  });
});
