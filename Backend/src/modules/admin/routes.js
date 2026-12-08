const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const { listQuery, sellerParams, moderateBody } = require('../sellers/validation');

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/sellers', validate({ query: listQuery }), asyncHandler(controller.listSellers));
router.patch(
  '/sellers/:id',
  validate({ params: sellerParams, body: moderateBody }),
  asyncHandler(controller.moderateSeller),
);

module.exports = router;
