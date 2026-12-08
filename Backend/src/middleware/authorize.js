const ApiError = require('../utils/ApiError');

const authorize = (...roles) => (req, res, next) => {
  if (!req.user) {
    next(ApiError.unauthorized('Authentication required'));
    return;
  }

  if (!roles.includes(req.user.role)) {
    next(ApiError.forbidden('You do not have permission to perform this action'));
    return;
  }

  next();
};

module.exports = authorize;
