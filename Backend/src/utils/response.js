const sendSuccess = (res, data, statusCode = 200, meta) => {
  const body = { success: true, data };
  if (meta !== undefined) {
    body.meta = meta;
  }
  res.status(statusCode).json(body);
};

module.exports = { sendSuccess };
