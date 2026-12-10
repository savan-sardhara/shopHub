const { z } = require('zod');

const orderStatus = z.enum([
  'pending_payment',
  'placed',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
]);
const paymentStatus = z.enum([
  'created',
  'authorized',
  'captured',
  'failed',
  'expired',
  'refunded',
]);
const refundStatus = z.enum(['pending', 'processed', 'failed']);

const listQuery = z.object({
  status: orderStatus.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const paymentListQuery = z.object({
  status: paymentStatus.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const refundListQuery = z.object({
  status: refundStatus.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const orderParams = z.object({
  id: z.string().uuid('must be a valid order id'),
});

const updateStatusBody = z.object({
  status: z.enum(['confirmed', 'packed', 'shipped', 'delivered']),
  note: z.string().trim().max(300).optional(),
});

const refundBody = z.object({
  reason: z.string().trim().min(5).max(300),
});

module.exports = {
  listQuery,
  paymentListQuery,
  refundListQuery,
  orderParams,
  updateStatusBody,
  refundBody,
};
