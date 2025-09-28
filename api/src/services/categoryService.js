const { v4: uuidv4 } = require('uuid');
const knex = require('../db/knex');
const { AppError } = require('../utils/errors');
const { syncClientKeys } = require('./syncService');

async function ensureClient(clientId) {
  const client = await knex('clients').where({ id: clientId }).first();
  if (!client || client.status === 'disabled') {
    throw new AppError(404, 'Client not found or inactive');
  }
  return client;
}

async function listCategories() {
  const rows = await knex('categories as c')
    .leftJoin('domains as d', 'd.category_slug', 'c.slug')
    .groupBy('c.slug', 'c.name', 'c.description', 'c.default_action')
    .select(
      'c.slug',
      'c.name',
      'c.description',
      'c.default_action'
    )
    .count({ domain_count: 'd.domain_name' })
    .orderBy('c.name', 'asc');
  return rows.map(row => ({
    slug: row.slug,
    name: row.name,
    description: row.description,
    default_action: row.default_action,
    domain_count: Number(row.domain_count || 0)
  }));
}

async function updateClientCategories(clientId, overrides = []) {
  await ensureClient(clientId);
  if (!Array.isArray(overrides)) {
    throw new AppError(400, 'overrides must be an array');
  }
  if (overrides.length === 0) {
    return;
  }
  const allowedActions = ['allow', 'block', 'inherit'];
  const allowedScopes = ['global', 'ip'];

  const categorySlugs = await knex('categories').pluck('slug');
  const categoriesSet = new Set(categorySlugs);

  const ipIds = await knex('client_ips')
    .where({ client_id: clientId, enabled: true })
    .pluck('id');
  const ipSet = new Set(ipIds);

  await knex.transaction(async trx => {
    for (const override of overrides) {
      if (!override.category_slug || !categoriesSet.has(override.category_slug)) {
        throw new AppError(400, `Unknown category: ${override.category_slug}`);
      }
      if (!allowedActions.includes(override.action)) {
        throw new AppError(400, `Invalid action for category ${override.category_slug}`);
      }
      const scope = override.scope || 'global';
      if (!allowedScopes.includes(scope)) {
        throw new AppError(400, `Invalid scope for category ${override.category_slug}`);
      }
      const payload = {
        client_id: clientId,
        category_slug: override.category_slug,
        scope,
        client_ip_id: scope === 'ip' ? override.client_ip_id || null : null
      };
      if (scope === 'ip') {
        if (!payload.client_ip_id || !ipSet.has(payload.client_ip_id)) {
          throw new AppError(400, 'client_ip_id is required for scope=ip');
        }
      }
      if (override.action === 'inherit') {
        await trx('client_category_policy')
          .where(payload)
          .del();
        continue;
      }
      const row = {
        id: uuidv4(),
        ...payload,
        action: override.action,
        updated_at: trx.fn.now()
      };
      await trx('client_category_policy')
        .insert(row)
        .onConflict(['client_id', 'category_slug', 'scope', 'client_ip_id'])
        .merge({
          action: row.action,
          updated_at: trx.fn.now()
        });
    }
  });

  await syncClientKeys(clientId);
}

async function getClientCategories(clientId) {
  await ensureClient(clientId);
  const globalOverrides = await knex('client_category_policy')
    .select('category_slug', 'action', 'updated_at')
    .where({ client_id: clientId, scope: 'global' });

  const ipOverrides = await knex('client_category_policy as ccp')
    .leftJoin('client_ips as ci', 'ci.id', 'ccp.client_ip_id')
    .select('ccp.category_slug', 'ccp.action', 'ccp.updated_at', 'ci.id as client_ip_id', 'ci.ip_cidr')
    .where({ 'ccp.client_id': clientId, 'ccp.scope': 'ip' });

  return {
    global: globalOverrides,
    per_ip: ipOverrides
  };
}

module.exports = {
  listCategories,
  updateClientCategories,
  getClientCategories
};