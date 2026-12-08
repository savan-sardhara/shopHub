const ApiError = require('../utils/ApiError');

const validate = (schemas) => (req, res, next) => {
  const validated = {};
  const issues = [];

  for (const key of ['params', 'query', 'body']) {
    if (!schemas[key]) {
      continue;
    }

    const result = schemas[key].safeParse(req[key]);
    if (result.success) {
      validated[key] = result.data;
      continue;
    }

    for (const issue of result.error.issues) {
      issues.push({
        path: [key, ...issue.path],
        message: issue.message,
        code: issue.code,
      });
    }
  }

  if (issues.length > 0) {
    next(ApiError.badRequest('Validation failed', issues));
    return;
  }

  req.validated = validated;
  next();
};

module.exports = validate;
