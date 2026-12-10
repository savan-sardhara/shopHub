const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const controller = require('./controller');
const { eventsBody } = require('./validation');

const router = Router();

router.post('/events', validate({ body: eventsBody }), asyncHandler(controller.recordEvents));

module.exports = router;
