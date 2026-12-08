const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const controller = require('./controller');
const { slugParams, productListQuery } = require('./validation');

const router = Router();

router.get('/categories', asyncHandler(controller.listCategories));
router.get(
  '/categories/:slug',
  validate({ params: slugParams }),
  asyncHandler(controller.getCategory),
);
router.get(
  '/products',
  validate({ query: productListQuery }),
  asyncHandler(controller.listProducts),
);
router.get(
  '/products/:slug',
  validate({ params: slugParams }),
  asyncHandler(controller.getProduct),
);

module.exports = router;
