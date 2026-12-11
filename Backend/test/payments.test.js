const request = require('supertest');
const app = require('../app');
const config = require('../src/config/env');
const paymentsService = require('../src/modules/payments/service');
const { signAccessToken } = require('../src/utils/tokens');
const { cancelOrderBody, createOrderBody } = require('../src/modules/orders/validation');
const { verifyPaymentBody } = require('../src/modules/payments/validation');

const accessTokenFor = (role = 'customer') =>
  signAccessToken({ sub: 'user-123', role, email: 'user@example.com' });

describe('phase 4 payment limits', () => {
  const originalDriver = config.payments.driver;
  const originalMax = config.payments.razorpay.maxOrderAmountPaise;

  afterEach(() => {
    config.payments.driver = originalDriver;
    config.payments.razorpay.maxOrderAmountPaise = originalMax;
  });

  it('rejects order totals above the configured Razorpay limit', () => {
    config.payments.driver = 'razorpay';
    config.payments.razorpay.maxOrderAmountPaise = 50_000_000;

    expect(() => paymentsService.assertPaymentAmountSupported(50_000_000)).not.toThrow();
    expect(() => paymentsService.assertPaymentAmountSupported(50_000_001)).toThrow(
      'exceeds the ₹5,00,000 limit for online card payments',
    );
  });

  it('does not apply the Razorpay limit to the stub driver', () => {
    config.payments.driver = 'stub';
    expect(() => paymentsService.assertPaymentAmountSupported(99_999_999)).not.toThrow();
  });
});

describe('phase 4 validation', () => {
  it('requires razorpay verification fields', () => {
    const invalid = verifyPaymentBody.safeParse({});
    expect(invalid.success).toBe(false);
    expect(invalid.error.issues.map((issue) => issue.path[0])).toEqual([
      'razorpayOrderId',
      'razorpayPaymentId',
      'razorpaySignature',
    ]);
  });

  it('accepts an optional cancellation reason within the limit', () => {
    expect(cancelOrderBody.parse({})).toEqual({});
    expect(cancelOrderBody.safeParse({ reason: 'x'.repeat(501) }).success).toBe(false);
    expect(createOrderBody.safeParse({ addressId: 'not-a-uuid' }).success).toBe(false);
  });
});

describe('phase 4 routes', () => {
  it('requires authentication to verify a payment', async () => {
    const response = await request(app).post('/api/v1/payments/verify').send({});
    expect(response.status).toBe(401);
  });

  it('validates a verification payload after authentication', async () => {
    const response = await request(app)
      .post('/api/v1/payments/verify')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({});
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['body', 'razorpayOrderId']);
  });

  it('requires authentication and a valid order id to start a payment', async () => {
    const unauthenticated = await request(app).post('/api/v1/orders/not-a-uuid/payments').send({});
    expect(unauthenticated.status).toBe(401);

    const invalid = await request(app)
      .post('/api/v1/orders/not-a-uuid/payments')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({});
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details[0].path).toEqual(['params', 'id']);
  });

  it('rejects a webhook without a valid signature before touching the database', async () => {
    const response = await request(app)
      .post('/api/v1/payments/webhook')
      .set('content-type', 'application/json')
      .send({ event: 'payment.captured' });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Invalid webhook signature');
  });
});
