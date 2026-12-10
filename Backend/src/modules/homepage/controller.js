const { sendSuccess } = require('../../utils/response');
const homepageService = require('./service');

const getHomepage = async (req, res) => {
  const homepage = await homepageService.getPublicHomepage();
  sendSuccess(res, { homepage });
};

module.exports = { getHomepage };
