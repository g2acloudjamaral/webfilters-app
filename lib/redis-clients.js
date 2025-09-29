const Redis = require('ioredis');

function createRedisClient(options = {}) {
  const redisOptions = {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB || 0),
    lazyConnect: options.lazyConnect !== undefined ? options.lazyConnect : true
  };

  return new Redis(redisOptions);
}

function createRedisSubscriber(baseClient) {
  if (baseClient && typeof baseClient.duplicate === 'function') {
    return baseClient.duplicate();
  }
  return createRedisClient();
}

module.exports = {
  createRedisClient,
  createRedisSubscriber
};
