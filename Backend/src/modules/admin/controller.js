const { sendSuccess } = require('../../utils/response');
const sellersService = require('../sellers/service');

const listSellers = async (req, res) => {
  const { items, meta } = await sellersService.listProfiles(req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const moderateSeller = async (req, res) => {
  const sellerProfile = await sellersService.moderate(
    req.validated.params.id,
    req.validated.body,
  );
  sendSuccess(res, { sellerProfile });
};

module.exports = { listSellers, moderateSeller };
