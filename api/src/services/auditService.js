const knex = require('../db/knex');
const { AppError } = require('../utils/errors');
const { normalizeDomain } = require('../utils/domain');

async function listAuditEntries(clientId, filters = {}) {
  const exists = await knex('clients').where({ id: clientId }).first();
  if (!exists) {
    throw new AppError(404, 'Client not found');
  }
  const query = knex('query_audit')
    .select('id', 'client_ip', 'domain_name', 'action', 'reason', 'resolved_by', 'logged_at')
    .where('client_id', clientId)
    .orderBy('logged_at', 'desc')
    .limit(500);

  if (filters.ip) {
    query.andWhere('client_ip', filters.ip);
  }
  if (filters.domain) {
    const domainFilter = normalizeDomain(filters.domain);
    if (domainFilter) {
      query.andWhere('domain_name', domainFilter);
    }
  }
  if (filters.action) {
    query.andWhere('action', filters.action);
  }
  if (filters.since) {
    query.andWhere('logged_at', '>=', filters.since);
  }
  if (filters.until) {
    query.andWhere('logged_at', '<=', filters.until);
  }
  return query;
}

async function topBlocked(limit = 10) {
  const rows = await knex('query_audit as qa')
    .select('qa.domain_name')
    .count({ total: 'qa.id' })
    .where('qa.action', 'block')
    .groupBy('qa.domain_name')
    .orderByRaw('count(qa.id) desc')
    .limit(limit);
  return rows.map(row => ({ domain_name: row.domain_name, total: Number(row.total || 0) }));
}

module.exports = {
  listAuditEntries,
  topBlocked
};