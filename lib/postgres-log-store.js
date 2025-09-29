class PostgresLogStore {
  constructor(knex) {
    this.knex = knex;
  }

  async record(payload) {
    if (!this.knex) {
      return;
    }
    await this.knex('guardian_query_logs').insert({
      user_id: payload.userId || null,
      policy_id: payload.policyId || null,
      group_ids: payload.userGroups || [],
      client_ip: payload.clientIp || null,
      domain_name: payload.domain,
      action: payload.action,
      reason: payload.reason,
      category_id: payload.categoryId || null,
      bytes_transferred: payload.bytesTransferred || 0,
      recorded_at: this.knex.fn.now()
    }).catch((error) => {
      // eslint-disable-next-line no-console
      console.error('Falha ao gravar log no banco:', error);
    });
  }

  async fetchLogs({ limit = 100, offset = 0, from, to } = {}) {
    if (!this.knex) {
      return [];
    }
    const query = this.knex('guardian_query_logs')
      .select(
        'id',
        'user_id',
        'policy_id',
        'group_ids',
        'client_ip',
        'domain_name',
        'action',
        'reason',
        'category_id',
        'bytes_transferred',
        'recorded_at'
      )
      .orderBy('recorded_at', 'desc')
      .limit(limit)
      .offset(offset);

    if (from) {
      query.where('recorded_at', '>=', from);
    }
    if (to) {
      query.where('recorded_at', '<=', to);
    }

    return query;
  }
}

module.exports = {
  PostgresLogStore
};
