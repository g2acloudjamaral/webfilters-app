const tables = {
  groups: 'guardian_groups',
  users: 'guardian_users',
  userGroups: 'guardian_user_groups',
  networkAssignments: 'guardian_user_network_assignments',
  macAssignments: 'guardian_user_mac_assignments',
  aliasAssignments: 'guardian_user_aliases',
  customCategories: 'guardian_custom_categories',
  customCategoryDomains: 'guardian_custom_category_domains',
  policies: 'guardian_policies',
  policyGroups: 'guardian_policy_groups',
  queryLogs: 'guardian_query_logs'
};

exports.up = async function up(knex) {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');

  const hasEnum = await knex.raw(
    "SELECT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'guardian_network_assignment_type')"
  );
  if (!hasEnum.rows[0].exists) {
    await knex.raw("CREATE TYPE guardian_network_assignment_type AS ENUM ('ip', 'range')");
  }

  const hasGroups = await knex.schema.hasTable(tables.groups);
  if (!hasGroups) {
    await knex.schema.createTable(tables.groups, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('name', 120).notNullable();
      table.text('description');
      table.boolean('enforce_safe_search').notNullable().defaultTo(false);
      table.jsonb('blocked_categories').notNullable().defaultTo(knex.raw("'[]'::jsonb"));
      table.jsonb('allowed_categories').notNullable().defaultTo(knex.raw("'[]'::jsonb"));
      table.jsonb('data_quota').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
      table.jsonb('screen_time').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
      table.jsonb('schedules').notNullable().defaultTo(knex.raw("'[]'::jsonb"));
      table.timestamps(true, true);
      table.unique(['name']);
    });
  }

  const hasUsers = await knex.schema.hasTable(tables.users);
  if (!hasUsers) {
    await knex.schema.createTable(tables.users, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('display_name', 150).notNullable();
      table.jsonb('metadata').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
      table.jsonb('aliases').notNullable().defaultTo(knex.raw("'[]'::jsonb"));
      table.timestamps(true, true);
    });
  }

  const hasUserGroups = await knex.schema.hasTable(tables.userGroups);
  if (!hasUserGroups) {
    await knex.schema.createTable(tables.userGroups, table => {
      table.uuid('user_id').notNullable()
        .references('id').inTable(tables.users)
        .onDelete('CASCADE');
      table.uuid('group_id').notNullable()
        .references('id').inTable(tables.groups)
        .onDelete('CASCADE');
      table.primary(['user_id', 'group_id']);
    });
  }

  const hasNetwork = await knex.schema.hasTable(tables.networkAssignments);
  if (!hasNetwork) {
    await knex.schema.createTable(tables.networkAssignments, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').notNullable()
        .references('id').inTable(tables.users)
        .onDelete('CASCADE');
      table.enu('assignment_type', ['ip', 'range'], {
        useNative: true,
        enumName: 'guardian_network_assignment_type'
      }).notNullable();
      table.string('value', 64).notNullable();
      table.timestamps(true, true);
      table.unique(['user_id', 'assignment_type', 'value']);
    });
  }

  const hasMac = await knex.schema.hasTable(tables.macAssignments);
  if (!hasMac) {
    await knex.schema.createTable(tables.macAssignments, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').notNullable()
        .references('id').inTable(tables.users)
        .onDelete('CASCADE');
      table.string('mac_address', 64).notNullable();
      table.timestamps(true, true);
      table.unique(['user_id', 'mac_address']);
    });
  }

  const hasAlias = await knex.schema.hasTable(tables.aliasAssignments);
  if (!hasAlias) {
    await knex.schema.createTable(tables.aliasAssignments, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').notNullable()
        .references('id').inTable(tables.users)
        .onDelete('CASCADE');
      table.string('hostname', 255).notNullable();
      table.timestamps(true, true);
      table.unique(['user_id', 'hostname']);
    });
  }

  const hasCustomCategories = await knex.schema.hasTable(tables.customCategories);
  if (!hasCustomCategories) {
    await knex.schema.createTable(tables.customCategories, table => {
      table.string('slug', 100).primary();
      table.string('name', 150).notNullable();
      table.text('description');
      table.timestamps(true, true);
    });
  }

  const hasCustomCategoryDomains = await knex.schema.hasTable(tables.customCategoryDomains);
  if (!hasCustomCategoryDomains) {
    await knex.schema.createTable(tables.customCategoryDomains, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('category_slug', 100).notNullable()
        .references('slug').inTable(tables.customCategories)
        .onDelete('CASCADE');
      table.string('domain_name', 255).notNullable();
      table.timestamps(true, true);
      table.unique(['category_slug', 'domain_name']);
    });
    await knex.raw(
      `CREATE INDEX IF NOT EXISTS idx_guardian_custom_category_domains_category ON ${tables.customCategoryDomains} (category_slug)`
    );
  }

  const hasPolicies = await knex.schema.hasTable(tables.policies);
  if (!hasPolicies) {
    await knex.schema.createTable(tables.policies, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('name', 150).notNullable();
      table.string('type', 80).notNullable();
      table.jsonb('payload').notNullable().defaultTo(knex.raw("'{}'::jsonb"));
      table.timestamps(true, true);
    });
  }

  const hasPolicyGroups = await knex.schema.hasTable(tables.policyGroups);
  if (!hasPolicyGroups) {
    await knex.schema.createTable(tables.policyGroups, table => {
      table.uuid('policy_id').notNullable()
        .references('id').inTable(tables.policies)
        .onDelete('CASCADE');
      table.uuid('group_id').notNullable()
        .references('id').inTable(tables.groups)
        .onDelete('CASCADE');
      table.primary(['policy_id', 'group_id']);
    });
  }

  const hasQueryLogs = await knex.schema.hasTable(tables.queryLogs);
  if (!hasQueryLogs) {
    await knex.schema.createTable(tables.queryLogs, table => {
      table.bigIncrements('id').primary();
      table.uuid('user_id')
        .references('id').inTable(tables.users)
        .onDelete('SET NULL');
      table.uuid('policy_id')
        .references('id').inTable(tables.policies)
        .onDelete('SET NULL');
      table.jsonb('group_ids').notNullable().defaultTo(knex.raw("'[]'::jsonb"));
      table.specificType('client_ip', 'inet');
      table.string('domain_name', 255);
      table.string('action', 30).notNullable();
      table.string('reason', 255);
      table.string('category_id', 120);
      table.bigInteger('bytes_transferred').defaultTo(0);
      table.timestamp('recorded_at').defaultTo(knex.fn.now());
    });
    await knex.raw(
      `CREATE INDEX IF NOT EXISTS idx_guardian_query_logs_user ON ${tables.queryLogs} (user_id)`
    );
    try {
      await knex.raw(
        `CREATE INDEX IF NOT EXISTS idx_guardian_query_logs_domain ON ${tables.queryLogs} USING gin ((lower(domain_name)) gin_trgm_ops)`
      );
    } catch (error) {
      // ignoring missing pg_trgm extension; index is optional
    }
  }
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists(tables.queryLogs);
  await knex.schema.dropTableIfExists(tables.policyGroups);
  await knex.schema.dropTableIfExists(tables.policies);
  await knex.schema.dropTableIfExists(tables.customCategoryDomains);
  await knex.schema.dropTableIfExists(tables.customCategories);
  await knex.schema.dropTableIfExists(tables.aliasAssignments);
  await knex.schema.dropTableIfExists(tables.macAssignments);
  await knex.schema.dropTableIfExists(tables.networkAssignments);
  await knex.schema.dropTableIfExists(tables.userGroups);
  await knex.schema.dropTableIfExists(tables.users);
  await knex.schema.dropTableIfExists(tables.groups);

  await knex.raw('DROP TYPE IF EXISTS guardian_network_assignment_type');
};
