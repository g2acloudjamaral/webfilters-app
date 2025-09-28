const path = require('path');
const config = require('./src/config');

const shared = {
  client: config.db.client,
  connection: config.db.connection,
  pool: config.db.pool,
  migrations: {
    directory: path.join(__dirname, 'migrations'),
    tableName: 'knex_migrations'
  },
  seeds: {
    directory: path.join(__dirname, 'seeds')
  }
};

module.exports = {
  development: shared,
  production: shared,
  test: shared
};