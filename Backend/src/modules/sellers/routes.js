const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const controller = require('./controller');
const { applyBody, updateProfileBody } = require('./validation');

const router = Router();

router.use(authenticate);

router.post('/apply', validate({ body: applyBody }), asyncHandler(controller.apply));
router.get('/me', asyncHandler(controller.getMe));
router.patch('/me', validate({ body: updateProfileBody }), asyncHandler(controller.updateMe));

module.exports = router;
