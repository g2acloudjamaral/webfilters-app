const knex = require('../../db/knex');
const { AppError } = require('../../utils/errors');
const { notifyConfigRefresh } = require('./notifier');

function toArray(value) {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function cleanObject(obj = {}) {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined && value !== null));
}

function formatGroup(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    enforce_safe_search: Boolean(row.enforce_safe_search),
    blocked_categories: row.blocked_categories || [],
    allowed_categories: row.allowed_categories || [],
    data_quota: row.data_quota || {},
    screen_time: row.screen_time || {},
    schedules: row.schedules || [],
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function listGroups() {
  const rows = await knex('guardian_groups').select('*').orderBy('name', 'asc');
  return rows.map(formatGroup);
}

function buildGroupPayload(payload) {
  if (!payload || !payload.name) {
    throw new AppError(400, 'Group name is required');
  }

  const next = {
    name: payload.name,
    description: payload.description || null,
    enforce_safe_search: payload.enforce_safe_search === true,
    blocked_categories: toArray(payload.blocked_categories),
    allowed_categories: toArray(payload.allowed_categories),
    data_quota: cleanObject(payload.data_quota),
    screen_time: cleanObject(payload.screen_time),
    schedules: Array.isArray(payload.schedules) ? payload.schedules : []
  };

  return next;
}

async function createGroup(payload) {
  const data = buildGroupPayload(payload);
  const [row] = await knex('guardian_groups')
    .insert(data)
    .returning('*');
  await notifyConfigRefresh('groups', row.id);
  return formatGroup(row);
}

async function updateGroup(groupId, payload) {
  const existing = await knex('guardian_groups').where({ id: groupId }).first();
  if (!existing) {
    throw new AppError(404, 'Group not found');
  }

  const data = buildGroupPayload({ ...existing, ...payload, name: payload.name || existing.name });
  data.updated_at = knex.fn.now();

  const [row] = await knex('guardian_groups')
    .where({ id: groupId })
    .update(data)
    .returning('*');

  await notifyConfigRefresh('groups', groupId);
  return formatGroup(row);
}

async function deleteGroup(groupId) {
  const existing = await knex('guardian_groups').where({ id: groupId }).first();
  if (!existing) {
    throw new AppError(404, 'Group not found');
  }

  const usersCount = await knex('guardian_user_groups').where({ group_id: groupId }).count({ total: '*' }).first();
  if (Number(usersCount?.total || 0) > 0) {
    throw new AppError(409, 'Group is associated with users and cannot be removed');
  }

  await knex('guardian_groups').where({ id: groupId }).del();
  await notifyConfigRefresh('groups', groupId);
  return { id: groupId };
}

module.exports = {
  listGroups,
  createGroup,
  updateGroup,
  deleteGroup
};
