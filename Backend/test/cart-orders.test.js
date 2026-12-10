const request = require('supertest');
const app = require('../app');
const { signAccessToken } = require('../src/utils/tokens');
const { calculateTotals } = require('../src/utils/pricing');
const { presentCart } = require('../src/modules/cart/presenter');
const { hashGuestToken, cartCookieOptions } = require('../src/modules/cart/cookie');
const { presentOrder } = require('../src/modules/orders/presenter');
const { addItemBody, updateItemBody } = require('../src/modules/cart/validation');
const { createOrderBody } = require('../src/modules/orders/validation');

const accessTokenFor = (role = 'customer') =>
  signAccessToken({ sub: 'user-123', role, email: 'user@example.com' });

describe('phase 3 validation', () => {
  it('defaults cart quantity and enforces the per-line maximum', () => {
    const parsed = addItemBody.parse({
      productId: '01975f6c-1111-7000-8000-000000000001',
    });
    expect(parsed.quantity).toBe(1);

    const invalid = addItemBody.safeParse({
      productId: '01975f6c-1111-7000-8000-000000000001',
      quantity: 11,
    });
    expect(invalid.success).toBe(false);
    expect(invalid.error.issues[0].path).toEqual(['quantity']);
  });

  it('requires positive cart updates and a valid address at checkout', () => {
    expect(updateItemBody.safeParse({ quantity: 0 }).success).toBe(false);
    expect(createOrderBody.safeParse({ addressId: 'not-a-uuid' }).success).toBe(false);
  });

  it('accepts optional selected bag item ids for partial checkout', () => {
    const parsed = createOrderBody.parse({
      addressId: '01975f6c-1111-7000-8000-000000000001',
      itemIds: ['01975f6c-1111-7000-8000-000000000002'],
    });
    expect(parsed.itemIds).toEqual(['01975f6c-1111-7000-8000-000000000002']);

    const invalid = createOrderBody.safeParse({
      addressId: '01975f6c-1111-7000-8000-000000000001',
      itemIds: ['not-a-uuid'],
    });
    expect(invalid.success).toBe(false);
    expect(invalid.error.issues[0].path).toEqual(['itemIds', 0]);
  });

  it('rejects more than 50 selected bag items', () => {
    const itemIds = Array.from(
      { length: 51 },
      (_, index) => `01975f6c-1111-7000-8000-${String(index).padStart(12, '0')}`,
    );
    expect(
      createOrderBody.safeParse({
        addressId: '01975f6c-1111-7000-8000-000000000001',
        itemIds,
      }).success,
    ).toBe(false);
  });
});

describe('phase 3 pricing', () => {
  it('charges standard shipping below the threshold', () => {
    expect(calculateTotals(150000)).toEqual({
      subtotalPaise: 150000,
      shippingPaise: 9900,
      totalPaise: 159900,
      currency: 'INR',
      freeShippingThresholdPaise: 200000,
    });
  });

  it('waives shipping at the threshold and on empty carts', () => {
    expect(calculateTotals(200000).shippingPaise).toBe(0);
    expect(calculateTotals(0)).toMatchObject({ shippingPaise: 0, totalPaise: 0 });
  });
});

describe('phase 3 presenters', () => {
  const baseItem = {
    id: 'item-1',
    product_id: 'product-1',
    product_slug: 'linen-throw',
    product_title: 'Handwoven linen throw',
    product_brand: 'Loom & Field',
    primary_image_key: 'products/seed/linen-throw-1.svg',
    price_paise: 10000,
    currency: 'INR',
    stock_quantity: 5,
    product_status: 'active',
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
  };

  it('maps available and unavailable cart lines into totals', () => {
    const cart = presentCart(
      { id: 'cart-1', updated_at: new Date('2026-01-01T00:00:00.000Z') },
      [
        { ...baseItem, quantity: 2 },
        {
          ...baseItem,
          id: 'item-2',
          product_id: 'product-2',
          stock_quantity: 0,
          quantity: 1,
        },
      ],
    );

    expect(cart.items[0]).toMatchObject({
      available: true,
      lineTotalPaise: 20000,
      maxQuantity: 5,
    });
    expect(cart.items[1].available).toBe(false);
    expect(cart.itemCount).toBe(2);
    expect(cart.hasUnavailable).toBe(true);
    expect(cart).toMatchObject({
      subtotalPaise: 20000,
      shippingPaise: 9900,
      totalPaise: 29900,
    });
  });

  it('maps an order snapshot without storage keys', () => {
    const order = presentOrder(
      {
        id: 'order-1',
        order_number: 'SH-ABC123',
        status: 'placed',
        payment_status: 'pending',
        currency: 'INR',
        subtotal_paise: 20000,
        shipping_paise: 9900,
        total_paise: 29900,
        item_count: 2,
        shipping_address: {
          label: 'Home',
          fullName: 'Asha Verma',
          phone: '+919800000005',
          line1: '14, Palm Grove Road',
          line2: null,
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          country: 'IN',
        },
        placed_at: new Date('2026-01-01T00:00:00.000Z'),
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        updated_at: new Date('2026-01-01T00:00:00.000Z'),
      },
      [
        {
          id: 'order-item-1',
          product_id: 'product-1',
          product_slug: 'linen-throw',
          title: 'Handwoven linen throw',
          brand: 'Loom & Field',
          image_key: 'products/seed/linen-throw-1.svg',
          unit_price_paise: 10000,
          quantity: 2,
          line_total_paise: 20000,
        },
      ],
      [
        {
          id: 'history-1',
          from_status: null,
          to_status: 'placed',
          note: 'Order placed',
          created_at: new Date('2026-01-01T00:00:00.000Z'),
        },
      ],
    );

    expect(order.shippingAddress.postalCode).toBe('560038');
    expect(order.items[0]).toMatchObject({ quantity: 2, lineTotalPaise: 20000 });
    expect(order.items[0]).not.toHaveProperty('image_key');
    expect(order.statusHistory[0].toStatus).toBe('placed');
  });
});

describe('phase 3 routes', () => {
  it('returns an empty guest bag without creating a cart', async () => {
    const response = await request(app).get('/api/v1/cart');
    expect(response.status).toBe(200);
    expect(response.body.data.cart).toMatchObject({ items: [], itemCount: 0, totalPaise: 0 });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('validates cart writes before resolving a guest cart', async () => {
    const addResponse = await request(app).post('/api/v1/cart/items').send({ quantity: 0 });
    expect(addResponse.status).toBe(400);
    expect(addResponse.body.error.details.map((issue) => issue.path[1])).toEqual([
      'productId',
      'quantity',
    ]);

    const updateResponse = await request(app)
      .patch('/api/v1/cart/items/not-a-uuid')
      .send({ quantity: 1 });
    expect(updateResponse.status).toBe(400);
    expect(updateResponse.body.error.details.map((issue) => issue.path[1])).toEqual(['id']);
  });

  it('protects order history and validates order requests', async () => {
    const unauthorized = await request(app).get('/api/v1/orders');
    expect(unauthorized.status).toBe(401);

    const badId = await request(app)
      .get('/api/v1/orders/not-a-uuid')
      .set('authorization', `Bearer ${accessTokenFor()}`);
    expect(badId.status).toBe(400);
    expect(badId.body.error.details[0].path).toEqual(['params', 'id']);

    const badBody = await request(app)
      .post('/api/v1/orders')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({});
    expect(badBody.status).toBe(400);
    expect(badBody.body.error.details[0].path).toEqual(['body', 'addressId']);
  });
});

describe('cart cookie security', () => {
  it('hashes guest tokens and uses an httpOnly path-scoped cookie', () => {
    const hash = hashGuestToken('guest-token');
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain('guest-token');
    expect(cartCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/v1',
    });
  });
});
