const redis = require('../../redis/client');

async function notifyConfigRefresh(entity, id) {
  const payload = {
    entity,
    id: id || null,
    timestamp: new Date().toISOString()
  };
  try {
    await redis.publish('guardian:config:refresh', JSON.stringify(payload));
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Erro ao publicar atualização do GuardianDNS:', error);
  }
}

module.exports = {
  notifyConfigRefresh
};
