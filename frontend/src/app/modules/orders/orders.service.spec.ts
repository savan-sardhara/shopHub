import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { OrderDetail, OrderSummary } from '../../core/models/order.models';
import { OrdersService } from './orders.service';

const summary: OrderSummary = {
  id: '0193f5b1-8b8e-7af1-9f0b-6c9a4f1e2d3c',
  orderNumber: 'SH-0193F5B18B',
  status: 'placed',
  paymentStatus: 'pending',
  currency: 'INR',
  subtotalPaise: 250000,
  shippingPaise: 9900,
  totalPaise: 259900,
  itemCount: 1,
  paymentExpiresAt: null,
  placedAt: '2026-01-01T00:00:00.000Z',
  preview: { title: 'Ceramic Lamp', imageUrl: null },
};

const order: OrderDetail = {
  ...summary,
  shippingAddress: {
    label: 'Home',
    fullName: 'Asha Verma',
    phone: '+919800000005',
    line1: '12 Studio Lane',
    line2: null,
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560001',
    country: 'IN',
  },
  items: [
    {
      id: 'item-1',
      productId: 'product-1',
      slug: 'ceramic-lamp',
      title: 'Ceramic Lamp',
      brand: 'Atelier',
      imageUrl: null,
      unitPricePaise: 250000,
      quantity: 1,
      lineTotalPaise: 250000,
      seller: null,
    },
  ],
  statusHistory: [
    {
      id: 'history-1',
      fromStatus: null,
      toStatus: 'placed',
      note: 'Order placed',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('OrdersService', () => {
  let service: OrdersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OrdersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates an order with the guest cart cookie attached', async () => {
    const promise = firstValueFrom(service.createOrder({ addressId: 'address-1' }));

    const request = http.expectOne('http://localhost:3000/api/v1/orders');
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ addressId: 'address-1' });
    request.flush({ success: true, data: { order, payment: null } });

    await expect(promise).resolves.toEqual({ order, payment: null });
  });

  it('lists orders with pagination metadata', async () => {
    const promise = firstValueFrom(service.listOrders({ page: 2, limit: 10 }));

    const request = http.expectOne(
      (candidate) =>
        candidate.url === 'http://localhost:3000/api/v1/orders' && candidate.method === 'GET',
    );
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('limit')).toBe('10');
    request.flush({
      success: true,
      data: [summary],
      meta: { page: 2, limit: 10, total: 11, totalPages: 2 },
    });

    await expect(promise).resolves.toEqual({
      items: [summary],
      meta: { page: 2, limit: 10, total: 11, totalPages: 2 },
    });
  });

  it('loads a single order by id', async () => {
    const promise = firstValueFrom(service.getOrder(order.id));

    const request = http.expectOne(`http://localhost:3000/api/v1/orders/${order.id}`);
    request.flush({ success: true, data: { order } });

    await expect(promise).resolves.toEqual(order);
  });
});

describe('OrdersService payments', () => {
  let service: OrdersService;
  let http: HttpTestingController;

  const session = {
    provider: 'razorpay',
    keyId: 'rzp_test_example',
    providerOrderId: 'order_test123',
    amountPaise: 259900,
    currency: 'INR',
    name: 'ShopHub',
    description: 'Order SH-0193F5B18B',
    prefill: { name: 'Asha Verma', email: 'asha@example.com', contact: '+919800000005' },
    notes: { orderId: order.id, orderNumber: order.orderNumber },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OrdersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a payment session for an order', async () => {
    const promise = firstValueFrom(service.createPayment(order.id));

    const request = http.expectOne(`http://localhost:3000/api/v1/orders/${order.id}/payments`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    request.flush({ success: true, data: { order, payment: session } });

    await expect(promise).resolves.toEqual({ order, payment: session });
  });

  it('verifies a razorpay payment', async () => {
    const payload = {
      razorpayOrderId: 'order_test123',
      razorpayPaymentId: 'pay_test123',
      razorpaySignature: 'signature',
    };
    const promise = firstValueFrom(service.verifyPayment(payload));

    const request = http.expectOne('http://localhost:3000/api/v1/payments/verify');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({ success: true, data: { order } });

    await expect(promise).resolves.toEqual(order);
  });

  it('cancels an order with a reason', async () => {
    const promise = firstValueFrom(service.cancelOrder(order.id, 'Changed my mind'));

    const request = http.expectOne(`http://localhost:3000/api/v1/orders/${order.id}/cancel`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ reason: 'Changed my mind' });
    request.flush({ success: true, data: { order } });

    await expect(promise).resolves.toEqual(order);
  });
});
