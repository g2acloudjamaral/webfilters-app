class TtlCache {
  constructor({ ttlSeconds = 300, maxSize = 1000 } = {}) {
    this.ttlMs = ttlSeconds * 1000;
    this.maxSize = maxSize;
    this.store = new Map();
  }

  _now() {
    return Date.now();
  }

  _cleanupExpired() {
    const now = this._now();
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(key);
      }
    }
  }

  _evictIfNeeded() {
    if (this.store.size <= this.maxSize) {
      return;
    }

    const entries = Array.from(this.store.entries()).sort((a, b) => a[1].expiresAt - b[1].expiresAt);
    while (entries.length && this.store.size > this.maxSize) {
      const [key] = entries.shift();
      this.store.delete(key);
    }
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }

    if (entry.expiresAt <= this._now()) {
      this.store.delete(key);
      return undefined;
    }

    return entry.value;
  }

  set(key, value, ttlSeconds) {
    const ttl = ttlSeconds ? ttlSeconds * 1000 : this.ttlMs;
    this.store.set(key, {
      value,
      expiresAt: this._now() + ttl
    });

    this._evictIfNeeded();
  }

  size() {
    this._cleanupExpired();
    return this.store.size;
  }

  clear() {
    this.store.clear();
  }
}

module.exports = {
  TtlCache
};
