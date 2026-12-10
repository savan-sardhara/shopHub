const request = require('supertest');
const app = require('../app');
const { signAccessToken } = require('../src/utils/tokens');
const {
  presentSellerOrderSummary,
  presentSellerPayment,
  presentSellerRefund,
  presentSellerOrderStats,
} = require('../src/modules/seller-orders/presenter');
const {
  listQuery,
  paymentListQuery,
  refundListQuery,
  updateStatusBody,
  refundBody,
} = require('../src/modules/seller-orders/validation');

const accessTokenFor = (role = 'seller') =>
  signAccessToken({ sub: 'user-123', role, email: 'seller@example.com' });

const orderRow = {
  id: '01975f6c-4444-7000-8000-000000000001',
  order_number: 'SH-01A25C698D',
  status: 'confirmed',
  payment_status: 'paid',
  currency: 'INR',
  seller_subtotal_paise: '145000',
  seller_item_count: '2',
  seller_line_count: '2',
  all_line_count: '2',
  subtotal_paise: '145000',
  shipping_paise: '9900',
  total_paise: '154900',
  item_count: '2',
  customer_name: 'Asha Verma',
  customer_email: 'customer@example.com',
  placed_at: new Date('2026-12-10T01:37:00.000Z'),
  created_at: new Date('2026-12-10T01:35:00.000Z'),
  updated_at: new Date('2026-12-10T01:39:00.000Z'),
  preview_title: 'Test Stoneware Cup',
  preview_image_key: 'products/test-cup.png',
};

describe('seller order validation', () => {
  it('defaults order list pagination', () => {
    expect(listQuery.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paymentListQuery.parse({})).toEqual({ page: 1, limit: 20 });
    expect(refundListQuery.parse({})).toEqual({ page: 1, limit: 20 });
  });

  it('accepts only seller-actionable statuses', () => {
    expect(updateStatusBody.safeParse({ status: 'packed' }).success).toBe(true);
    expect(updateStatusBody.safeParse({ status: 'cancelled' }).success).toBe(false);
    expect(updateStatusBody.safeParse({ status: 'placed' }).success).toBe(false);
  });

  it('requires a meaningful refund reason', () => {
    expect(refundBody.safeParse({ reason: 'No' }).success).toBe(false);
    expect(refundBody.safeParse({ reason: 'Customer cancelled before dispatch' }).success).toBe(
      true,
    );
  });
});

describe('seller order presenter', () => {
  it('maps the seller order summary and detects full ownership', () => {
    const order = presentSellerOrderSummary(orderRow);

    expect(order.orderNumber).toBe('SH-01A25C698D');
    expect(order.sellerSubtotalPaise).toBe(145000);
    expect(order.orderTotalPaise).toBe(154900);
    expect(order.isFullyOwned).toBe(true);
    expect(order.placedAt).toBe('2026-12-10T01:37:00.000Z');
    expect(order.preview.title).toBe('Test Stoneware Cup');
    expect(order.preview.imageUrl).toContain('products/test-cup.png');
  });

  it('marks mixed-seller orders as not fully owned', () => {
    const order = presentSellerOrderSummary({
      ...orderRow,
      seller_line_count: '1',
      all_line_count: '2',
    });

    expect(order.isFullyOwned).toBe(false);
  });

  it('maps payment and refund visibility', () => {
    const payment = presentSellerPayment({
      id: 'payment-1',
      order_id: orderRow.id,
      order_number: orderRow.order_number,
      provider: 'razorpay',
      provider_payment_id: 'pay_123',
      amount_paise: '154900',
      currency: 'INR',
      status: 'captured',
      method: 'card',
      captured_at: new Date('2026-12-10T01:37:00.000Z'),
      created_at: new Date('2026-12-10T01:36:00.000Z'),
      order_status: 'confirmed',
      order_payment_status: 'paid',
      customer_name: 'Asha Verma',
      seller_subtotal_paise: '145000',
      seller_item_count: '2',
      refunded_paise: '0',
    });

    expect(payment.providerPaymentId).toBe('pay_123');
    expect(payment.amountPaise).toBe(154900);
    expect(payment.sellerSubtotalPaise).toBe(145000);
    expect(payment.capturedAt).toBe('2026-12-10T01:37:00.000Z');

    const refund = presentSellerRefund({
      id: 'refund-1',
      payment_id: 'payment-1',
      order_id: orderRow.id,
      order_number: orderRow.order_number,
      provider_refund_id: 'rfnd_123',
      amount_paise: '154900',
      status: 'pending',
      reason: 'Customer requested cancellation',
      method: 'card',
      processed_at: null,
      created_at: new Date('2026-12-10T01:40:00.000Z'),
      order_status: 'cancelled',
      customer_name: 'Asha Verma',
      seller_subtotal_paise: '145000',
    });

    expect(refund.providerRefundId).toBe('rfnd_123');
    expect(refund.status).toBe('pending');
    expect(refund.processedAt).toBeNull();
  });

  it('maps aggregate order stats', () => {
    const stats = presentSellerOrderStats({
      total_orders: '4',
      open_orders: '1',
      delivered_orders: '2',
      cancelled_orders: '1',
      sales_paise: '420000',
      open_value_paise: '145000',
      pending_refunds: '1',
      refunded_paise: '154900',
    });

    expect(stats).toEqual({
      totalOrders: 4,
      openOrders: 1,
      deliveredOrders: 2,
      cancelledOrders: 1,
      salesPaise: 420000,
      openValuePaise: 145000,
      pendingRefunds: 1,
      refundedPaise: 154900,
    });
  });
});

describe('seller order routes', () => {
  it('requires authentication', async () => {
    const response = await request(app).get('/api/v1/seller/orders');
    expect(response.status).toBe(401);
  });

  it('rejects non-seller roles', async () => {
    const response = await request(app)
      .get('/api/v1/seller/orders')
      .set('authorization', `Bearer ${accessTokenFor('customer')}`);
    expect(response.status).toBe(403);
  });

  it('validates filters before touching the database', async () => {
    const response = await request(app)
      .get('/api/v1/seller/orders?status=unknown')
      .set('authorization', `Bearer ${accessTokenFor()}`);
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['query', 'status']);
  });

  it('validates fulfilment transitions', async () => {
    const response = await request(app)
      .patch('/api/v1/seller/orders/01975f6c-4444-7000-8000-000000000001/status')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({ status: 'cancelled' });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['body', 'status']);
  });

  it('validates refund reasons', async () => {
    const response = await request(app)
      .post('/api/v1/seller/orders/01975f6c-4444-7000-8000-000000000001/refund')
      .set('authorization', `Bearer ${accessTokenFor()}`)
      .send({ reason: 'No' });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['body', 'reason']);
  });
});
