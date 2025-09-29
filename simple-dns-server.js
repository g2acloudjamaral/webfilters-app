require('dotenv').config();

const dns = require('dns2');
const { Packet } = dns;

const { loadConfig } = require('./lib/config-loader');
const { TtlCache } = require('./lib/cache');
const { UserDirectory } = require('./lib/user-directory');
const { CategoryService } = require('./lib/category-service');
const { PolicyEngine } = require('./lib/policy-engine');
const { TelemetryService } = require('./lib/telemetry');
const { checkQuotas } = require('./lib/quota-evaluator');
const { normalizeDomain } = require('./lib/domain-utils');
const { createDatabaseClient } = require('./lib/db');
const { createRedisClient, createRedisSubscriber } = require('./lib/redis-clients');
const { loadPersistentConfig } = require('./lib/persistent-config');
const { RedisUsageTracker } = require('./lib/redis-usage-tracker');
const { PostgresLogStore } = require('./lib/postgres-log-store');

function defaultBaseConfig() {
  return {
    dns: {
      listenAddress: '0.0.0.0',
      listenPort: 1053,
      upstreamServers: ['1.1.1.1', '8.8.8.8'],
      cacheTtlSeconds: 300,
      maxCacheSize: 1000,
      blockResponseIp: '0.0.0.0'
    },
    categories: {},
    customCategories: {},
    groups: [],
    users: [],
    policies: [],
    telemetry: {}
  };
}

let baseConfig = defaultBaseConfig();
try {
  const fileConfig = loadConfig();
  baseConfig = {
    ...baseConfig,
    ...fileConfig,
    dns: { ...baseConfig.dns, ...(fileConfig.dns || {}) },
    telemetry: { ...baseConfig.telemetry, ...(fileConfig.telemetry || {}) }
  };
} catch (error) {
  console.warn('Configuração padrão utilizada (arquivo não encontrado ou inválido):', error.message);
}

const db = createDatabaseClient();
const redisClient = createRedisClient();
const redisSubscriber = createRedisSubscriber(redisClient);
const usageTracker = new RedisUsageTracker(redisClient);
const logStore = new PostgresLogStore(db);
const telemetry = new TelemetryService(baseConfig.telemetry || {}, { usageTracker, logStore });

let runtimeConfig = baseConfig;
let runtimeServices = buildRuntimeServices(runtimeConfig);
let resolver = createResolver(runtimeConfig);
let cache = createCache(runtimeConfig);
let listenAddress = process.env.DNS_ADDRESS || runtimeConfig.dns?.listenAddress || '0.0.0.0';
let listenPort = Number(process.env.DNS_PORT || runtimeConfig.dns?.listenPort || 53);
let isRefreshingConfig = false;

async function refreshRuntimeConfig() {
  if (isRefreshingConfig) {
    return;
  }
  isRefreshingConfig = true;
  try {
    const merged = await loadPersistentConfig({ knex: db, baseConfig });
    runtimeConfig = merged;
    runtimeServices = buildRuntimeServices(runtimeConfig);
    resolver = createResolver(runtimeConfig);
    cache = createCache(runtimeConfig);
    listenAddress = process.env.DNS_ADDRESS || runtimeConfig.dns?.listenAddress || '0.0.0.0';
    listenPort = Number(process.env.DNS_PORT || runtimeConfig.dns?.listenPort || 53);
    console.log('Configuração GuardianDNS atualizada a partir do banco de dados.');
  } catch (error) {
    console.error('Falha ao atualizar configuração persistente, mantendo a atual:', error);
  } finally {
    isRefreshingConfig = false;
  }
}

function buildRuntimeServices(config) {
  const categoryService = new CategoryService(config);
  const policyEngine = new PolicyEngine(config, { categoryService });
  const userDirectory = new UserDirectory(config);
  return {
    categoryService,
    policyEngine,
    userDirectory
  };
}

function createResolver(config) {
  return new dns({ nameServers: config.dns?.upstreamServers || ['8.8.8.8'] });
}

function createCache(config) {
  return new TtlCache({
    ttlSeconds: config.dns?.cacheTtlSeconds || 300,
    maxSize: config.dns?.maxCacheSize || 1000
  });
}

(async () => {
  try {
    await db.raw('select 1');
    await redisClient.connect();
    await redisSubscriber.connect();
    await refreshRuntimeConfig();
  } catch (error) {
    console.error('Falha na inicialização do GuardianDNS:', error);
    process.exit(1);
  }

  redisClient.on('error', (err) => {
    console.error('Erro no Redis (publicador):', err);
  });
  redisSubscriber.on('error', (err) => {
    console.error('Erro no Redis (assinante):', err);
  });

  await redisSubscriber.subscribe('guardian:config:refresh');
  redisSubscriber.on('message', async (channel, message) => {
    if (channel !== 'guardian:config:refresh') {
      return;
    }
    console.log('Solicitação de atualização recebida:', message || '<sem payload>');
    await refreshRuntimeConfig();
  });

  console.log('Iniciando GuardianDNS...');

  const server = dns.createServer({ udp: true, tcp: true });

  server.on('request', async (request, send, client) => {
    const question = request.questions[0];
    const domain = question ? normalizeDomain(question.name) : '';
    const type = question ? question.type : null;
    const typeName = type ? Object.keys(Packet.TYPE).find((key) => Packet.TYPE[key] === type) : 'A';

    console.log(`Requisição DNS de ${client.address} para ${domain || '<sem dominio>'}`);

    const response = Packet.createResponseFromRequest(request);

    if (!question || !domain) {
      return send(response);
    }

    const userContext = runtimeServices.userDirectory.resolveUserContext({
      ip: client.address,
      mac: request.mac,
      hostname: client.hostname
    });

    const groupConfigs = userContext.groups
      .map((groupId) => runtimeServices.userDirectory.getGroup(groupId))
      .filter(Boolean);

    const cacheKey = `${type}:${domain}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      response.answers = cached.answers;
      response.authorities = cached.authorities;
      response.additionals = cached.additionals;
      response.header = { ...response.header, ...cached.header };

      logTelemetry({
        response,
        client,
        domain,
        userContext,
        action: 'allow-cache',
        reason: 'Resposta atendida pelo cache'
      });

      return send(response);
    }

    try {
      const policyDecision = runtimeServices.policyEngine.evaluate({ domain, userContext });

      if (policyDecision.action === 'block') {
        applyBlockResponse({ response, question, decision: policyDecision });
        logTelemetry({
          response,
          client,
          domain,
          userContext,
          action: 'block',
          reason: policyDecision.reason,
          categoryId: policyDecision.categoryId,
          policyId: policyDecision.policyId
        });
        return send(response);
      }

      if (policyDecision.action === 'rewrite') {
        applySafeSearchResponse({ response, question, decision: policyDecision });
        logTelemetry({
          response,
          client,
          domain,
          userContext,
          action: 'rewrite',
          reason: policyDecision.reason,
          categoryId: policyDecision.categoryId,
          policyId: policyDecision.policyId
        });
        return send(response);
      }

      if (policyDecision.action === 'redirect') {
        applyRedirectResponse({ response, question, decision: policyDecision });
        logTelemetry({
          response,
          client,
          domain,
          userContext,
          action: 'redirect',
          reason: policyDecision.reason,
          categoryId: policyDecision.categoryId,
          policyId: policyDecision.policyId
        });
        return send(response);
      }

      const result = await resolver.resolve(domain, typeName);

      response.answers = result.answers || [];
      response.authorities = result.authorities || [];
      response.additionals = result.additionals || [];

      response.header.ra = result.header?.ra ?? 1;
      response.header.rd = result.header?.rd ?? response.header.rd;
      response.header.aa = result.header?.aa ?? response.header.aa;
      response.header.ad = result.header?.ad ?? response.header.ad;
      response.header.cd = result.header?.cd ?? response.header.cd;
      response.header.tc = result.header?.tc ?? response.header.tc;
      response.header.rcode = result.header?.rcode ?? response.header.rcode;

      const buffer = Packet.write(response);

      const quotaDecision = await checkQuotas({
        userContext,
        telemetry,
        groupConfigs,
        responseSizeBytes: buffer.length
      });

      if (quotaDecision) {
        applyBlockResponse({ response, question, decision: quotaDecision });
        logTelemetry({
          response,
          client,
          domain,
          userContext,
          action: quotaDecision.action,
          reason: quotaDecision.reason,
          categoryId: quotaDecision.categoryId
        });
        return send(response);
      }

      cache.set(cacheKey, {
        answers: response.answers,
        authorities: response.authorities,
        additionals: response.additionals,
        header: response.header
      }, getCacheTtl(response));

      logTelemetry({
        response,
        client,
        domain,
        userContext,
        action: 'allow',
        reason: policyDecision.reason,
        categoryId: policyDecision.categoryId,
        policyId: policyDecision.policyId
      });

      return send(response);
    } catch (error) {
      console.error('Falha ao processar requisição DNS:', error);
      response.header.rcode = Packet.RCODE.SERVFAIL;
      logTelemetry({
        response,
        client,
        domain,
        userContext,
        action: 'error',
        reason: error.message
      });
      return send(response);
    }
  });

  server.on('listening', () => {
    console.log(`GuardianDNS ouvindo em ${listenAddress}:${listenPort}`);
  });

  server.on('error', (err) => {
    console.error('Erro no servidor DNS:', err);
  });

  server.listen({
    udp: { port: listenPort, address: listenAddress },
    tcp: { port: listenPort, address: listenAddress }
  })
    .then(() => {
      console.log(`GuardianDNS iniciado com sucesso em ${listenAddress}:${listenPort}!`);
    })
    .catch((err) => {
      console.error('Erro ao iniciar GuardianDNS:', err);
      process.exit(1);
    });

  const shutdown = async () => {
    console.log('Encerrando GuardianDNS...');
    server.close(() => {
      Promise.all([
        db.destroy(),
        redisClient.quit(),
        redisSubscriber.quit()
      ])
        .then(() => process.exit(0))
        .catch((error) => {
          console.error('Falha ao encerrar recursos:', error);
          process.exit(1);
        });
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})();

function applyBlockResponse({ response, question, decision }) {
  const address = decision.responseIp || runtimeConfig.dns?.blockResponseIp || '0.0.0.0';
  response.answers = [
    {
      name: question.name,
      type: Packet.TYPE.A,
      class: Packet.CLASS.IN,
      ttl: 30,
      address
    }
  ];

  response.header.rcode = Packet.RCODE.NOERROR;
}

function applySafeSearchResponse({ response, question, decision }) {
  response.answers = [
    {
      name: question.name,
      type: Packet.TYPE.CNAME,
      class: Packet.CLASS.IN,
      ttl: 300,
      domain: decision.safeSearchTarget
    }
  ];
  response.header.rcode = Packet.RCODE.NOERROR;
}

function applyRedirectResponse({ response, question, decision }) {
  const target = decision.redirectTo;
  if (!target) {
    applyBlockResponse({ response, question, decision });
    return;
  }

  const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(target);
  if (isIp) {
    response.answers = [
      {
        name: question.name,
        type: Packet.TYPE.A,
        class: Packet.CLASS.IN,
        ttl: 60,
        address: target
      }
    ];
  } else {
    response.answers = [
      {
        name: question.name,
        type: Packet.TYPE.CNAME,
        class: Packet.CLASS.IN,
        ttl: 300,
        domain: target
      }
    ];
  }
  response.header.rcode = Packet.RCODE.NOERROR;
}

function getCacheTtl(response) {
  const ttlValues = (response.answers || [])
    .filter((record) => typeof record.ttl === 'number')
    .map((record) => record.ttl);

  if (!ttlValues.length) {
    return runtimeConfig.dns?.cacheTtlSeconds || 300;
  }

  return Math.max(1, Math.min(...ttlValues));
}

function logTelemetry({ response, client, domain, userContext, action, reason, categoryId, policyId }) {
  let responseSize = 0;
  try {
    const buffer = Packet.write(response);
    responseSize = buffer.length;
  } catch (err) {
    responseSize = 0;
  }

  telemetry.record({
    clientIp: client.address,
    domain,
    userId: userContext.id,
    userGroups: userContext.groups,
    action,
    reason,
    categoryId,
    policyId,
    bytesTransferred: responseSize
  }).catch((error) => {
    console.error('Falha ao registrar telemetria:', error);
  });
}
