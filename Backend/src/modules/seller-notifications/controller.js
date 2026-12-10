const { sendSuccess } = require('../../utils/response');
const service = require('./service');

const getNotifications = async (req, res) => {
  const counts = await service.getCounts(req.user.id);
  sendSuccess(res, { counts });
};

module.exports = { getNotifications };
