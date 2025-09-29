const knex = require('../../db/knex');
const { AppError } = require('../../utils/errors');
const { notifyConfigRefresh } = require('./notifier');

function normalizeArray(value) {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

function formatPolicy(row, groupIds) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    payload: row.payload || {},
    group_ids: groupIds || [],
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function ensureGroups(groupIds = []) {
  if (!groupIds.length) {
    return;
  }
  const records = await knex('guardian_groups').select('id').whereIn('id', groupIds);
  if (records.length !== groupIds.length) {
    throw new AppError(400, 'One or more groups do not exist');
  }
}

async function fetchPolicyWithGroups(policyId, trx = knex) {
  const row = await trx('guardian_policies').where({ id: policyId }).first();
  if (!row) {
    return null;
  }
  const groupIds = await trx('guardian_policy_groups').where({ policy_id: policyId }).pluck('group_id');
  return formatPolicy(row, groupIds);
}

async function listPolicies() {
  const rows = await knex('guardian_policies').select('*').orderBy('created_at', 'desc');
  if (!rows.length) {
    return [];
  }
  const ids = rows.map((row) => row.id);
  const groupLinks = await knex('guardian_policy_groups').select('policy_id', 'group_id').whereIn('policy_id', ids);
  const groupMap = new Map();
  groupLinks.forEach((link) => {
    if (!groupMap.has(link.policy_id)) {
      groupMap.set(link.policy_id, []);
    }
    groupMap.get(link.policy_id).push(link.group_id);
  });
  return rows.map((row) => formatPolicy(row, groupMap.get(row.id) || []));
}

async function createPolicy(payload) {
  if (!payload || !payload.name || !payload.type) {
    throw new AppError(400, 'Policy name and type are required');
  }
  const groupIds = normalizeArray(payload.group_ids);
  await ensureGroups(groupIds);

  const policyPayload = payload.payload && typeof payload.payload === 'object' ? payload.payload : {};

  let policyId;
  await knex.transaction(async (trx) => {
    const [row] = await trx('guardian_policies')
      .insert({
        name: payload.name,
        type: payload.type,
        payload: policyPayload
      })
      .returning('*');
    policyId = row.id;
    if (groupIds.length) {
      await trx('guardian_policy_groups').insert(groupIds.map((groupId) => ({ policy_id: policyId, group_id: groupId })));
    }
  });

  await notifyConfigRefresh('policies', policyId);
  return fetchPolicyWithGroups(policyId);
}

async function updatePolicy(policyId, payload) {
  const existing = await knex('guardian_policies').where({ id: policyId }).first();
  if (!existing) {
    throw new AppError(404, 'Policy not found');
  }

  const updates = {};
  if (payload.name) {
    updates.name = payload.name;
  }
  if (payload.type) {
    updates.type = payload.type;
  }
  if (payload.payload && typeof payload.payload === 'object') {
    updates.payload = payload.payload;
  }

  const groupIds = payload.group_ids !== undefined ? normalizeArray(payload.group_ids) : undefined;
  if (groupIds) {
    await ensureGroups(groupIds);
  }

  await knex.transaction(async (trx) => {
    if (Object.keys(updates).length) {
      updates.updated_at = trx.fn.now();
      await trx('guardian_policies').where({ id: policyId }).update(updates);
    }
    if (groupIds) {
      await trx('guardian_policy_groups').where({ policy_id: policyId }).del();
      if (groupIds.length) {
        await trx('guardian_policy_groups').insert(groupIds.map((groupId) => ({ policy_id: policyId, group_id: groupId })));
      }
    }
  });

  await notifyConfigRefresh('policies', policyId);
  return fetchPolicyWithGroups(policyId);
}

async function deletePolicy(policyId) {
  const existing = await knex('guardian_policies').where({ id: policyId }).first();
  if (!existing) {
    throw new AppError(404, 'Policy not found');
  }
  await knex('guardian_policies').where({ id: policyId }).del();
  await notifyConfigRefresh('policies', policyId);
  return { id: policyId };
}

module.exports = {
  listPolicies,
  createPolicy,
  updatePolicy,
  deletePolicy,
  fetchPolicyWithGroups
};
