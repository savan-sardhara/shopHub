const { z } = require('zod');

const createOrderBody = z.object({
  addressId: z.string().uuid('must be a valid address id'),
  itemIds: z.array(z.string().uuid('must be a valid bag item id')).max(50).optional(),
});

const cancelOrderBody = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .default({});

const orderParams = z.object({
  id: z.string().uuid('must be a valid order id'),
});

const orderListQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

module.exports = { createOrderBody, cancelOrderBody, orderParams, orderListQuery };
