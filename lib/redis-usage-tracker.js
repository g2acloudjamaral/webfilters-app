class RedisUsageTracker {
  constructor(redis) {
    this.redis = redis;
  }

  _usageKey(userId, date = new Date()) {
    const day = date.toISOString().slice(0, 10);
    return `guardian:usage:${day}:${userId}`;
  }

  async increment(userId, { bytes = 0, hits = 1 }) {
    if (!userId) {
      return;
    }
    const key = this._usageKey(userId);
    const pipeline = this.redis.multi();
    pipeline.hincrby(key, 'bytes', bytes);
    pipeline.hincrby(key, 'hits', hits);
    pipeline.expire(key, 172800);
    await pipeline.exec();
  }

  async getUsage(userId) {
    if (!userId) {
      return { bytes: 0, hits: 0 };
    }
    const raw = await this.redis.hgetall(this._usageKey(userId));
    return {
      bytes: Number(raw.bytes || 0),
      hits: Number(raw.hits || 0)
    };
  }
}

module.exports = {
  RedisUsageTracker
};
