const request = require('supertest');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const app = require('../../src/app');
const knex = require('../../src/db/knex');
const redis = require('../../src/redis/client');
const { etlQueue } = require('../../src/queues/etlQueue');

async function createClientFixture(role = 'owner') {
  const clientId = uuidv4();
  const userId = uuidv4();
  const email = `user-${clientId}@example.com`;
  const password = 'P@ssw0rd!';
  const passwordHash = await argon2.hash(password);

  await knex('clients').insert({ id: clientId, name: 'Integration Client' });
  await knex('client_users').insert({
    id: userId,
    client_id: clientId,
    email,
    password_hash: passwordHash,
    role
  });

  return { clientId, userId, email, password };
}

async function login(email, password) {
  return request(app)
    .post('/auth/login')
    .send({ email, password });
}

describe('Auth integration', () => {
  it('returns a JWT for valid credentials', async () => {
    const { clientId, email, password } = await createClientFixture();
    const response = await login(email, password);

    expect(response.status).toBe(200);
    expect(response.body.token).toBeDefined();
    expect(response.body.scopes).toEqual(expect.arrayContaining(['policy:write']));

    const decoded = jwt.verify(response.body.token, process.env.JWT_SECRET || 'test-secret');
    expect(decoded.clientId).toBe(clientId);
    expect(decoded.scopes).toEqual(expect.arrayContaining(['policy:write']));
  });
});

describe('Client IP management', () => {
  it('creates an IP and synchronises Redis state', async () => {
    const { clientId, email, password } = await createClientFixture();
    const loginResponse = await login(email, password);
    const token = loginResponse.body.token;

    const payload = { ip_cidr: '192.168.50.10', description: 'Office Router' };
    const response = await request(app)
      .post(`/clients/${clientId}/ips`)
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(response.status).toBe(201);
    expect(response.body.id).toBeDefined();

    const record = await knex('client_ips').where({ id: response.body.id }).first();
    expect(record).toBeDefined();
    expect(record.ip_cidr).toBe(payload.ip_cidr);
    expect(record.enabled).toBe(true);

    const redisIps = await redis.smembers(`clients:${clientId}:ips`);
    expect(redisIps).toContain(payload.ip_cidr);

    const mappedClient = await redis.hget('client_by_ip', payload.ip_cidr);
    expect(mappedClient).toBe(clientId);
  });
});

describe('Domain overrides', () => {
  it('persists overrides and updates allow/deny lists', async () => {
    const { clientId, email, password } = await createClientFixture();
    const token = (await login(email, password)).body.token;

    const ipPayload = { ip_cidr: '10.1.1.5', description: 'Headquarters LAN' };
    const ipResponse = await request(app)
      .post(`/clients/${clientId}/ips`)
      .set('Authorization', `Bearer ${token}`)
      .send(ipPayload);

    const ipId = ipResponse.body.id;
    expect(ipId).toBeDefined();

    const overridesPayload = [
      { domain_name: 'Blocked.Example.com', action: 'block', client_ip_id: ipId },
      { domain_name: 'allowed.example.com', action: 'allow' }
    ];

    const response = await request(app)
      .post(`/clients/${clientId}/overrides`)
      .set('Authorization', `Bearer ${token}`)
      .send(overridesPayload);

    expect(response.status).toBe(202);

    const overrides = await knex('client_domain_override').where({ client_id: clientId });
    expect(overrides).toHaveLength(2);
    expect(overrides.map(o => o.domain_name)).toEqual(expect.arrayContaining(['blocked.example.com', 'allowed.example.com']));

    const denyMembers = await redis.smembers(`denylist:${ipPayload.ip_cidr}`);
    expect(denyMembers).toContain('blocked.example.com');

    const allowMembers = await redis.smembers(`allowlist:${ipPayload.ip_cidr}`);
    expect(allowMembers).toEqual(expect.arrayContaining(['allowed.example.com']));
  });
});

describe('ETL job queue', () => {
  it('enqueues an ETL job and lists it', async () => {
    const { email, password } = await createClientFixture('admin');
    const token = (await login(email, password)).body.token;

    const enqueueResponse = await request(app)
      .post('/jobs/etl')
      .set('Authorization', `Bearer ${token}`)
      .send();

    expect(enqueueResponse.status).toBe(202);
    expect(enqueueResponse.body.id).toBeDefined();
    expect(enqueueResponse.body.state).toBeDefined();

    const job = await etlQueue.getJob(enqueueResponse.body.id);
    expect(job).toBeTruthy();

    const statusResponse = await request(app)
      .get('/jobs/status')
      .set('Authorization', `Bearer ${token}`)
      .send();

    expect(statusResponse.status).toBe(200);
    const jobIds = statusResponse.body.data.map(item => item.id);
    expect(jobIds).toContain(enqueueResponse.body.id);
  });
});