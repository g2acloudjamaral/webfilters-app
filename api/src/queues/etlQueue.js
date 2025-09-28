const { Queue } = require('bullmq');
const config = require('../config');

const connection = {
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
  db: config.redis.db
};

const QUEUE_NAME = 'etl-jobs';

const etlQueue = new Queue(QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    removeOnComplete: 50,
    removeOnFail: 100
  }
});

module.exports = {
  etlQueue,
  QUEUE_NAME,
  connection
};