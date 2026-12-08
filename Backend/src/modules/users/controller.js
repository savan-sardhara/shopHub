const { sendSuccess } = require('../../utils/response');
const usersService = require('./service');

const getMe = async (req, res) => {
  const user = await usersService.getProfile(req.user.id);
  sendSuccess(res, { user });
};

const updateMe = async (req, res) => {
  const user = await usersService.updateProfile(req.user.id, req.validated.body);
  sendSuccess(res, { user });
};

const listAddresses = async (req, res) => {
  const addresses = await usersService.listAddresses(req.user.id);
  sendSuccess(res, addresses);
};

const createAddress = async (req, res) => {
  const address = await usersService.createAddress(req.user.id, req.validated.body);
  sendSuccess(res, address, 201);
};

const updateAddress = async (req, res) => {
  const address = await usersService.updateAddress(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
  );
  sendSuccess(res, address);
};

const deleteAddress = async (req, res) => {
  await usersService.deleteAddress(req.user.id, req.validated.params.id);
  sendSuccess(res, { deleted: true });
};

module.exports = {
  getMe,
  updateMe,
  listAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
};
