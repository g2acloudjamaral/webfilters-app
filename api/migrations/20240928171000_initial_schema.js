const tableNames = {
  clients: 'clients',
  clientUsers: 'client_users',
  clientIps: 'client_ips',
  categories: 'categories',
  domains: 'domains',
  clientCategoryPolicy: 'client_category_policy',
  clientDomainOverride: 'client_domain_override',
  apiKeys: 'api_keys',
  queryAudit: 'query_audit'
};

exports.up = async function up(knex) {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');

  const hasClients = await knex.schema.hasTable(tableNames.clients);
  if (!hasClients) {
    await knex.schema.createTable(tableNames.clients, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('name', 120).notNullable();
      table.string('status', 20).notNullable().defaultTo('active');
      table.timestamps(true, true);
    });
  }

  const hasClientUsers = await knex.schema.hasTable(tableNames.clientUsers);
  if (!hasClientUsers) {
    await knex.schema.createTable(tableNames.clientUsers, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('client_id').notNullable()
        .references('id').inTable(tableNames.clients)
        .onDelete('CASCADE');
      table.string('email', 150).notNullable().unique();
      table.text('password_hash').notNullable();
      table.enu('role', ['owner', 'admin', 'viewer'], { useNative: true, enumName: 'client_user_role' }).notNullable();
      table.timestamp('last_login');
      table.timestamps(true, true);
    });
  }

  const hasCategories = await knex.schema.hasTable(tableNames.categories);
  if (!hasCategories) {
    await knex.schema.createTable(tableNames.categories, table => {
      table.string('slug', 50).primary();
      table.string('name', 120).notNullable();
      table.text('description');
      table.enu('default_action', ['allow', 'block'], { useNative: true, enumName: 'category_default_action' }).notNullable().defaultTo('block');
      table.timestamps(true, true);
    });
  }

  const hasDomains = await knex.schema.hasTable(tableNames.domains);
  if (!hasDomains) {
    await knex.schema.createTable(tableNames.domains, table => {
      table.string('domain_name', 255).primary();
      table.string('category_slug', 50)
        .references('slug').inTable(tableNames.categories)
        .onDelete('SET NULL');
      table.string('source_url', 512);
      table.timestamp('last_updated').defaultTo(knex.fn.now());
    });
  }
  await knex.raw('CREATE INDEX IF NOT EXISTS idx_domains_category_slug ON domains (category_slug)');

  const hasClientIps = await knex.schema.hasTable(tableNames.clientIps);
  if (!hasClientIps) {
    await knex.schema.createTable(tableNames.clientIps, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('client_id').notNullable()
        .references('id').inTable(tableNames.clients)
        .onDelete('CASCADE');
      table.specificType('ip_cidr', 'inet').notNullable();
      table.string('description', 255);
      table.boolean('enabled').notNullable().defaultTo(true);
      table.timestamps(true, true);
      table.unique(['client_id', 'ip_cidr']);
    });
  }

  const hasClientCategoryPolicy = await knex.schema.hasTable(tableNames.clientCategoryPolicy);
  if (!hasClientCategoryPolicy) {
    await knex.schema.createTable(tableNames.clientCategoryPolicy, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('client_id').notNullable()
        .references('id').inTable(tableNames.clients)
        .onDelete('CASCADE');
      table.string('category_slug', 50).notNullable()
        .references('slug').inTable(tableNames.categories)
        .onDelete('CASCADE');
      table.enu('scope', ['global', 'ip'], { useNative: true, enumName: 'category_policy_scope' }).notNullable().defaultTo('global');
      table.uuid('client_ip_id')
        .references('id').inTable(tableNames.clientIps)
        .onDelete('CASCADE');
      table.enu('action', ['allow', 'block'], { useNative: true, enumName: 'category_policy_action' }).notNullable();
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.unique(['client_id', 'category_slug', 'scope', 'client_ip_id']);
    });
  }

  const hasClientDomainOverride = await knex.schema.hasTable(tableNames.clientDomainOverride);
  if (!hasClientDomainOverride) {
    await knex.schema.createTable(tableNames.clientDomainOverride, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('client_id').notNullable()
        .references('id').inTable(tableNames.clients)
        .onDelete('CASCADE');
      table.uuid('client_ip_id')
        .references('id').inTable(tableNames.clientIps)
        .onDelete('CASCADE');
      table.string('domain_name', 255).notNullable();
      table.enu('action', ['allow', 'block'], { useNative: true, enumName: 'domain_override_action' }).notNullable();
      table.text('notes');
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.unique(['client_id', 'domain_name', 'client_ip_id']);
    });
  }
  await knex.raw('CREATE INDEX IF NOT EXISTS idx_client_domain_override_domain ON client_domain_override (domain_name)');

  const hasApiKeys = await knex.schema.hasTable(tableNames.apiKeys);
  if (!hasApiKeys) {
    await knex.schema.createTable(tableNames.apiKeys, table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('client_id').notNullable()
        .references('id').inTable(tableNames.clients)
        .onDelete('CASCADE');
      table.string('name', 120);
      table.text('token_hash').notNullable();
      table.specificType('scopes', 'text[]');
      table.timestamp('expires_at');
      table.boolean('revoked').notNullable().defaultTo(false);
      table.timestamps(true, true);
    });
  }

  const hasQueryAudit = await knex.schema.hasTable(tableNames.queryAudit);
  if (!hasQueryAudit) {
    await knex.schema.createTable(tableNames.queryAudit, table => {
      table.bigIncrements('id').primary();
      table.uuid('client_id')
        .references('id').inTable(tableNames.clients)
        .onDelete('SET NULL');
      table.specificType('client_ip', 'inet');
      table.string('domain_name', 255);
      table.enu('action', ['allow', 'block'], { useNative: true, enumName: 'query_audit_action' }).notNullable();
      table.string('reason', 255);
      table.enu('resolved_by', ['allowlist', 'denylist', 'category', 'fallback', 'unauthorized'], { useNative: true, enumName: 'query_audit_resolved_by' });
      table.timestamp('logged_at').defaultTo(knex.fn.now());
    });
  }
};

exports.down = async function down(knex) {
  await knex.schema.dropTableIfExists(tableNames.queryAudit);
  await knex.schema.dropTableIfExists(tableNames.apiKeys);
  await knex.schema.dropTableIfExists(tableNames.clientDomainOverride);
  await knex.schema.dropTableIfExists(tableNames.clientCategoryPolicy);
  await knex.schema.dropTableIfExists(tableNames.clientIps);
  await knex.schema.dropTableIfExists(tableNames.domains);
  await knex.schema.dropTableIfExists(tableNames.categories);
  await knex.schema.dropTableIfExists(tableNames.clientUsers);
  await knex.schema.dropTableIfExists(tableNames.clients);

  await knex.raw('DROP TYPE IF EXISTS query_audit_resolved_by');
  await knex.raw('DROP TYPE IF EXISTS query_audit_action');
  await knex.raw('DROP TYPE IF EXISTS domain_override_action');
  await knex.raw('DROP TYPE IF EXISTS category_policy_action');
  await knex.raw('DROP TYPE IF EXISTS category_policy_scope');
  await knex.raw('DROP TYPE IF EXISTS category_default_action');
  await knex.raw('DROP TYPE IF EXISTS client_user_role');

  await knex.raw('DROP EXTENSION IF EXISTS "pgcrypto"');
};