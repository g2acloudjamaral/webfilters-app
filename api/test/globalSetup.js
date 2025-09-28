const { Client } = require('pg');
const knexFactory = require('knex');

module.exports = async () => {
  process.env.NODE_ENV = process.env.NODE_ENV || 'test';
  process.env.DB_NAME = process.env.DB_NAME || 'dns_filter_db_test';
  process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
  process.env.DB_PORT = process.env.DB_PORT || '5432';
  process.env.DB_USER = process.env.DB_USER || 'postgres';
  process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'postgres';
  process.env.REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';
  process.env.REDIS_PORT = process.env.REDIS_PORT || '6379';
  process.env.REDIS_DB = process.env.REDIS_DB || '1';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

  const adminClient = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: 'postgres'
  });

  await adminClient.connect();
  const existingDb = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [process.env.DB_NAME]);
  if (existingDb.rowCount === 0) {
    await adminClient.query(`CREATE DATABASE "${process.env.DB_NAME}"`);
  }
  await adminClient.end();

  const knexfile = require('../knexfile');
  const knexConfig = knexfile[process.env.NODE_ENV] || knexfile.development;
  const knex = knexFactory(knexConfig);
  await knex.migrate.latest();
  await knex.seed.run();
  await knex.destroy();
};