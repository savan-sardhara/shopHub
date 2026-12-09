const { z } = require('zod');
const { MAX_CART_QUANTITY } = require('../../utils/pricing');

const quantity = z.coerce
  .number()
  .int()
  .min(1, 'must be at least 1')
  .max(MAX_CART_QUANTITY, `must be ${MAX_CART_QUANTITY} or fewer`);

const addItemBody = z.object({
  productId: z.string().uuid('must be a valid product id'),
  quantity: quantity.default(1),
});

const updateItemBody = z.object({
  quantity,
});

const cartItemParams = z.object({
  id: z.string().uuid('must be a valid cart item id'),
});

module.exports = { addItemBody, updateItemBody, cartItemParams };
