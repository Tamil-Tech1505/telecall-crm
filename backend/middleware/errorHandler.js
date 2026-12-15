const multer = require('multer');
const { sendError } = require('../utils/response');

function notFoundHandler(req, res) {
  return sendError(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

function errorHandler(err, req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 'File exceeds the maximum allowed upload size.', 400);
    }
    return sendError(res, err.message, 400);
  }

  if (err.code === 'ER_DUP_ENTRY') {
    return sendError(res, 'A record with the same unique value already exists.', 409);
  }

  if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    return sendError(res, 'This record is currently referenced and cannot be deleted.', 409);
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'An unexpected server error occurred.'
      : err.message || 'Internal server error';

  if (statusCode >= 500) {
    console.error('[ServerError]', err);
  }

  return sendError(res, message, statusCode, err.errors);
}

module.exports = { notFoundHandler, errorHandler };
