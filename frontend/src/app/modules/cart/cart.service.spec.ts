import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { Cart } from '../../core/models/cart.models';
import { CartService } from './cart.service';

const cart: Cart = {
  id: 'cart-1',
  items: [
    {
      id: 'item-1',
      productId: 'product-1',
      slug: 'ceramic-lamp',
      title: 'Ceramic Lamp',
      brand: 'Atelier',
      imageUrl: null,
      pricePaise: 250000,
      currency: 'INR',
      quantity: 2,
      lineTotalPaise: 500000,
      stockQuantity: 4,
      maxQuantity: 4,
      inStock: true,
      available: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  itemCount: 2,
  hasUnavailable: false,
  subtotalPaise: 500000,
  shippingPaise: 0,
  totalPaise: 500000,
  currency: 'INR',
  freeShippingThresholdPaise: 200000,
  freeShippingRemainingPaise: 0,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const emptyCart: Cart = {
  ...cart,
  id: null,
  items: [],
  itemCount: 0,
  subtotalPaise: 0,
  totalPaise: 0,
  freeShippingRemainingPaise: 200000,
  updatedAt: null,
};

describe('CartService', () => {
  let service: CartService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CartService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the cart once with credentials', () => {
    service.ensureLoaded();
    service.ensureLoaded();

    const request = http.expectOne('http://localhost:3000/api/v1/cart');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ success: true, data: { cart } });

    expect(service.itemCount()).toBe(2);
    expect(service.cart()?.items[0].title).toBe('Ceramic Lamp');
  });

  it('adds an item and applies the returned cart', async () => {
    const promise = firstValueFrom(service.addItem({ productId: 'product-1', quantity: 2 }));

    const request = http.expectOne('http://localhost:3000/api/v1/cart/items');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ productId: 'product-1', quantity: 2 });
    request.flush({ success: true, data: { cart } });

    await expect(promise).resolves.toEqual(cart);
    expect(service.itemCount()).toBe(2);
  });

  it('queues a refresh requested while the first load is in flight', () => {
    service.ensureLoaded();
    service.refresh();

    const first = http.expectOne('http://localhost:3000/api/v1/cart');
    first.flush({ success: true, data: { cart: emptyCart } });

    const second = http.expectOne('http://localhost:3000/api/v1/cart');
    second.flush({ success: true, data: { cart } });
    http.expectNone('http://localhost:3000/api/v1/cart');

    expect(service.itemCount()).toBe(2);
  });

  it('clears local state after checkout', () => {
    service.ensureLoaded();
    http.expectOne('http://localhost:3000/api/v1/cart').flush({ success: true, data: { cart } });

    service.markCheckedOut();

    expect(service.cart()?.items).toEqual([]);
    expect(service.itemCount()).toBe(0);
    expect(service.cart()?.freeShippingRemainingPaise).toBe(200000);
  });
});
