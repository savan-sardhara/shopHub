const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const controller = require('./controller');
const {
  updateProfileBody,
  createAddressBody,
  updateAddressBody,
  addressParams,
} = require('../auth/validation');

const router = Router();

router.use(authenticate);

router.get('/me', asyncHandler(controller.getMe));
router.patch('/me', validate({ body: updateProfileBody }), asyncHandler(controller.updateMe));

router.get('/me/addresses', asyncHandler(controller.listAddresses));
router.post(
  '/me/addresses',
  validate({ body: createAddressBody }),
  asyncHandler(controller.createAddress),
);
router.patch(
  '/me/addresses/:id',
  validate({ params: addressParams, body: updateAddressBody }),
  asyncHandler(controller.updateAddress),
);
router.delete(
  '/me/addresses/:id',
  validate({ params: addressParams }),
  asyncHandler(controller.deleteAddress),
);

module.exports = router;
