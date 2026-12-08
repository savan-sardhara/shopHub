const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const controller = require('./controller');
const { idParams, createBody, updateBody } = require('./validation');

const router = Router();

router.get('/', asyncHandler(controller.list));
router.get('/:id', validate({ params: idParams }), asyncHandler(controller.getById));
router.post('/', validate({ body: createBody }), asyncHandler(controller.create));
router.patch(
  '/:id',
  validate({ params: idParams, body: updateBody }),
  asyncHandler(controller.update),
);
router.delete('/:id', validate({ params: idParams }), asyncHandler(controller.remove));

module.exports = router;
