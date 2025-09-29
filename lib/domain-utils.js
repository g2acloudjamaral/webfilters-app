function normalizeDomain(domain) {
  return String(domain || '').trim().toLowerCase();
}

function domainMatches(candidate, target) {
  const normalizedCandidate = normalizeDomain(candidate);
  const normalizedTarget = normalizeDomain(target);

  if (!normalizedCandidate || !normalizedTarget) {
    return false;
  }

  if (normalizedCandidate === normalizedTarget) {
    return true;
  }

  return normalizedCandidate.endsWith(`.${normalizedTarget}`);
}

function findDomainMatch(domain, list = []) {
  return list.find((item) => domainMatches(domain, item));
}

module.exports = {
  normalizeDomain,
  domainMatches,
  findDomainMatch
};
