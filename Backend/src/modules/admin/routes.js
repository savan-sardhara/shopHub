const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const {
  listQuery,
  sellerParams,
  sellerMessageBody,
  moderateBody,
} = require('../sellers/validation');
const { dashboardQuery } = require('./validation');
const {
  categoryIdParams,
  createCategoryBody,
  updateCategoryBody,
  adminProductListQuery,
  productIdParams,
  featureProductBody,
  updateHomepageBody,
  uploadBody,
} = require('./catalog.validation');

const router = Router();

router.use(authenticate, authorize('admin'));

router.get(
  '/dashboard',
  validate({ query: dashboardQuery }),
  asyncHandler(controller.getDashboard),
);
router.get('/sellers', validate({ query: listQuery }), asyncHandler(controller.listSellers));
router.get('/sellers/:id', validate({ params: sellerParams }), asyncHandler(controller.getSeller));
router.patch(
  '/sellers/:id',
  validate({ params: sellerParams, body: moderateBody }),
  asyncHandler(controller.moderateSeller),
);
router.get(
  '/sellers/:id/messages',
  validate({ params: sellerParams }),
  asyncHandler(controller.listSellerMessages),
);
router.post(
  '/sellers/:id/messages',
  validate({ params: sellerParams, body: sellerMessageBody }),
  asyncHandler(controller.sendSellerMessage),
);

router.get('/categories', asyncHandler(controller.listCategories));
router.post(
  '/categories',
  validate({ body: createCategoryBody }),
  asyncHandler(controller.createCategory),
);
router.patch(
  '/categories/:id',
  validate({ params: categoryIdParams, body: updateCategoryBody }),
  asyncHandler(controller.updateCategory),
);

router.get(
  '/products',
  validate({ query: adminProductListQuery }),
  asyncHandler(controller.listProducts),
);
router.patch(
  '/products/:id/featured',
  validate({ params: productIdParams, body: featureProductBody }),
  asyncHandler(controller.updateProductFeatured),
);
router.delete(
  '/products/:id',
  validate({ params: productIdParams }),
  asyncHandler(controller.archiveProduct),
);

router.get('/homepage', asyncHandler(controller.getHomepage));
router.patch(
  '/homepage',
  validate({ body: updateHomepageBody }),
  asyncHandler(controller.updateHomepage),
);

router.post('/uploads', validate({ body: uploadBody }), asyncHandler(controller.presignUpload));

module.exports = router;
