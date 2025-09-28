const http = require('http');
const app = require('./app');
const config = require('./config');
const knex = require('./db/knex');
const redis = require('./redis/client');

async function start() {
  try {
    await knex.raw('select 1');
    await redis.connect();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to initialize dependencies', error);
    process.exit(1);
  }

  const server = http.createServer(app);
  server.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`API listening on port ${config.port}`);
  });

  const gracefulShutdown = () => {
    // eslint-disable-next-line no-console
    console.log('Shutting down gracefully...');
    server.close(() => {
      Promise.all([
        knex.destroy(),
        redis.quit()
      ])
        .then(() => process.exit(0))
        .catch(error => {
          // eslint-disable-next-line no-console
          console.error('Shutdown failed', error);
          process.exit(1);
        });
    });
  };

  process.on('SIGINT', gracefulShutdown);
  process.on('SIGTERM', gracefulShutdown);
}

start();