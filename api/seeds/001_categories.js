const { CATEGORIES } = require('../../etl-node-project/config');

exports.seed = async function seed(knex) {
  const categories = Array.isArray(CATEGORIES) ? CATEGORIES : [];
  const rows = categories.map(category => ({
    slug: category.slug,
    name: category.name,
    description: category.description || null,
    default_action: category.defaultAction || 'block',
    created_at: knex.fn.now(),
    updated_at: knex.fn.now()
  }));

  await knex('categories').del();
  if (rows.length > 0) {
    await knex('categories').insert(rows);
  }
};