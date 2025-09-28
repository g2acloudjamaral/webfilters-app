function normalizeDomain(domain) {
  if (!domain) {
    return '';
  }
  const trimmed = domain.trim().toLowerCase();
  if (!trimmed) {
    return '';
  }
  const withoutSpaces = trimmed.includes(' ') ? trimmed.split(' ').pop() : trimmed;
  if (withoutSpaces.startsWith('www.')) {
    return withoutSpaces.substring(4);
  }
  return withoutSpaces;
}

module.exports = { normalizeDomain };