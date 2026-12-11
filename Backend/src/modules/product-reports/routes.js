const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const authorize = require('../../middleware/authorize');
const controller = require('./controller');
const {
  slugParams,
  createReportBody,
  reportListQuery,
  reportParams,
  updateReportBody,
} = require('./validation');

const router = Router();

router.post(
  '/products/:slug/reports',
  authenticate,
  validate({ params: slugParams, body: createReportBody }),
  asyncHandler(controller.createReport),
);

router.get(
  '/seller/reports',
  authenticate,
  authorize('seller'),
  validate({ query: reportListQuery }),
  asyncHandler(controller.listSellerReports),
);

router.get(
  '/admin/reports',
  authenticate,
  authorize('admin'),
  validate({ query: reportListQuery }),
  asyncHandler(controller.listAdminReports),
);

router.patch(
  '/admin/reports/:id',
  authenticate,
  authorize('admin'),
  validate({ params: reportParams, body: updateReportBody }),
  asyncHandler(controller.updateReport),
);

module.exports = router;
