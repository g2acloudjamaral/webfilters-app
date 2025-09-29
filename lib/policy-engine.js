const { normalizeDomain, domainMatches } = require('./domain-utils');

const SAFE_SEARCH_TARGETS = {
  'google.com': 'forcesafesearch.google.com',
  'bing.com': 'strict.bing.com',
  'youtube.com': 'restrict.youtube.com'
};

class PolicyEngine {
  constructor(config, { categoryService }) {
    this.config = config;
    this.categoryService = categoryService;
    this.blockResponseIp = config.dns?.blockResponseIp || '0.0.0.0';
    this.policies = config.policies || [];
  }

  evaluate({ domain, userContext }) {
    const normalizedDomain = normalizeDomain(domain);
    const groupConfigs = this._resolveGroupConfigs(userContext.groups);
    const categoryResult = this.categoryService.classify(normalizedDomain);
    const categoryId = categoryResult?.categoryId || null;

    const safeSearchDecision = this._evaluateSafeSearch(normalizedDomain, groupConfigs);
    if (safeSearchDecision) {
      return safeSearchDecision;
    }

    const customPolicy = this._evaluateCustomPolicies(normalizedDomain, userContext, categoryId);
    if (customPolicy) {
      return customPolicy;
    }

    const blockedByCategory = this._isBlockedByCategory(categoryId, groupConfigs);
    if (blockedByCategory) {
      return {
        action: 'block',
        reason: `Categoria bloqueada (${categoryId})`,
        categoryId,
        responseIp: this.blockResponseIp
      };
    }

    return {
      action: 'allow',
      reason: 'Permitido por padrão',
      categoryId
    };
  }

  _resolveGroupConfigs(groupIds = []) {
    const { groups = [] } = this.config;
    const groupById = new Map(groups.map((group) => [group.id, group]));
    return groupIds
      .map((groupId) => groupById.get(groupId))
      .filter(Boolean);
  }

  _evaluateSafeSearch(domain, groupConfigs) {
    const anyGroupEnforces = groupConfigs.some((group) => group.enforceSafeSearch);
    if (!anyGroupEnforces) {
      return null;
    }

    const match = Object.keys(SAFE_SEARCH_TARGETS).find((provider) => domainMatches(domain, provider));
    if (!match) {
      return null;
    }

    return {
      action: 'rewrite',
      reason: 'SafeSearch obrigatório',
      safeSearchTarget: SAFE_SEARCH_TARGETS[match],
      categoryId: 'safe-search'
    };
  }

  _evaluateCustomPolicies(domain, userContext, categoryId) {
    for (const policy of this.policies) {
      if (policy.type === 'blockDomains' && this._policyAppliesToUser(policy, userContext)) {
        if (policy.domains?.some((item) => domainMatches(domain, item))) {
          return {
            action: policy.action === 'redirect' ? 'redirect' : 'block',
            reason: `Domínio bloqueado por política (${policy.id})`,
            responseIp: this.blockResponseIp,
            redirectTo: policy.redirectTo,
            categoryId: categoryId || 'policy-block',
            policyId: policy.id
          };
        }
      }

      if (policy.type === 'allowCategories' && this._policyAppliesToUser(policy, userContext)) {
        if (policy.categories?.includes(categoryId)) {
          return {
            action: 'allow',
            reason: `Categoria liberada pela política (${policy.id})`,
            categoryId,
            policyId: policy.id
          };
        }
      }
    }

    return null;
  }

  _policyAppliesToUser(policy, userContext) {
    if (!policy.groups || !policy.groups.length) {
      return true;
    }

    return policy.groups.some((groupId) => userContext.groups.includes(groupId));
  }

  _isBlockedByCategory(categoryId, groupConfigs) {
    if (!categoryId) {
      return false;
    }

    for (const group of groupConfigs) {
      if (group.allowedCategories?.includes(categoryId)) {
        return false;
      }

      if (group.blockedCategories?.includes(categoryId)) {
        return true;
      }
    }

    return false;
  }
}

module.exports = {
  PolicyEngine
};
