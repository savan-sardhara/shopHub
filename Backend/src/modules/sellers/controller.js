const { sendSuccess } = require('../../utils/response');
const sellersService = require('./service');
const messageService = require('./message.service');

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

const listMessages = async (req, res) => {
  const messages = await messageService.listForUser(req.user.id);
  sendSuccess(res, { messages });
};

const sendMessage = async (req, res) => {
  const message = await messageService.createForSeller({
    userId: req.user.id,
    body: req.validated.body.body,
  });
  sendSuccess(res, { message }, 201);
};

module.exports = { apply, getMe, updateMe, listMessages, sendMessage };
