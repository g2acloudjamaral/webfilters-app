const { v4: uuidv4 } = require('uuid');
const knex = require('../db/knex');
const { AppError } = require('../utils/errors');
const { syncClientKeys } = require('./syncService');
const { normalizeDomain } = require('../utils/domain');

async function ensureClient(clientId) {
  const client = await knex('clients').where({ id: clientId }).first();
  if (!client || client.status === 'disabled') {
    throw new AppError(404, 'Client not found or inactive');
  }
  return client;
}

async function createOverrides(clientId, overrides = []) {
  await ensureClient(clientId);
  if (!Array.isArray(overrides) || overrides.length === 0) {
    throw new AppError(400, 'overrides must be a non-empty array');
  }
  if (overrides.length > 100) {
    throw new AppError(400, 'Maximum 100 overrides per request');
  }

  const ipRows = await knex('client_ips')
    .where({ client_id: clientId, enabled: true })
    .select('id');
  const ipSet = new Set(ipRows.map(row => row.id));

  await knex.transaction(async trx => {
    for (const item of overrides) {
      const domain = normalizeDomain(item.domain_name || item.domain);
      if (!domain) {
        throw new AppError(400, 'domain_name is required');
      }
      if (!['allow', 'block'].includes(item.action)) {
        throw new AppError(400, `Invalid action for domain ${domain}`);
      }
      let clientIpId = item.client_ip_id || null;
      if (clientIpId && !ipSet.has(clientIpId)) {
        throw new AppError(400, 'client_ip_id invalid for this client');
      }
      const row = {
        id: uuidv4(),
        client_id: clientId,
        client_ip_id: clientIpId,
        domain_name: domain,
        action: item.action,
        updated_at: trx.fn.now()
      };
      await trx('client_domain_override')
        .insert(row)
        .onConflict(['client_id', 'domain_name', 'client_ip_id'])
        .merge({
          action: row.action,
          updated_at: trx.fn.now()
        });
    }
  });

  await syncClientKeys(clientId);
}

async function listOverrides(clientId, filters = {}) {
  await ensureClient(clientId);
  const query = knex('client_domain_override as cdo')
    .leftJoin('client_ips as ci', 'ci.id', 'cdo.client_ip_id')
    .select(
      'cdo.id',
      'cdo.domain_name',
      'cdo.action',
      'cdo.updated_at',
      'ci.id as client_ip_id',
      'ci.ip_cidr'
    )
    .where('cdo.client_id', clientId)
    .orderBy('cdo.updated_at', 'desc');

  if (filters.action) {
    query.andWhere('cdo.action', filters.action);
  }
  if (filters.client_ip_id) {
    query.andWhere('cdo.client_ip_id', filters.client_ip_id);
  }
  return query;
}

async function deleteOverride(clientId, overrideId) {
  await ensureClient(clientId);
  const row = await knex('client_domain_override')
    .select('id')
    .where({ id: overrideId, client_id: clientId })
    .first();
  if (!row) {
    throw new AppError(404, 'Override not found');
  }
  await knex('client_domain_override').where({ id: overrideId }).del();
  await syncClientKeys(clientId);
}

module.exports = {
  createOverrides,
  listOverrides,
  deleteOverride
};