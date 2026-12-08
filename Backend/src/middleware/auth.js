const ApiError = require('../utils/ApiError');
const { verifyAccessToken, toApiUser } = require('../utils/tokens');

const readBearerToken = (req) => {
  const header = req.get('authorization');
  if (!header) {
    return null;
  }
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return null;
  }
  return token;
};

const resolveUser = (req) => {
  const token = readBearerToken(req);
  if (!token) {
    throw ApiError.unauthorized('Authentication required');
  }

  try {
    return toApiUser(verifyAccessToken(token));
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Access token expired', { code: 'token_expired' });
    }
    throw ApiError.unauthorized('Invalid access token', { code: 'invalid_token' });
  }
};

const authenticate = (req, res, next) => {
  try {
    req.user = resolveUser(req);
    next();
  } catch (error) {
    next(error);
  }
};

const optionalAuth = (req, res, next) => {
  if (!readBearerToken(req)) {
    next();
    return;
  }

  try {
    req.user = resolveUser(req);
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { authenticate, optionalAuth };
