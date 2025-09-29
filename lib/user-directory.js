const { matchesAnyCidr } = require('./network-utils');
const { normalizeDomain } = require('./domain-utils');

class UserDirectory {
  constructor(config) {
    this.groups = new Map((config.groups || []).map((group) => [group.id, group]));
    this.users = new Map((config.users || []).map((user) => [user.id, user]));
    this.defaultGroup = this.groups.get('default');
    this.domainAliases = new Map();

    for (const user of config.users || []) {
      if (Array.isArray(user.aliases)) {
        for (const alias of user.aliases) {
          this.domainAliases.set(normalizeDomain(alias), user.id);
        }
      }
    }
  }

  resolveUserContext({ ip, mac, hostname }) {
    let matchedUser = null;

    if (mac) {
      matchedUser = this._findByMac(mac);
    }

    if (!matchedUser && ip) {
      matchedUser = this._findByIp(ip);
    }

    if (!matchedUser && hostname) {
      matchedUser = this._findByAlias(hostname);
    }

    if (!matchedUser) {
      return {
        id: 'anonymous',
        displayName: 'Usuário Anônimo',
        groups: [this.defaultGroup?.id].filter(Boolean),
        source: 'anonymous'
      };
    }

    const groups = (matchedUser.groups || []).filter((groupId) => this.groups.has(groupId));

    if (!groups.length && this.defaultGroup) {
      groups.push(this.defaultGroup.id);
    }

    return {
      id: matchedUser.id,
      displayName: matchedUser.displayName || matchedUser.id,
      groups,
      source: matchedUser.id
    };
  }

  _findByMac(mac) {
    const normalizedMac = mac?.toLowerCase();
    if (!normalizedMac) {
      return null;
    }

    for (const user of this.users.values()) {
      if (user.macAssignments?.some((candidate) => candidate.toLowerCase() === normalizedMac)) {
        return user;
      }
    }

    return null;
  }

  _findByIp(ip) {
    for (const user of this.users.values()) {
      if (user.ipAssignments?.includes(ip)) {
        return user;
      }

      if (matchesAnyCidr(ip, user.ipRangeAssignments)) {
        return user;
      }
    }

    return null;
  }

  _findByAlias(hostname) {
    const normalized = normalizeDomain(hostname);
    const userId = this.domainAliases.get(normalized);
    if (!userId) {
      return null;
    }

    return this.users.get(userId) || null;
  }

  getGroup(groupId) {
    return this.groups.get(groupId);
  }
}

module.exports = {
  UserDirectory
};
