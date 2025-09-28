const { randomUUID } = require('crypto');
const argon2 = require('argon2');

exports.seed = async function seedAdmin(knex) {
  const email = 'admin@admin';
  const existing = await knex('client_users').where({ email }).first();
  if (existing) {
    return;
  }

  const clientId = randomUUID();
  const userId = randomUUID();
  const passwordHash = await argon2.hash('123456');

  await knex('clients').insert({
    id: clientId,
    name: 'Admin Tenant',
    status: 'active'
  });

  await knex('client_users').insert({
    id: userId,
    client_id: clientId,
    email,
    password_hash: passwordHash,
    role: 'owner'
  });
};