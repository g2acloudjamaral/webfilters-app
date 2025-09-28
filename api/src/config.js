const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: process.env.ENV_FILE || path.resolve(process.cwd(), '.env') });

function required(name, value) {
  if (value !== undefined && value !== null && value !== '') {
    return value;
  }
  throw new Error(`Missing required environment variable: ${name}`);
}

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.API_PORT || process.env.PORT || 4000),
  jwt: {
    secret: required('JWT_SECRET', process.env.JWT_SECRET || 'change-me'),
    expiresIn: process.env.JWT_EXPIRES_IN || '1h'
  },
  db: {
    client: 'pg',
    connection: {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_NAME || 'dns_filter_db'
    },
    pool: {
      min: Number(process.env.DB_POOL_MIN || 2),
      max: Number(process.env.DB_POOL_MAX || 10)
    }
  },
  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB || 0)
  }
};

module.exports = config;