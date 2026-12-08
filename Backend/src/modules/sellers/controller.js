const { sendSuccess } = require('../../utils/response');
const sellersService = require('./service');

const apply = async (req, res) => {
  const sellerProfile = await sellersService.apply(req.user.id, req.validated.body);
  sendSuccess(res, { sellerProfile }, 201);
};

const getMe = async (req, res) => {
  const sellerProfile = await sellersService.getMyProfile(req.user.id);
  sendSuccess(res, { sellerProfile });
};

const updateMe = async (req, res) => {
  const sellerProfile = await sellersService.updateMyProfile(req.user.id, req.validated.body);
  sendSuccess(res, { sellerProfile });
};

module.exports = { apply, getMe, updateMe };
