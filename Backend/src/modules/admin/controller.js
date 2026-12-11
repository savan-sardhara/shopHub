const { sendSuccess } = require('../../utils/response');
const sellersService = require('../sellers/service');
const dashboardService = require('./dashboard.service');
const catalogService = require('./catalog.service');
const sellerService = require('./seller.service');

const getDashboard = async (req, res) => {
  const dashboard = await dashboardService.getDashboard(req.validated.query.days);
  sendSuccess(res, { dashboard });
};

const listSellers = async (req, res) => {
  const { items, meta } = await sellersService.listProfiles(req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const moderateSeller = async (req, res) => {
  const sellerProfile = await sellersService.moderate(req.validated.params.id, req.validated.body);
  sendSuccess(res, { sellerProfile });
};

const getSeller = async (req, res) => {
  const detail = await sellerService.getSellerDetail(req.validated.params.id);
  sendSuccess(res, { ...detail });
};

const listSellerMessages = async (req, res) => {
  const messages = await sellerService.getSellerMessages(req.validated.params.id);
  sendSuccess(res, { messages });
};

const sendSellerMessage = async (req, res) => {
  const message = await sellerService.sendSellerMessage({
    sellerId: req.validated.params.id,
    adminId: req.user.id,
    body: req.validated.body.body,
  });
  sendSuccess(res, { message }, 201);
};

const listCategories = async (req, res) => {
  const categories = await catalogService.listCategories();
  sendSuccess(res, categories);
};

const createCategory = async (req, res) => {
  const category = await catalogService.createCategory(req.validated.body);
  sendSuccess(res, { category }, 201);
};

const updateCategory = async (req, res) => {
  const category = await catalogService.updateCategory(req.validated.params.id, req.validated.body);
  sendSuccess(res, { category });
};

const listProducts = async (req, res) => {
  const { items, meta } = await catalogService.listProducts(req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const archiveProduct = async (req, res) => {
  const product = await catalogService.archiveProduct(req.validated.params.id);
  sendSuccess(res, { product });
};

const updateProductFeatured = async (req, res) => {
  const product = await catalogService.setProductFeatured(
    req.validated.params.id,
    req.validated.body.isFeatured,
  );
  sendSuccess(res, { product });
};

const getHomepage = async (req, res) => {
  const homepage = await catalogService.getHomepage();
  sendSuccess(res, { homepage });
};

const updateHomepage = async (req, res) => {
  const homepage = await catalogService.updateHomepage(req.validated.body.config);
  sendSuccess(res, { homepage });
};

const presignUpload = async (req, res) => {
  const upload = await catalogService.presignImage(req.validated.body);
  sendSuccess(res, { upload }, 201);
};

module.exports = {
  getDashboard,
  listSellers,
  moderateSeller,
  getSeller,
  listSellerMessages,
  sendSellerMessage,
  listCategories,
  createCategory,
  updateCategory,
  listProducts,
  archiveProduct,
  updateProductFeatured,
  getHomepage,
  updateHomepage,
  presignUpload,
};
