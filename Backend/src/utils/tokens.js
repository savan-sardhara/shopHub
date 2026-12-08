const jwt = require('jsonwebtoken');
const config = require('../config/env');

const baseOptions = {
  issuer: config.auth.issuer,
  audience: config.auth.audience,
};

const TTL_UNITS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

const ttlToMs = (value) => {
  const match = /^(\d+)\s*([smhd])$/.exec(String(value).trim());
  if (!match) {
    return 7 * TTL_UNITS.d;
  }
  return Number(match[1]) * TTL_UNITS[match[2]];
};

const signAccessToken = (payload) =>
  jwt.sign({ ...payload, type: 'access' }, config.auth.accessSecret, {
    ...baseOptions,
    expiresIn: config.auth.accessTtl,
  });

const signRefreshToken = (payload) =>
  jwt.sign({ ...payload, type: 'refresh' }, config.auth.refreshSecret, {
    ...baseOptions,
    expiresIn: config.auth.refreshTtl,
  });

const verifyTypedToken = (token, secret, expectedType) => {
  const payload = jwt.verify(token, secret, baseOptions);
  if (payload.type !== expectedType) {
    const error = new Error('Invalid token type');
    error.name = 'JsonWebTokenError';
    throw error;
  }
  return payload;
};

const verifyAccessToken = (token) =>
  verifyTypedToken(token, config.auth.accessSecret, 'access');

const verifyRefreshToken = (token) =>
  verifyTypedToken(token, config.auth.refreshSecret, 'refresh');

const refreshTokenExpiresAt = () => new Date(Date.now() + ttlToMs(config.auth.refreshTtl));

const refreshCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction,
  path: config.auth.refreshCookiePath,
  maxAge: ttlToMs(config.auth.refreshTtl),
});

const clearRefreshCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction,
  path: config.auth.refreshCookiePath,
});

const toApiUser = (payload) => ({
  id: payload.sub,
  role: payload.role,
  email: payload.email,
});

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  refreshTokenExpiresAt,
  refreshCookieOptions,
  clearRefreshCookieOptions,
  toApiUser,
};
