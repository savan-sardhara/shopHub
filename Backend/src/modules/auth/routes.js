const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/auth');
const { authRateLimiter } = require('../../middleware/rateLimit');
const controller = require('./controller');
const {
  registerBody,
  loginBody,
  forgotPasswordBody,
  resetPasswordBody,
  verifyEmailBody,
  resendVerificationBody,
} = require('./validation');

const router = Router();

router.post(
  '/register',
  authRateLimiter,
  validate({ body: registerBody }),
  asyncHandler(controller.register),
);
router.post(
  '/login',
  authRateLimiter,
  validate({ body: loginBody }),
  asyncHandler(controller.login),
);
router.post('/refresh', authRateLimiter, asyncHandler(controller.refresh));
router.post('/logout', asyncHandler(controller.logout));
router.get('/me', authenticate, asyncHandler(controller.me));
router.post(
  '/forgot-password',
  authRateLimiter,
  validate({ body: forgotPasswordBody }),
  asyncHandler(controller.forgotPassword),
);
router.post(
  '/reset-password',
  authRateLimiter,
  validate({ body: resetPasswordBody }),
  asyncHandler(controller.resetPassword),
);
router.post(
  '/verify-email',
  authRateLimiter,
  validate({ body: verifyEmailBody }),
  asyncHandler(controller.verifyEmail),
);
router.post(
  '/resend-verification',
  authRateLimiter,
  validate({ body: resendVerificationBody }),
  asyncHandler(controller.resendVerification),
);

module.exports = router;
