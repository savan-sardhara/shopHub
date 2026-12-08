const { rateLimit } = require('express-rate-limit');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const apiRateLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.max,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => config.isTest,
  handler: (req, res, next) => {
    next(ApiError.tooManyRequests('Too many requests, please try again later'));
  },
});

module.exports = apiRateLimiter;
