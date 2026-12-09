const { sendSuccess } = require('../../utils/response');
const cartService = require('./service');
const {
  CART_COOKIE_NAME,
  cartCookieOptions,
  clearCartCookieOptions,
  readCartCookie,
} = require('./cookie');

const identity = (req) => ({
  userId: req.user?.id || null,
  guestToken: readCartCookie(req),
});

const sendCart = (req, res, result, statusCode = 200) => {
  const guestToken = readCartCookie(req);

  if (!req.user && (result.newGuestToken || guestToken)) {
    res.cookie(CART_COOKIE_NAME, result.newGuestToken || guestToken, cartCookieOptions());
  } else if (result.guestMerged || (req.user && guestToken)) {
    res.clearCookie(CART_COOKIE_NAME, clearCartCookieOptions());
  }

  sendSuccess(res, { cart: result.cart }, statusCode);
};

const getCart = async (req, res) => {
  const result = await cartService.getCart(identity(req));
  sendCart(req, res, result);
};

const addItem = async (req, res) => {
  const result = await cartService.addItem({ ...identity(req), ...req.validated.body });
  sendCart(req, res, result, 201);
};

const updateItem = async (req, res) => {
  const result = await cartService.updateItem({
    ...identity(req),
    itemId: req.validated.params.id,
    quantity: req.validated.body.quantity,
  });
  sendCart(req, res, result);
};

const removeItem = async (req, res) => {
  const result = await cartService.removeItem({
    ...identity(req),
    itemId: req.validated.params.id,
  });
  sendCart(req, res, result);
};

const clearCart = async (req, res) => {
  const result = await cartService.clearCart(identity(req));
  res.clearCookie(CART_COOKIE_NAME, clearCartCookieOptions());
  sendSuccess(res, { cart: result.cart });
};

module.exports = { getCart, addItem, updateItem, removeItem, clearCart };
