const knex = require('../src/db/knex');
const redis = require('../src/redis/client');
const { etlQueue } = require('../src/queues/etlQueue');
const { CATEGORIES } = require('../../etl-node-project/config');

async function resetDatabase() {
  await knex.raw('TRUNCATE TABLE client_domain_override, client_category_policy, client_ips, client_users, api_keys, query_audit, clients RESTART IDENTITY CASCADE');
  await knex('domains').del();
  await knex('categories').del();

  const categories = Array.isArray(CATEGORIES) ? CATEGORIES : [];
  if (categories.length > 0) {
    const rows = categories.map(category => ({
      slug: category.slug,
      name: category.name,
      description: category.description || null,
      default_action: category.defaultAction || 'block'
    }));
    await knex('categories').insert(rows);
  }

  await etlQueue.drain(true);
  await etlQueue.clean(0, 1000, 'completed');
  await etlQueue.clean(0, 1000, 'failed');
  await redis.flushdb();
}

beforeAll(async () => {
  if (redis.status !== 'ready') {
    await redis.connect();
  }
  await resetDatabase();
});

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  try {
    await redis.flushdb();
    await etlQueue.close();
  } finally {
    await redis.quit();
    await knex.destroy();
  }
});