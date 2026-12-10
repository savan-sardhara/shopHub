const { z } = require('zod');
const { orderParams } = require('../orders/validation');

const returnStatus = z.enum(['requested', 'approved', 'rejected', 'refunded']);

const createReturnBody = z.object({
  orderItemId: z.string().uuid('must be a valid order item id'),
  reason: z.string().trim().min(5, 'Add a short reason').max(160),
  comment: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(1000).optional(),
  ),
});

const returnListQuery = z.object({
  status: returnStatus.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const returnParams = z.object({
  id: z.string().uuid('must be a valid return id'),
});

const updateReturnStatusBody = z
  .object({
    status: z.enum(['approved', 'rejected']),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === 'rejected' && (!value.note || value.note.length < 5)) {
      ctx.addIssue({
        code: 'custom',
        path: ['note'],
        message: 'Add a short note explaining the decision',
      });
    }
  });

module.exports = {
  orderParams,
  createReturnBody,
  returnListQuery,
  returnParams,
  updateReturnStatusBody,
};
