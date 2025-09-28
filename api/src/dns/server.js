const dns = require('dns2');
const { Packet } = dns;
const redis = require('../redis/client');
const knex = require('../db/knex');

const BLOCK_IP = process.env.BLOCK_IP || '192.0.2.100';
const UPSTREAMS = (process.env.DNS_UPSTREAMS || '9.9.9.9,8.8.8.8').split(',').map(s => s.trim()).filter(Boolean);

const resolver = new dns({
  nameServers: UPSTREAMS,
});

async function recordAudit(entry) {
  try {
    await knex('query_audit').insert({
      client_id: entry.clientId || null,
      client_ip: entry.clientIp || null,
      domain_name: entry.domain,
      action: entry.action,
      reason: entry.reason,
      resolved_by: entry.resolvedBy,
    });
  } catch (error) {
    console.error('Falha ao registrar auditoria DNS:', error.message);
  }
}

function typeNameFromCode(typeCode) {
  const match = Object.keys(Packet.TYPE).find(key => Packet.TYPE[key] === typeCode);
  return match || 'A';
}

async function resolveUpstream(request, question, clientIp) {
  const typeName = typeNameFromCode(question.type);
  const upstreamResponse = await resolver.resolve(question.name, typeName, Packet.CLASS.IN, clientIp);
  const response = Packet.createResponseFromRequest(request);
  response.answers = upstreamResponse.answers || [];
  response.authorities = upstreamResponse.authorities || [];
  response.additionals = upstreamResponse.additionals || [];
  response.header.rcode = upstreamResponse.header.rcode;
  return response;
}

async function buildBlockedResponse(request, question) {
  const response = Packet.createResponseFromRequest(request);
  response.answers.push({
    name: question.name,
    type: Packet.TYPE.A,
    class: Packet.CLASS.IN,
    ttl: 60,
    address: BLOCK_IP,
  });
  return response;
}

async function handleRequest(request, send, client) {
  const { questions = [] } = request;
  if (questions.length === 0) {
    return send(Packet.createResponseFromRequest(request));
  }
  const question = questions[0];
  const domain = question.name.toLowerCase();
  const clientIp = client.address;

  try {
    const clientId = await redis.hget('client_by_ip', clientIp);
    if (!clientId) {
      const response = Packet.createResponseFromRequest(request);
      response.header.rcode = Packet.RCODE.REFUSED;
      await recordAudit({
        clientId: null,
        clientIp,
        domain,
        action: 'block',
        reason: 'IP não autorizado',
        resolvedBy: 'unauthorized',
      });
      return send(response);
    }

    const allowlistKey = `allowlist:${clientIp}`;
    const denylistKey = `denylist:${clientIp}`;

    const isAllowed = await redis.sismember(allowlistKey, domain);
    if (isAllowed) {
      const response = await resolveUpstream(request, question, clientIp);
      await recordAudit({
        clientId,
        clientIp,
        domain,
        action: 'allow',
        reason: 'allowlist',
        resolvedBy: 'allowlist',
      });
      return send(response);
    }

    const isDenied = await redis.sismember(denylistKey, domain);
    if (isDenied) {
      const response = await buildBlockedResponse(request, question);
      await recordAudit({
        clientId,
        clientIp,
        domain,
        action: 'block',
        reason: 'denylist',
        resolvedBy: 'denylist',
      });
      return send(response);
    }

    const category = await redis.hget('dns_filter:domains', domain);
    if (!category) {
      const response = await resolveUpstream(request, question, clientIp);
      await recordAudit({
        clientId,
        clientIp,
        domain,
        action: 'allow',
        reason: 'não categorizado',
        resolvedBy: 'fallback',
      });
      return send(response);
    }

    const ipPolicyKey = `categories:${clientId}:${clientIp}`;
    const ipPolicy = await redis.hget(ipPolicyKey, category);
    if (ipPolicy === 'allow') {
      const response = await resolveUpstream(request, question, clientIp);
      await recordAudit({
        clientId,
        clientIp,
        domain,
        action: 'allow',
        reason: `categoria ${category} (IP allow)`,
        resolvedBy: 'category',
      });
      return send(response);
    }
    if (ipPolicy === 'block') {
      const response = await buildBlockedResponse(request, question);
      await recordAudit({
        clientId,
        clientIp,
        domain,
        action: 'block',
        reason: `categoria ${category} (IP block)`,
        resolvedBy: 'category',
      });
      return send(response);
    }

    const globalPolicyKey = `categories:${clientId}`;
    const globalPolicy = await redis.hget(globalPolicyKey, category);
    if (globalPolicy === 'allow') {
      const response = await resolveUpstream(request, question, clientIp);
      await recordAudit({
        clientId,
        clientIp,
        domain,
        action: 'allow',
        reason: `categoria ${category} (global allow)`,
        resolvedBy: 'category',
      });
      return send(response);
    }

    const response = await buildBlockedResponse(request, question);
    await recordAudit({
      clientId,
      clientIp,
      domain,
      action: 'block',
      reason: `categoria ${category} (default block)`,
      resolvedBy: 'category',
    });
    return send(response);
  } catch (error) {
    console.error('Erro no servidor DNS:', error);
    const response = Packet.createResponseFromRequest(request);
    response.header.rcode = Packet.RCODE.SERVFAIL;
    return send(response);
  }
}

function start() {
  const server = dns.createServer({ udp: true, tcp: true });
  server.on('request', handleRequest);
  const port = Number(process.env.DNS_PORT || 53);
  const address = process.env.DNS_HOST || '0.0.0.0';

  server.on('listening', () => {
    console.log(`Servidor DNS ouvindo em ${address}:${port}`);
  });

  server.on('error', err => {
    console.error('Erro no servidor DNS:', err);
  });

  return server.listen({ udp: { port, address }, tcp: { port, address } }).then(() => server);
}

async function stop(server) {
  if (!server) return;
  await server.close();
}
module.exports = { start, stop };
