const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const { authRateLimiter } = require('../../middleware/rateLimit');
const controller = require('./controller');
const { registerBody, loginBody } = require('./validation');

const router = Router();

router.post('/register', authRateLimiter, validate({ body: registerBody }), asyncHandler(controller.register));
router.post('/login', authRateLimiter, validate({ body: loginBody }), asyncHandler(controller.login));
router.post('/refresh', authRateLimiter, asyncHandler(controller.refresh));
router.post('/logout', asyncHandler(controller.logout));
router.get('/me', authenticate, asyncHandler(controller.me));

module.exports = router;
