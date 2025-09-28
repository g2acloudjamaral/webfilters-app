const knexLib = require('knex');
const config = require('../config');

const knex = knexLib({
  client: config.db.client,
  connection: config.db.connection,
  pool: config.db.pool
});

module.exports = knex;