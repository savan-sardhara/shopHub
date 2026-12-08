const { sendSuccess } = require('../../utils/response');
const exampleService = require('./service');

const list = async (req, res) => {
  const examples = await exampleService.list();
  sendSuccess(res, examples);
};

const getById = async (req, res) => {
  const example = await exampleService.getById(req.validated.params.id);
  sendSuccess(res, example);
};

const create = async (req, res) => {
  const example = await exampleService.create(req.validated.body);
  sendSuccess(res, example, 201);
};

const update = async (req, res) => {
  const example = await exampleService.update(req.validated.params.id, req.validated.body);
  sendSuccess(res, example);
};

const remove = async (req, res) => {
  await exampleService.remove(req.validated.params.id);
  res.status(204).send();
};

module.exports = { list, getById, create, update, remove };
