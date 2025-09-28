const { AppError } = require('../utils/errors');

function notFound(req, res, next) {
  next(new AppError(404, 'Route not found'));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }
  const status = err instanceof AppError && err.statusCode ? err.statusCode : 500;
  const payload = {
    message: err.message || 'Internal server error'
  };
  if (err.details) {
    payload.details = err.details;
  }
  if (status === 500) {
    // eslint-disable-next-line no-console
    console.error('Unexpected error:', err);
  }
  res.status(status).json(payload);
}

module.exports = {
  notFound,
  errorHandler
};