const { v4: uuidv4 } = require('uuid');
const net = require('net');
const knex = require('../db/knex');
const { AppError } = require('../utils/errors');
const { syncClientKeys } = require('./syncService');

function isValidIpCidr(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const parts = value.split('/');
  const ip = parts[0];
  if (!net.isIP(ip)) {
    return false;
  }
  if (parts.length === 1) {
    return true;
  }
  const prefix = Number(parts[1]);
  if (Number.isNaN(prefix)) {
    return false;
  }
  if (net.isIP(ip) === 4) {
    return prefix >= 0 && prefix <= 32;
  }
  return prefix >= 0 && prefix <= 128;
}

async function ensureClientActive(clientId) {
  const client = await knex('clients').where({ id: clientId }).first();
  if (!client || client.status === 'disabled') {
    throw new AppError(404, 'Client not found or inactive');
  }
  return client;
}

async function createClientIp(clientId, payload) {
  await ensureClientActive(clientId);
  if (!payload.ip_cidr || !isValidIpCidr(payload.ip_cidr)) {
    throw new AppError(400, 'ip_cidr must be a valid IP or CIDR block');
  }
  const record = {
    id: uuidv4(),
    client_id: clientId,
    ip_cidr: payload.ip_cidr,
    description: payload.description || null,
    enabled: payload.enabled !== undefined ? !!payload.enabled : true
  };
  await knex('client_ips').insert(record);
  await syncClientKeys(clientId);
  return record;
}

async function listClientIps(clientId) {
  await ensureClientActive(clientId);
  return knex('client_ips')
    .select('id', 'ip_cidr', 'description', 'enabled', 'created_at')
    .where({ client_id: clientId })
    .orderBy('created_at', 'desc');
}

async function updateClientIp(clientId, ipId, payload) {
  await ensureClientActive(clientId);
  const ipRecord = await knex('client_ips').where({ id: ipId, client_id: clientId }).first();
  if (!ipRecord) {
    throw new AppError(404, 'Client IP not found');
  }
  const updates = {};
  if (payload.description !== undefined) {
    updates.description = payload.description;
  }
  if (payload.enabled !== undefined) {
    updates.enabled = !!payload.enabled;
  }
  if (payload.ip_cidr && payload.ip_cidr !== ipRecord.ip_cidr) {
    if (!isValidIpCidr(payload.ip_cidr)) {
      throw new AppError(400, 'ip_cidr must be a valid IP or CIDR block');
    }
    updates.ip_cidr = payload.ip_cidr;
  }
  if (Object.keys(updates).length === 0) {
    return ipRecord;
  }
  updates.updated_at = knex.fn.now();
  await knex('client_ips').where({ id: ipId }).update(updates);
  await syncClientKeys(clientId);
  return { ...ipRecord, ...updates };
}

async function deleteClientIp(clientId, ipId) {
  await ensureClientActive(clientId);
  const ipRecord = await knex('client_ips').where({ id: ipId, client_id: clientId }).first();
  if (!ipRecord) {
    throw new AppError(404, 'Client IP not found');
  }
  await knex('client_ips')
    .where({ id: ipId })
    .update({ enabled: false, updated_at: knex.fn.now() });
  await syncClientKeys(clientId);
  return { ...ipRecord, enabled: false };
}

async function syncClientIp(clientId) {
  await ensureClientActive(clientId);
  await syncClientKeys(clientId);
}

module.exports = {
  createClientIp,
  listClientIps,
  updateClientIp,
  deleteClientIp,
  syncClientIp
};