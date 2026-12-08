const ApiError = require('../../utils/ApiError');
const exampleModel = require('./model');

const NAME_MAX_LENGTH = 255;

const normalizeName = (value) => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw ApiError.badRequest('name must be a string');
  }
  return value.trim();
};

const normalizeDescription = (value) => {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw ApiError.badRequest('description must be a string');
  }
  return value.trim();
};

const assertName = (name) => {
  if (!name) {
    throw ApiError.badRequest('name is required');
  }
  if (name.length > NAME_MAX_LENGTH) {
    throw ApiError.badRequest(`name must be ${NAME_MAX_LENGTH} characters or fewer`);
  }
};

const list = () => exampleModel.findAll();

const getById = async (id) => {
  const example = await exampleModel.findById(id);
  if (!example) {
    throw ApiError.notFound(`Example ${id} not found`);
  }
  return example;
};

const create = async (payload) => {
  const name = normalizeName(payload.name);
  const description = normalizeDescription(payload.description);
  assertName(name);
  return exampleModel.create({ name, description });
};

const update = async (id, payload) => {
  const existing = await getById(id);
  const name = normalizeName(payload.name);
  const description = normalizeDescription(payload.description);
  const nextName = name ?? existing.name;
  const nextDescription = description === undefined ? existing.description : description;

  assertName(nextName);
  return exampleModel.update(id, { name: nextName, description: nextDescription });
};

const remove = async (id) => {
  const deleted = await exampleModel.remove(id);
  if (!deleted) {
    throw ApiError.notFound(`Example ${id} not found`);
  }
};

module.exports = { list, getById, create, update, remove };
