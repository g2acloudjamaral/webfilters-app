const jwt = require('jsonwebtoken');
const config = require('../config');
const { AppError } = require('../utils/errors');

function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError(401, 'Authorization header missing or invalid'));
  }
  const token = header.substring(7);
  try {
    const payload = jwt.verify(token, config.jwt.secret);
    req.user = payload;
    return next();
  } catch (error) {
    return next(new AppError(401, 'Invalid or expired token'));
  }
}

function requireScopes(requiredScopes = []) {
  return (req, res, next) => {
    if (!req.user || !Array.isArray(req.user.scopes)) {
      return next(new AppError(403, 'User scopes not present'));
    }
    const hasAll = requiredScopes.every(scope => req.user.scopes.includes(scope));
    if (!hasAll) {
      return next(new AppError(403, 'Insufficient permissions'));
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireScopes
};