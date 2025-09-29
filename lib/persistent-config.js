const { normalizeDomain } = require('./domain-utils');

async function hasGuardianSchema(knex) {
  const exists = await knex.schema.hasTable('guardian_groups');
  return exists;
}

function ensureArray(value) {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value : value.values || [];
}

function ensureObject(value, fallback = {}) {
  if (!value || typeof value !== 'object') {
    return fallback;
  }
  return value;
}

async function loadCategories(knex) {
  const categories = await knex('categories').select('slug', 'description');
  const domains = await knex('domains').select('domain_name', 'category_slug');
  const result = {};

  categories.forEach((category) => {
    result[category.slug] = {
      description: category.description || '',
      domains: []
    };
  });

  domains.forEach((row) => {
    if (!row.category_slug || !result[row.category_slug]) {
      return;
    }
    const domain = normalizeDomain(row.domain_name);
    if (domain) {
      result[row.category_slug].domains.push(domain);
    }
  });

  return result;
}

async function loadCustomCategories(knex) {
  const categories = await knex('guardian_custom_categories').select('slug', 'name', 'description');
  const domains = await knex('guardian_custom_category_domains')
    .select('category_slug', 'domain_name');

  const result = {};
  categories.forEach((category) => {
    result[category.slug] = {
      name: category.name,
      description: category.description || '',
      domains: []
    };
  });

  domains.forEach((row) => {
    if (!row.category_slug || !result[row.category_slug]) {
      return;
    }
    const domain = normalizeDomain(row.domain_name);
    if (domain) {
      result[row.category_slug].domains.push(domain);
    }
  });

  return result;
}

function mapGroupRow(row) {
  const blocked = ensureArray(row.blocked_categories);
  const allowed = ensureArray(row.allowed_categories);
  const dataQuota = ensureObject(row.data_quota);
  const screenTime = ensureObject(row.screen_time);
  const schedules = ensureArray(row.schedules);

  const group = {
    id: row.id,
    displayName: row.name,
    blockedCategories: blocked,
    allowedCategories: allowed,
    enforceSafeSearch: Boolean(row.enforce_safe_search),
    dataQuota: Object.keys(dataQuota).length ? dataQuota : undefined,
    screenTime: Object.keys(screenTime).length ? screenTime : undefined,
    schedules: schedules
  };

  return group;
}

async function loadGroups(knex) {
  const rows = await knex('guardian_groups').select('*').orderBy('name', 'asc');
  return rows.map(mapGroupRow);
}

async function loadUsers(knex) {
  const users = await knex('guardian_users').select('*');
  const groups = await knex('guardian_user_groups').select('user_id', 'group_id');
  const networks = await knex('guardian_user_network_assignments').select('*');
  const macs = await knex('guardian_user_mac_assignments').select('user_id', 'mac_address');
  const aliases = await knex('guardian_user_aliases').select('user_id', 'hostname');

  const userMap = new Map();
  users.forEach((user) => {
    userMap.set(user.id, {
      id: user.id,
      displayName: user.display_name,
      groups: [],
      ipAssignments: [],
      ipRangeAssignments: [],
      macAssignments: [],
      aliases: [],
      metadata: ensureObject(user.metadata, {})
    });
  });

  groups.forEach((link) => {
    const target = userMap.get(link.user_id);
    if (target) {
      target.groups.push(link.group_id);
    }
  });

  networks.forEach((assignment) => {
    const target = userMap.get(assignment.user_id);
    if (!target) {
      return;
    }
    const value = assignment.value;
    if (assignment.assignment_type === 'ip') {
      target.ipAssignments.push(value);
    } else {
      target.ipRangeAssignments.push(value);
    }
  });

  macs.forEach((row) => {
    const target = userMap.get(row.user_id);
    if (target) {
      target.macAssignments.push(row.mac_address.toLowerCase());
    }
  });

  aliases.forEach((row) => {
    const target = userMap.get(row.user_id);
    if (target) {
      target.aliases.push(row.hostname.toLowerCase());
    }
  });

  return Array.from(userMap.values());
}

async function loadPolicies(knex) {
  const policies = await knex('guardian_policies').select('*');
  const policyGroups = await knex('guardian_policy_groups').select('policy_id', 'group_id');
  const groupMap = new Map();

  policyGroups.forEach((row) => {
    if (!groupMap.has(row.policy_id)) {
      groupMap.set(row.policy_id, []);
    }
    groupMap.get(row.policy_id).push(row.group_id);
  });

  return policies.map((policy) => {
    const payload = ensureObject(policy.payload, {});
    const base = {
      id: policy.id,
      name: policy.name,
      type: policy.type,
      groups: groupMap.get(policy.id) || []
    };
    return { ...base, ...payload };
  });
}

async function loadPersistentConfig({ knex, baseConfig }) {
  const hasSchema = await hasGuardianSchema(knex);
  if (!hasSchema) {
    return baseConfig;
  }

  const [categories, customCategories, groups, users, policies] = await Promise.all([
    loadCategories(knex).catch(() => baseConfig.categories || {}),
    loadCustomCategories(knex).catch(() => baseConfig.customCategories || {}),
    loadGroups(knex).catch(() => baseConfig.groups || []),
    loadUsers(knex).catch(() => baseConfig.users || []),
    loadPolicies(knex).catch(() => baseConfig.policies || [])
  ]);

  return {
    ...baseConfig,
    categories,
    customCategories,
    groups,
    users,
    policies
  };
}

module.exports = {
  loadPersistentConfig
};
