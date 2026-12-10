const { sendSuccess } = require('../../utils/response');
const { CART_COOKIE_NAME, clearCartCookieOptions, readCartCookie } = require('../cart/cookie');
const ordersService = require('./service');

const createOrder = async (req, res) => {
  const guestToken = readCartCookie(req);
  const result = await ordersService.createOrder({
    user: req.user,
    guestToken,
    addressId: req.validated.body.addressId,
    itemIds: req.validated.body.itemIds,
  });

  if (guestToken) {
    res.clearCookie(CART_COOKIE_NAME, clearCartCookieOptions());
  }

  sendSuccess(res, { order: result.order, payment: result.payment }, 201);
};

const listOrders = async (req, res) => {
  const { items, meta } = await ordersService.listOrders(req.user.id, req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const getOrder = async (req, res) => {
  const order = await ordersService.getOrder(req.user.id, req.validated.params.id);
  sendSuccess(res, { order });
};

const createPayment = async (req, res) => {
  const result = await ordersService.createPaymentSession({
    user: req.user,
    orderId: req.validated.params.id,
  });
  sendSuccess(res, result);
};

const cancelOrder = async (req, res) => {
  const order = await ordersService.cancelOrder({
    user: req.user,
    orderId: req.validated.params.id,
    reason: req.validated.body.reason,
  });
  sendSuccess(res, { order });
};

module.exports = { createOrder, listOrders, getOrder, createPayment, cancelOrder };
