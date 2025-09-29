const knex = require('../../db/knex');

async function listLogs({ limit = 100, offset = 0, from, to, user_id: userId, action, search } = {}) {
  const query = knex('guardian_query_logs as l')
    .leftJoin('guardian_users as u', 'u.id', 'l.user_id')
    .select(
      'l.id',
      'l.user_id',
      'u.display_name as user_name',
      'l.policy_id',
      'l.group_ids',
      'l.client_ip',
      'l.domain_name',
      'l.action',
      'l.reason',
      'l.category_id',
      'l.bytes_transferred',
      'l.recorded_at'
    )
    .orderBy('l.recorded_at', 'desc')
    .limit(limit)
    .offset(offset);

  if (from) {
    query.where('l.recorded_at', '>=', from);
  }
  if (to) {
    query.where('l.recorded_at', '<=', to);
  }
  if (userId) {
    query.where('l.user_id', userId);
  }
  if (action) {
    query.where('l.action', action);
  }
  if (search) {
    query.whereRaw('lower(l.domain_name) like ?', [`%${search.toLowerCase()}%`]);
  }

  return query;
}

module.exports = {
  listLogs
};
