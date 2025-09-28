const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const knex = require('../db/knex');
const config = require('../config');
const { AppError } = require('../utils/errors');

const ROLE_SCOPES = {
  owner: ['clients:read', 'clients:write', 'policy:write', 'audit:read'],
  admin: ['clients:read', 'clients:write', 'policy:write', 'audit:read'],
  viewer: ['clients:read', 'audit:read']
};

function buildJwtPayload(user, overrides = {}) {
  return {
    sub: user.id,
    clientId: user.client_id,
    role: user.role,
    scopes: overrides.scopes || ROLE_SCOPES[user.role] || [],
    type: overrides.type || 'user',
    ...overrides.extra
  };
}

function signJwt(payload) {
  return jwt.sign(payload, config.jwt.secret, { expiresIn: config.jwt.expiresIn });
}

function normalizeScopes(scopes) {
  if (Array.isArray(scopes)) {
    return scopes;
  }
  if (typeof scopes === 'string') {
    const trimmed = scopes.trim();
    const withoutBraces = trimmed.startsWith('{') && trimmed.endsWith('}')
      ? trimmed.substring(1, trimmed.length - 1)
      : trimmed;
    return withoutBraces
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }
  return [];
}

async function login(email, password) {
  const user = await knex('client_users as cu')
    .leftJoin('clients as c', 'c.id', 'cu.client_id')
    .select('cu.id', 'cu.password_hash', 'cu.role', 'cu.client_id', 'cu.email', 'c.status')
    .where('cu.email', email.toLowerCase())
    .first();

  if (!user || user.status === 'disabled') {
    throw new AppError(401, 'Invalid credentials');
  }

  const passwordOk = await argon2.verify(user.password_hash, password);
  if (!passwordOk) {
    throw new AppError(401, 'Invalid credentials');
  }

  const token = signJwt(buildJwtPayload(user));
  return {
    token,
    scopes: ROLE_SCOPES[user.role] || []
  };
}

async function exchangeApiKey(apiKeyValue) {
  const parts = (apiKeyValue || '').split('.');
  if (parts.length !== 2) {
    throw new AppError(400, 'API key format invalid');
  }
  const [keyId, secret] = parts;

  const apiKey = await knex('api_keys as ak')
    .leftJoin('clients as c', 'c.id', 'ak.client_id')
    .select('ak.id', 'ak.client_id', 'ak.token_hash', 'ak.scopes', 'ak.expires_at', 'c.status')
    .where('ak.id', keyId)
    .first();

  if (!apiKey || apiKey.status === 'disabled') {
    throw new AppError(401, 'API key invalid');
  }

  if (apiKey.expires_at && new Date(apiKey.expires_at) < new Date()) {
    throw new AppError(401, 'API key expired');
  }

  const valid = await argon2.verify(apiKey.token_hash, secret);
  if (!valid) {
    throw new AppError(401, 'API key invalid');
  }

  const scopes = normalizeScopes(apiKey.scopes);
  const payload = {
    sub: apiKey.id,
    clientId: apiKey.client_id,
    role: 'api_key',
    scopes: scopes.length > 0 ? scopes : ['policy:write'],
    type: 'api_key'
  };

  const token = signJwt(payload);
  return { token, scopes: payload.scopes };
}

module.exports = {
  login,
  exchangeApiKey
};