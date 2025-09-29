const { start, stop } = require('./simple-server');
const redis = require('../redis/client');
const knex = require('../db/knex');

let serverInstance;

async function shutdown(signal) {
  console.log(`DNS: recebendo ${signal}, encerrando...`);
  try {
    await stop(serverInstance);
  } catch (error) {
    console.error('Erro ao finalizar servidor DNS:', error);
  }
  try {
    await redis.quit();
  } catch (error) {
    console.error('Erro ao finalizar conexão Redis (DNS):', error.message);
  }
  try {
    await knex.destroy();
  } catch (error) {
    console.error('Erro ao finalizar conexão Postgres (DNS):', error.message);
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start()
  .then(server => {
    serverInstance = server;
    console.log('Servidor DNS iniciado com sucesso!');
  })
  .catch(error => {
    console.error('Falha ao iniciar servidor DNS:', error);
    process.exit(1);
  });






