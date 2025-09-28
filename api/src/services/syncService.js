const knex = require('../db/knex');
const redis = require('../redis/client');
const { normalizeDomain } = require('../utils/domain');

function flattenEntries(map) {
  const flat = [];
  map.forEach((value, key) => {
    flat.push(key, value);
  });
  return flat;
}

async function syncClientIPs(clientId, trx) {
  const db = trx || knex;
  const key = `clients:${clientId}:ips`;
  const previous = await redis.smembers(key);

  const cleanup = redis.pipeline();
  if (previous.length > 0) {
    previous.forEach(ip => cleanup.hdel('client_by_ip', ip));
  }
  cleanup.del(key);
  await cleanup.exec();

  const rows = await db('client_ips')
    .select('id', 'ip_cidr')
    .where({ client_id: clientId, enabled: true });

  const activeIps = rows.map(row => row.ip_cidr);
  if (rows.length > 0) {
    const writePipe = redis.pipeline();
    writePipe.sadd(key, ...activeIps);
    rows.forEach(row => {
      writePipe.hset('client_by_ip', row.ip_cidr, clientId);
    });
    await writePipe.exec();
  }

  const removedIps = previous.filter(ip => !activeIps.includes(ip));
  return { activeIps, removedIps };
}

async function syncClientCategories(clientId, trx) {
  const db = trx || knex;
  const categories = await db('categories').select('slug', 'default_action');
  const globalPolicies = await db('client_category_policy')
    .select('category_slug', 'action')
    .where({ client_id: clientId, scope: 'global' });

  const globalKey = `categories:${clientId}`;
  const pipe = redis.pipeline();
  pipe.del(globalKey);
  const merged = new Map();
  categories.forEach(category => {
    merged.set(category.slug, category.default_action || 'block');
  });
  globalPolicies.forEach(policy => {
    merged.set(policy.category_slug, policy.action);
  });
  const flatGlobal = flattenEntries(merged);
  if (flatGlobal.length > 0) {
    pipe.hset(globalKey, ...flatGlobal);
  }

  const activeIps = await db('client_ips')
    .select('ip_cidr')
    .where({ client_id: clientId, enabled: true });

  const scopedPolicies = await db('client_category_policy as ccp')
    .leftJoin('client_ips as ci', 'ci.id', 'ccp.client_ip_id')
    .select('ccp.category_slug', 'ccp.action', 'ci.ip_cidr')
    .where({ 'ccp.client_id': clientId, 'ccp.scope': 'ip' })
    .andWhere('ci.enabled', true);

  const perIp = new Map();
  scopedPolicies.forEach(entry => {
    if (!entry.ip_cidr) {
      return;
    }
    if (!perIp.has(entry.ip_cidr)) {
      perIp.set(entry.ip_cidr, new Map());
    }
    perIp.get(entry.ip_cidr).set(entry.category_slug, entry.action);
  });

  const ipsToReset = new Set(activeIps.map(row => row.ip_cidr));
  perIp.forEach((payload, ip) => {
    ipsToReset.add(ip);
  });

  ipsToReset.forEach(ip => {
    const key = `categories:${clientId}:${ip}`;
    pipe.del(key);
    const payload = perIp.get(ip);
    if (payload) {
      const flat = flattenEntries(payload);
      if (flat.length > 0) {
        pipe.hset(key, ...flat);
      }
    }
  });

  await pipe.exec();
}

async function syncClientOverrides(clientId, activeIps = [], removedIps = [], trx) {
  const db = trx || knex;
  const overrides = await db('client_domain_override')
    .select('domain_name', 'action', 'client_ip_id')
    .where({ client_id: clientId });

  const ipRows = await db('client_ips')
    .select('id', 'ip_cidr')
    .where({ client_id: clientId, enabled: true });

  const ipMap = new Map(ipRows.map(row => [row.id, row.ip_cidr]));
  const allIps = activeIps.length > 0 ? activeIps : ipRows.map(row => row.ip_cidr);

  const globalAllow = new Set();
  const globalDeny = new Set();
  const perIp = new Map();

  overrides.forEach(item => {
    const domain = normalizeDomain(item.domain_name);
    if (!domain) {
      return;
    }
    if (!item.client_ip_id) {
      if (item.action === 'allow') {
        globalAllow.add(domain);
      } else {
        globalDeny.add(domain);
      }
      return;
    }
    const ip = ipMap.get(item.client_ip_id);
    if (!ip) {
      return;
    }
    if (!perIp.has(ip)) {
      perIp.set(ip, { allow: new Set(), deny: new Set() });
    }
    if (item.action === 'allow') {
      perIp.get(ip).allow.add(domain);
    } else {
      perIp.get(ip).deny.add(domain);
    }
  });

  const pipe = redis.pipeline();
  const ipsToHandle = new Set([...allIps, ...removedIps]);

  ipsToHandle.forEach(ip => {
    pipe.del(`allowlist:${ip}`);
    pipe.del(`denylist:${ip}`);
  });

  allIps.forEach(ip => {
    const overridesForIp = perIp.get(ip) || { allow: new Set(), deny: new Set() };
    const allow = new Set([...globalAllow, ...overridesForIp.allow]);
    const deny = new Set([...globalDeny, ...overridesForIp.deny]);
    if (allow.size > 0) {
      pipe.sadd(`allowlist:${ip}`, ...allow);
    }
    if (deny.size > 0) {
      pipe.sadd(`denylist:${ip}`, ...deny);
    }
  });

  await pipe.exec();
}

async function syncClient(clientId, trx) {
  const { activeIps, removedIps } = await syncClientIPs(clientId, trx);
  await Promise.all([
    syncClientCategories(clientId, trx),
    syncClientOverrides(clientId, activeIps, removedIps, trx)
  ]);
}

async function removeClientFromRedis(clientId) {
  const key = `clients:${clientId}:ips`;
  const ips = await redis.smembers(key);
  const pipe = redis.pipeline();
  pipe.del(key);
  ips.forEach(ip => {
    pipe.hdel('client_by_ip', ip);
    pipe.del(`allowlist:${ip}`);
    pipe.del(`denylist:${ip}`);
    pipe.del(`categories:${clientId}:${ip}`);
  });
  pipe.del(`categories:${clientId}`);
  await pipe.exec();
}

module.exports = {
  syncClientKeys: syncClient,
  syncClientIPs,
  syncClientCategories,
  syncClientOverrides,
  removeClientFromRedis
};