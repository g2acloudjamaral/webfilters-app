const knexLib = require('knex');

function createDatabaseClient() {
  const connection = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'dns_filter_db'
  };

  const pool = {
    min: Number(process.env.DB_POOL_MIN || 2),
    max: Number(process.env.DB_POOL_MAX || 10)
  };

  return knexLib({
    client: 'pg',
    connection,
    pool
  });
}

module.exports = {
  createDatabaseClient
};
