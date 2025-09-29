const knex = require('../../db/knex');
const { AppError } = require('../../utils/errors');
const { notifyConfigRefresh } = require('./notifier');

function normalizeArray(value) {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

async function ensureGroupsExist(groupIds = []) {
  if (!groupIds.length) {
    return;
  }
  const rows = await knex('guardian_groups').select('id').whereIn('id', groupIds);
  if (rows.length !== groupIds.length) {
    throw new AppError(400, 'One or more groups were not found');
  }
}

async function loadAggregatedUsers(userIds) {
  const query = knex('guardian_users').select('*').orderBy('display_name', 'asc');
  if (userIds && userIds.length) {
    query.whereIn('id', userIds);
  }
  const rows = await query;
  if (rows.length === 0) {
    return [];
  }

  const map = new Map();
  rows.forEach((row) => {
    map.set(row.id, {
      id: row.id,
      display_name: row.display_name,
      metadata: row.metadata || {},
      group_ids: [],
      ip_addresses: [],
      ip_ranges: [],
      mac_addresses: [],
      aliases: [],
      created_at: row.created_at,
      updated_at: row.updated_at
    });
  });

  const ids = rows.map((row) => row.id);
  const [groupLinks, networks, macs, aliases] = await Promise.all([
    knex('guardian_user_groups').select('user_id', 'group_id').whereIn('user_id', ids),
    knex('guardian_user_network_assignments').select('user_id', 'assignment_type', 'value').whereIn('user_id', ids),
    knex('guardian_user_mac_assignments').select('user_id', 'mac_address').whereIn('user_id', ids),
    knex('guardian_user_aliases').select('user_id', 'hostname').whereIn('user_id', ids)
  ]);

  groupLinks.forEach((link) => {
    const target = map.get(link.user_id);
    if (target) {
      target.group_ids.push(link.group_id);
    }
  });

  networks.forEach((network) => {
    const target = map.get(network.user_id);
    if (!target) {
      return;
    }
    if (network.assignment_type === 'ip') {
      target.ip_addresses.push(network.value);
    } else {
      target.ip_ranges.push(network.value);
    }
  });

  macs.forEach((row) => {
    const target = map.get(row.user_id);
    if (target) {
      target.mac_addresses.push(row.mac_address.toLowerCase());
    }
  });

  aliases.forEach((row) => {
    const target = map.get(row.user_id);
    if (target) {
      target.aliases.push(row.hostname.toLowerCase());
    }
  });

  return Array.from(map.values());
}

async function listUsers() {
  return loadAggregatedUsers();
}

async function getUserById(userId) {
  const users = await loadAggregatedUsers([userId]);
  if (!users.length) {
    throw new AppError(404, 'User not found');
  }
  return users[0];
}

async function createUser(payload) {
  if (!payload || !payload.display_name) {
    throw new AppError(400, 'display_name is required');
  }
  const groupIds = normalizeArray(payload.group_ids);
  await ensureGroupsExist(groupIds);

  const ipAddresses = normalizeArray(payload.ip_addresses);
  const ipRanges = normalizeArray(payload.ip_ranges);
  const macAddresses = normalizeArray(payload.mac_addresses);
  const aliases = normalizeArray(payload.aliases).map((hostname) => hostname.toLowerCase());
  const metadata = payload.metadata && typeof payload.metadata === 'object' ? payload.metadata : {};

  let createdUser;
  await knex.transaction(async (trx) => {
    const [userRow] = await trx('guardian_users')
      .insert({
        display_name: payload.display_name,
        metadata,
        aliases
      })
      .returning('*');

    createdUser = userRow;

    if (groupIds.length) {
      const entries = groupIds.map((groupId) => ({ user_id: userRow.id, group_id: groupId }));
      await trx('guardian_user_groups').insert(entries);
    }

    const networkRows = [];
    ipAddresses.forEach((value) => {
      networkRows.push({ user_id: userRow.id, assignment_type: 'ip', value });
    });
    ipRanges.forEach((value) => {
      networkRows.push({ user_id: userRow.id, assignment_type: 'range', value });
    });
    if (networkRows.length) {
      await trx('guardian_user_network_assignments').insert(networkRows);
    }

    if (macAddresses.length) {
      const macRows = macAddresses.map((mac) => ({ user_id: userRow.id, mac_address: mac.toLowerCase() }));
      await trx('guardian_user_mac_assignments').insert(macRows);
    }

    if (aliases.length) {
      const aliasRows = aliases.map((hostname) => ({ user_id: userRow.id, hostname }));
      await trx('guardian_user_aliases').insert(aliasRows);
    }
  });

  await notifyConfigRefresh('users', createdUser.id);
  const [user] = await loadAggregatedUsers([createdUser.id]);
  return user;
}

async function replaceAssignments(trx, userId, { groupIds, ipAddresses, ipRanges, macAddresses, aliases }) {
  if (groupIds) {
    await trx('guardian_user_groups').where({ user_id: userId }).del();
    if (groupIds.length) {
      await trx('guardian_user_groups').insert(groupIds.map((groupId) => ({ user_id: userId, group_id: groupId })));
    }
  }

  if (ipAddresses || ipRanges) {
    await trx('guardian_user_network_assignments').where({ user_id: userId }).del();
    const rows = [];
    (ipAddresses || []).forEach((value) => rows.push({ user_id: userId, assignment_type: 'ip', value }));
    (ipRanges || []).forEach((value) => rows.push({ user_id: userId, assignment_type: 'range', value }));
    if (rows.length) {
      await trx('guardian_user_network_assignments').insert(rows);
    }
  }

  if (macAddresses) {
    await trx('guardian_user_mac_assignments').where({ user_id: userId }).del();
    if (macAddresses.length) {
      await trx('guardian_user_mac_assignments').insert(
        macAddresses.map((mac) => ({ user_id: userId, mac_address: mac.toLowerCase() }))
      );
    }
  }

  if (aliases) {
    await trx('guardian_user_aliases').where({ user_id: userId }).del();
    if (aliases.length) {
      await trx('guardian_user_aliases').insert(
        aliases.map((hostname) => ({ user_id: userId, hostname }))
      );
    }
  }
}

async function updateUser(userId, payload) {
  const existing = await knex('guardian_users').where({ id: userId }).first();
  if (!existing) {
    throw new AppError(404, 'User not found');
  }

  const groupIds = payload.group_ids !== undefined ? normalizeArray(payload.group_ids) : undefined;
  if (groupIds) {
    await ensureGroupsExist(groupIds);
  }
  const ipAddresses = payload.ip_addresses !== undefined ? normalizeArray(payload.ip_addresses) : undefined;
  const ipRanges = payload.ip_ranges !== undefined ? normalizeArray(payload.ip_ranges) : undefined;
  const macAddresses = payload.mac_addresses !== undefined ? normalizeArray(payload.mac_addresses) : undefined;
  const aliases = payload.aliases !== undefined ? normalizeArray(payload.aliases).map((hostname) => hostname.toLowerCase()) : undefined;
  const metadata = payload.metadata && typeof payload.metadata === 'object' ? payload.metadata : undefined;

  await knex.transaction(async (trx) => {
    const next = {};
    if (payload.display_name) {
      next.display_name = payload.display_name;
    }
    if (metadata !== undefined) {
      next.metadata = metadata;
    }
    if (payload.aliases !== undefined) {
      next.aliases = aliases;
    }
    if (Object.keys(next).length) {
      next.updated_at = trx.fn.now();
      await trx('guardian_users').where({ id: userId }).update(next);
    }

    await replaceAssignments(trx, userId, {
      groupIds,
      ipAddresses,
      ipRanges,
      macAddresses,
      aliases
    });
  });

  await notifyConfigRefresh('users', userId);
  const [user] = await loadAggregatedUsers([userId]);
  return user;
}

async function deleteUser(userId) {
  const existing = await knex('guardian_users').where({ id: userId }).first();
  if (!existing) {
    throw new AppError(404, 'User not found');
  }
  await knex('guardian_users').where({ id: userId }).del();
  await notifyConfigRefresh('users', userId);
  return { id: userId };
}

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser
};
