const { sendSuccess } = require('../../utils/response');
const service = require('./service');

const listOrderReturns = async (req, res) => {
  const items = await service.getOrderReturns(req.user.id, req.validated.params.id);
  sendSuccess(res, items);
};

const createReturn = async (req, res) => {
  const returnRequest = await service.createReturn({
    userId: req.user.id,
    orderId: req.validated.params.id,
    input: req.validated.body,
  });
  sendSuccess(res, { returnRequest }, 201);
};

const listSellerReturns = async (req, res) => {
  const { items, meta } = await service.listSellerReturns(req.user.id, req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const updateSellerStatus = async (req, res) => {
  const returnRequest = await service.updateSellerStatus(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
  );
  sendSuccess(res, { returnRequest });
};

const refundSellerReturn = async (req, res) => {
  const returnRequest = await service.refundSellerReturn(
    req.user.id,
    req.validated.params.id,
  );
  sendSuccess(res, { returnRequest });
};

const listAdminReturns = async (req, res) => {
  const { items, meta } = await service.listAdminReturns(req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const updateAdminStatus = async (req, res) => {
  const returnRequest = await service.updateAdminStatus(
    req.validated.params.id,
    req.validated.body,
  );
  sendSuccess(res, { returnRequest });
};

const refundAdminReturn = async (req, res) => {
  const returnRequest = await service.refundAdminReturn(
    req.user.id,
    req.validated.params.id,
  );
  sendSuccess(res, { returnRequest });
};

module.exports = {
  listOrderReturns,
  createReturn,
  listSellerReturns,
  updateSellerStatus,
  refundSellerReturn,
  listAdminReturns,
  updateAdminStatus,
  refundAdminReturn,
};
