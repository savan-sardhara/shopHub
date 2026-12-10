const { sendSuccess } = require('../../utils/response');
const service = require('./service');

const recordEvents = async (req, res) => {
  await service.recordPageViews(req.validated.body.events);
  sendSuccess(res, { recorded: req.validated.body.events.length }, 202);
};

module.exports = { recordEvents };
