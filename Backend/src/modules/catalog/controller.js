const { sendSuccess } = require('../../utils/response');
const catalogService = require('./service');

const listCategories = async (req, res) => {
  const categories = await catalogService.listCategories();
  sendSuccess(res, categories);
};

const getCategory = async (req, res) => {
  const category = await catalogService.getCategoryBySlug(req.validated.params.slug);
  sendSuccess(res, category);
};

const listProducts = async (req, res) => {
  const { items, meta } = await catalogService.listProducts(req.validated.query);
  sendSuccess(res, items, 200, meta);
};

const getProduct = async (req, res) => {
  const product = await catalogService.getProductBySlug(req.validated.params.slug);
  sendSuccess(res, product);
};

module.exports = { listCategories, getCategory, listProducts, getProduct };
