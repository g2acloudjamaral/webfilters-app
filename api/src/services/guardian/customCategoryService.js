const knex = require('../../db/knex');
const { AppError } = require('../../utils/errors');
const { notifyConfigRefresh } = require('./notifier');

function normalizeArray(value) {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

function formatCategory(row, domains) {
  return {
    slug: row.slug,
    name: row.name,
    description: row.description || '',
    domains: domains || [],
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function loadDomains(slug, trx = knex) {
  const rows = await trx('guardian_custom_category_domains')
    .where({ category_slug: slug })
    .select('domain_name');
  return rows.map((row) => row.domain_name);
}

async function listCustomCategories() {
  const categories = await knex('guardian_custom_categories').select('*').orderBy('name', 'asc');
  if (!categories.length) {
    return [];
  }
  const slugs = categories.map((category) => category.slug);
  const domainRows = await knex('guardian_custom_category_domains')
    .select('category_slug', 'domain_name')
    .whereIn('category_slug', slugs);

  const domainMap = new Map();
  domainRows.forEach((row) => {
    if (!domainMap.has(row.category_slug)) {
      domainMap.set(row.category_slug, []);
    }
    domainMap.get(row.category_slug).push(row.domain_name);
  });

  return categories.map((category) => formatCategory(category, domainMap.get(category.slug) || []));
}

async function getCustomCategory(slug) {
  const category = await knex('guardian_custom_categories').where({ slug }).first();
  if (!category) {
    throw new AppError(404, 'Custom category not found');
  }
  const domains = await loadDomains(slug);
  return formatCategory(category, domains);
}

async function createCustomCategory(payload) {
  if (!payload || !payload.slug || !payload.name) {
    throw new AppError(400, 'slug and name are required');
  }
  const slug = payload.slug.toLowerCase();
  const domains = normalizeArray(payload.domains).map((domain) => domain.toLowerCase());

  await knex.transaction(async (trx) => {
    await trx('guardian_custom_categories').insert({
      slug,
      name: payload.name,
      description: payload.description || null
    });
    if (domains.length) {
      await trx('guardian_custom_category_domains').insert(
        domains.map((domain) => ({ category_slug: slug, domain_name: domain }))
      );
    }
  });

  await notifyConfigRefresh('customCategories', slug);
  return getCustomCategory(slug);
}

async function updateCustomCategory(slug, payload) {
  const existing = await knex('guardian_custom_categories').where({ slug }).first();
  if (!existing) {
    throw new AppError(404, 'Custom category not found');
  }
  const updates = {};
  if (payload.name) {
    updates.name = payload.name;
  }
  if (payload.description !== undefined) {
    updates.description = payload.description;
  }

  await knex.transaction(async (trx) => {
    if (Object.keys(updates).length) {
      updates.updated_at = trx.fn.now();
      await trx('guardian_custom_categories').where({ slug }).update(updates);
    }
    if (payload.domains !== undefined) {
      const domains = normalizeArray(payload.domains).map((domain) => domain.toLowerCase());
      await trx('guardian_custom_category_domains').where({ category_slug: slug }).del();
      if (domains.length) {
        await trx('guardian_custom_category_domains').insert(
          domains.map((domain) => ({ category_slug: slug, domain_name: domain }))
        );
      }
    }
  });

  await notifyConfigRefresh('customCategories', slug);
  return getCustomCategory(slug);
}

async function deleteCustomCategory(slug) {
  const existing = await knex('guardian_custom_categories').where({ slug }).first();
  if (!existing) {
    throw new AppError(404, 'Custom category not found');
  }
  await knex('guardian_custom_categories').where({ slug }).del();
  await notifyConfigRefresh('customCategories', slug);
  return { slug };
}

module.exports = {
  listCustomCategories,
  getCustomCategory,
  createCustomCategory,
  updateCustomCategory,
  deleteCustomCategory
};
