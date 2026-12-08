const ApiError = require('../utils/ApiError');

const notFound = (req, res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

const fromZodError = (error) => ({
  statusCode: 400,
  message: 'Validation failed',
  details: error.issues.map((issue) => ({
    path: issue.path,
    message: issue.message,
    code: issue.code,
  })),
});

const fromDatabaseError = (error) => {
  switch (error.code) {
    case '23505':
      return {
        statusCode: 409,
        message: 'A record with these values already exists',
        details: { code: error.code },
      };
    case '23503':
      return {
        statusCode: 400,
        message: 'Referenced record does not exist',
        details: { code: error.code },
      };
    case '23502':
      return {
        statusCode: 400,
        message: 'A required value is missing',
        details: { code: error.code },
      };
    case '22P02':
      return {
        statusCode: 400,
        message: 'Invalid input value',
        details: { code: error.code },
      };
    case '23514':
      return {
        statusCode: 400,
        message: 'A value failed a database constraint',
        details: { code: error.code },
      };
    default:
      return null;
  }
};

const normalizeError = (error) => {
  if (error instanceof ApiError) {
    return { statusCode: error.statusCode, message: error.message, details: error.details };
  }

  if (error.name === 'ZodError') {
    return fromZodError(error);
  }

  if (error.name === 'TokenExpiredError') {
    return {
      statusCode: 401,
      message: 'Access token expired',
      details: { code: 'token_expired' },
    };
  }

  if (error.name === 'JsonWebTokenError') {
    return {
      statusCode: 401,
      message: 'Invalid access token',
      details: { code: 'invalid_token' },
    };
  }

  if (error.type === 'entity.parse.failed') {
    return { statusCode: 400, message: 'Invalid JSON body' };
  }

  if (typeof error.code === 'string' && /^[0-9A-Z]{5}$/.test(error.code)) {
    const databaseError = fromDatabaseError(error);
    if (databaseError) {
      return databaseError;
    }
  }

  return { statusCode: 500, message: 'Internal server error' };
};

const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const normalized = normalizeError(error);
  const isServerError = normalized.statusCode >= 500;

  if (isServerError) {
    if (req.log) {
      req.log.error({ err: error }, 'Unhandled request error');
    } else {
      console.error(error);
    }
  }

  res.status(normalized.statusCode).json({
    success: false,
    error: {
      message: normalized.message,
      ...(normalized.details !== undefined ? { details: normalized.details } : {}),
      ...(req.id ? { requestId: req.id } : {}),
    },
  });
};

module.exports = { notFound, errorHandler };
