const jwt = require('jsonwebtoken');
const config = require('../config/env');

const baseOptions = {
  issuer: config.auth.issuer,
  audience: config.auth.audience,
};

const signAccessToken = (payload) =>
  jwt.sign(payload, config.auth.accessSecret, {
    ...baseOptions,
    expiresIn: config.auth.accessTtl,
  });

const signRefreshToken = (payload) =>
  jwt.sign(payload, config.auth.refreshSecret, {
    ...baseOptions,
    expiresIn: config.auth.refreshTtl,
  });

const verifyAccessToken = (token) => jwt.verify(token, config.auth.accessSecret, baseOptions);

const verifyRefreshToken = (token) => jwt.verify(token, config.auth.refreshSecret, baseOptions);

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
  toApiUser,
};
