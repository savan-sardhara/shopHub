const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { optionalAuth } = require('../../middleware/auth');
const controller = require('./controller');
const { addItemBody, updateItemBody, cartItemParams } = require('./validation');

const router = Router();

router.use(optionalAuth);

router.get('/', asyncHandler(controller.getCart));
router.delete('/', asyncHandler(controller.clearCart));
router.post('/items', validate({ body: addItemBody }), asyncHandler(controller.addItem));
router.patch(
  '/items/:id',
  validate({ params: cartItemParams, body: updateItemBody }),
  asyncHandler(controller.updateItem),
);
router.delete(
  '/items/:id',
  validate({ params: cartItemParams }),
  asyncHandler(controller.removeItem),
);

module.exports = router;
