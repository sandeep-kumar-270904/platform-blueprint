const logger = require('../utils/logger');
const { recordServerError } = require('./requestContext');

function normalizeError(err) {
  if (!err) {
    return { statusCode: 500, code: 'INTERNAL_ERROR', message: 'Internal Server Error' };
  }

  // Malformed JSON payload from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return { statusCode: 400, code: 'INVALID_JSON', message: 'Malformed JSON request body' };
  }

  // Payload too large from express.json() / body-parser
  if (err.type === 'entity.too.large' || err.status === 413) {
    return { statusCode: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request payload exceeds size limit' };
  }

  // Mongoose ValidationError
  if (err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Validation failed';
    return { statusCode: 400, code: 'VALIDATION_ERROR', message: firstMsg };
  }

  // Mongoose invalid ObjectId CastError
  if (err.name === 'CastError') {
    return { statusCode: 400, code: 'INVALID_IDENTIFIER', message: 'Invalid resource identifier' };
  }

  // MongoDB duplicate unique key error
  if (err.code === 11000 || err.code === 11001) {
    return { statusCode: 409, code: 'DUPLICATE_RESOURCE', message: 'A record with those unique details already exists' };
  }

  // Multer upload validation error
  if (err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded file exceeds maximum allowed size'
      : err.message || 'Invalid file upload';
    return { statusCode: 400, code: 'UPLOAD_ERROR', message: msg };
  }

  // CORS origin rejection
  if (err.message && err.message.startsWith('Not allowed by CORS')) {
    return { statusCode: 403, code: 'CORS_FORBIDDEN', message: 'Origin not permitted by CORS policy' };
  }

  const statusCode = Number(err.statusCode || err.status) || 500;
  return {
    statusCode,
    code: err.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
    message: err.message || 'Internal Server Error',
  };
}

function errorHandler(err, req, res, _next) {
  const { statusCode, code, message } = normalizeError(err);
  const safePath = String(req?.originalUrl || req?.url || '/').split('?')[0];
  const safeMessage = logger.redactSensitiveText(message);

  if (statusCode >= 500) {
    logger.error(`${safeMessage} - ${safePath} - ${req?.method} - ${req?.ip}`, {
      requestId: req?.id,
      statusCode,
      stack: logger.redactSensitiveText(err?.stack || ''),
    });
    recordServerError({
      requestId: req?.id,
      method: req?.method,
      path: safePath,
      statusCode,
      message: safeMessage,
    });
  } else {
    logger.warn(`${safeMessage} - ${safePath} - ${req?.method}`, {
      requestId: req?.id,
      statusCode,
    });
  }

  const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
  if (res.headersSent) return;

  const clientMessage = statusCode >= 500 && isProd ? 'Internal Server Error' : safeMessage;
  res.status(statusCode).json({
    message: clientMessage,
    errorCode: code,
    requestId: req?.id || null,
  });
}

module.exports = {
  normalizeError,
  errorHandler,
};
