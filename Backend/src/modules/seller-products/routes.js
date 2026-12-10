const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const {
  createProductBody,
  updateProductBody,
  productParams,
  listQuery,
  uploadBody,
} = require('./validation');

const router = Router();

router.use(authenticate, authorize('seller'));

router.get('/products', validate({ query: listQuery }), asyncHandler(controller.list));
router.post('/products', validate({ body: createProductBody }), asyncHandler(controller.create));
router.get('/products/stats', asyncHandler(controller.stats));
router.get('/products/:id', validate({ params: productParams }), asyncHandler(controller.get));
router.patch(
  '/products/:id',
  validate({ params: productParams, body: updateProductBody }),
  asyncHandler(controller.update),
);
router.delete(
  '/products/:id',
  validate({ params: productParams }),
  asyncHandler(controller.archive),
);
router.post('/uploads', validate({ body: uploadBody }), asyncHandler(controller.presignImage));

module.exports = router;
