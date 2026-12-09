const crypto = require('node:crypto');
const config = require('../../config/env');

const CART_COOKIE_NAME = 'shophub_cart';
const CART_COOKIE_PATH = '/api/v1';
const CART_GUEST_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const createGuestToken = () => crypto.randomBytes(32).toString('base64url');

const hashGuestToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const cartCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction,
  path: CART_COOKIE_PATH,
  maxAge: CART_GUEST_TTL_MS,
});

const clearCartCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction,
  path: CART_COOKIE_PATH,
});

const readCartCookie = (req) => req.cookies?.[CART_COOKIE_NAME] || null;

module.exports = {
  CART_COOKIE_NAME,
  CART_COOKIE_PATH,
  CART_GUEST_TTL_MS,
  createGuestToken,
  hashGuestToken,
  cartCookieOptions,
  clearCartCookieOptions,
  readCartCookie,
};
