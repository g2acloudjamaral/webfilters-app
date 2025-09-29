const { domainMatches, normalizeDomain } = require('./domain-utils');

class CategoryService {
  constructor({ categories = {}, customCategories = {} } = {}) {
    this.categories = new Map();
    this.dynamicDomains = new Map();

    this._loadCategories(categories, 'built-in');
    this._loadCategories(customCategories, 'custom');
  }

  _loadCategories(sourceCategories, sourceLabel) {
    Object.entries(sourceCategories).forEach(([categoryId, definition]) => {
      const domains = definition.domains || [];
      const description = definition.description || '';
      this.categories.set(categoryId, {
        id: categoryId,
        description,
        domains: domains.map(normalizeDomain),
        source: sourceLabel
      });
    });
  }

  classify(domain) {
    const normalized = normalizeDomain(domain);

    const dynamic = this.dynamicDomains.get(normalized);
    if (dynamic) {
      return { categoryId: dynamic.categoryId, confidence: dynamic.confidence, source: 'dynamic' };
    }

    for (const [categoryId, definition] of this.categories.entries()) {
      if (definition.domains.some((item) => domainMatches(normalized, item))) {
        return { categoryId, confidence: 1, source: definition.source };
      }
    }

    return null;
  }

  registerDynamicClassification(domain, categoryId, confidence = 0.5) {
    this.dynamicDomains.set(normalizeDomain(domain), { categoryId, confidence });
  }

  getCategoryDetails(categoryId) {
    return this.categories.get(categoryId) || null;
  }

  listCategories() {
    return Array.from(this.categories.values());
  }
}

module.exports = {
  CategoryService
};
