const { sendSuccess } = require('../../utils/response');
const service = require('./service');

const list = async (req, res) => {
  const { items, meta } = await service.listMyProducts(req.user.id, req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const get = async (req, res) => {
  const product = await service.getMyProduct(req.user.id, req.validated.params.id);
  sendSuccess(res, { product });
};

const stats = async (req, res) => {
  const stats = await service.getMyProductStats(req.user.id);
  sendSuccess(res, { stats });
};

const create = async (req, res) => {
  const product = await service.createMyProduct(req.user.id, req.validated.body);
  sendSuccess(res, { product }, 201);
};

const update = async (req, res) => {
  const product = await service.updateMyProduct(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
  );
  sendSuccess(res, { product });
};

const archive = async (req, res) => {
  const product = await service.archiveMyProduct(req.user.id, req.validated.params.id);
  sendSuccess(res, { product });
};

const presignImage = async (req, res) => {
  const upload = await service.presignImage(req.validated.body);
  sendSuccess(res, { upload }, 201);
};

module.exports = { list, get, stats, create, update, archive, presignImage };
