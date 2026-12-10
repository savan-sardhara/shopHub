const { sendSuccess } = require('../../utils/response');
const service = require('./service');

const listOrders = async (req, res) => {
  const { items, meta } = await service.listOrders(req.user.id, req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const getOrder = async (req, res) => {
  const order = await service.getOrder(req.user.id, req.validated.params.id);
  sendSuccess(res, { order });
};

const stats = async (req, res) => {
  const stats = await service.getStats(req.user.id);
  sendSuccess(res, { stats });
};

const updateStatus = async (req, res) => {
  const order = await service.updateOrderStatus(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
  );
  sendSuccess(res, { order });
};

const refund = async (req, res) => {
  const order = await service.refundOrder(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
  );
  sendSuccess(res, { order });
};

const listPayments = async (req, res) => {
  const { items, meta } = await service.listPayments(req.user.id, req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const listRefunds = async (req, res) => {
  const { items, meta } = await service.listRefunds(req.user.id, req.validated.query);
  sendSuccess(res, items, 200, meta);
};

module.exports = {
  listOrders,
  getOrder,
  stats,
  updateStatus,
  refund,
  listPayments,
  listRefunds,
};
