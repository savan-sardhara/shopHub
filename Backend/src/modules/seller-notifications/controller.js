const { sendSuccess } = require('../../utils/response');
const service = require('./service');

const getNotifications = async (req, res) => {
  const counts = await service.getCounts(req.user.id);
  sendSuccess(res, { counts });
};

const markNotificationsSeen = async (req, res) => {
  const counts = await service.markSeen(req.user.id, req.validated.body.kind);
  sendSuccess(res, { counts });
};

module.exports = { getNotifications, markNotificationsSeen };
