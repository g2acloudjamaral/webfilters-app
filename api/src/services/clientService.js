const { v4: uuidv4 } = require('uuid');
const argon2 = require('argon2');
const knex = require('../db/knex');
const { AppError } = require('../utils/errors');
const { syncClientKeys, removeClientFromRedis } = require('./syncService');

const VALID_STATUSES = ['active', 'disabled'];

async function listClients(filters = {}) {
  const query = knex('clients').select('id', 'name', 'status', 'created_at', 'updated_at');
  if (filters.status) {
    query.where('status', filters.status);
  }
  const clients = await query.orderBy('created_at', 'desc');
  return clients;
}

async function getClientDetails(clientId) {
  const client = await knex('clients')
    .select('id', 'name', 'status', 'created_at', 'updated_at')
    .where({ id: clientId })
    .first();

  if (!client) {
    throw new AppError(404, 'Client not found');
  }

  const [ips, overridesAgg] = await Promise.all([
    knex('client_ips')
      .select('id', 'ip_cidr', 'description', 'enabled', 'created_at')
      .where({ client_id: clientId })
      .orderBy('created_at', 'desc'),
    knex('client_domain_override')
      .where({ client_id: clientId })
      .count({ count: 'id' })
      .first()
  ]);

  return {
    ...client,
    ips,
    override_count: Number(overridesAgg?.count || 0)
  };
}

async function createClient(payload) {
  if (!payload || !payload.name) {
    throw new AppError(400, 'Client name is required');
  }
  const status = payload.status || 'active';
  if (!VALID_STATUSES.includes(status)) {
    throw new AppError(400, 'Invalid client status');
  }
  const id = uuidv4();
  const client = {
    id,
    name: payload.name,
    status
  };

  await knex('clients').insert(client);
  await syncClientKeys(id);
  return client;
}

async function updateClient(clientId, payload) {
  const client = await knex('clients').where({ id: clientId }).first();
  if (!client) {
    throw new AppError(404, 'Client not found');
  }
  const next = {};
  if (payload.name) {
    next.name = payload.name;
  }
  if (payload.status) {
    if (!VALID_STATUSES.includes(payload.status)) {
      throw new AppError(400, 'Invalid client status');
    }
    next.status = payload.status;
  }
  if (Object.keys(next).length === 0) {
    return client;
  }
  next.updated_at = knex.fn.now();
  await knex('clients').where({ id: clientId }).update(next);
  if (next.status && next.status === 'disabled') {
    await removeClientFromRedis(clientId);
  } else {
    await syncClientKeys(clientId);
  }
  return { ...client, ...next };
}

async function deleteClient(clientId) {
  const client = await knex('clients').where({ id: clientId }).first();
  if (!client) {
    throw new AppError(404, 'Client not found');
  }
  if (client.status === 'disabled') {
    return client;
  }
  await knex('clients').where({ id: clientId }).update({ status: 'disabled', updated_at: knex.fn.now() });
  await removeClientFromRedis(clientId);
  return { ...client, status: 'disabled' };
}

async function createClientUser(clientId, payload) {
  const client = await knex('clients').where({ id: clientId }).first();
  if (!client || client.status === 'disabled') {
    throw new AppError(404, 'Client not found or inactive');
  }
  if (!payload.email || !payload.password || !payload.role) {
    throw new AppError(400, 'Email, password and role are required');
  }
  const hash = await argon2.hash(payload.password);
  const user = {
    id: uuidv4(),
    client_id: clientId,
    email: payload.email.toLowerCase(),
    password_hash: hash,
    role: payload.role
  };
  await knex('client_users').insert(user);
  return { id: user.id, email: user.email, role: user.role };
}

async function deleteClientUser(clientId, userId) {
  const user = await knex('client_users').where({ id: userId, client_id: clientId }).first();
  if (!user) {
    throw new AppError(404, 'Client user not found');
  }
  await knex('client_users').where({ id: userId }).del();
  return { id: userId };
}

module.exports = {
  listClients,
  getClientDetails,
  createClient,
  updateClient,
  deleteClient,
  createClientUser,
  deleteClientUser
};