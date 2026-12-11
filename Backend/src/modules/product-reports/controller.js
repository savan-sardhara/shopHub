const { sendSuccess } = require('../../utils/response');
const service = require('./service');

const createReport = async (req, res) => {
  const report = await service.createReport({
    slug: req.validated.params.slug,
    userId: req.user.id,
    input: req.validated.body,
  });
  sendSuccess(res, { report }, 201);
};

const listSellerReports = async (req, res) => {
  const { items, meta } = await service.listSellerReports(req.user.id, req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const listAdminReports = async (req, res) => {
  const { items, meta } = await service.listAdminReports(req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const updateReport = async (req, res) => {
  const report = await service.updateReport(req.validated.params.id, req.validated.body);
  sendSuccess(res, { report });
};

module.exports = { createReport, listSellerReports, listAdminReports, updateReport };
