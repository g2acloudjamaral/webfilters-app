const os = require('os');

class TelemetryService {
  constructor(config, { usageTracker, logStore } = {}) {
    this.config = config;
    this.usageTracker = usageTracker;
    this.logStore = logStore;
    this.localUsage = new Map();
  }

  async record(event) {
    const timestamp = new Date().toISOString();
    const payload = { timestamp, ...event };
    this._incrementLocalUsage(payload);
    this._logToConsole(payload);

    try {
      if (this.usageTracker && payload.userId) {
        await this.usageTracker.increment(payload.userId, {
          bytes: payload.bytesTransferred || 0,
          hits: 1
        });
      }
    } catch (error) {
      console.error('Falha ao atualizar uso no Redis:', error);
    }

    try {
      if (this.logStore) {
        await this.logStore.record(payload);
      }
    } catch (error) {
      console.error('Falha ao escrever log persistente:', error);
    }
  }

  _incrementLocalUsage({ userId, bytesTransferred = 0 }) {
    if (!userId) {
      return;
    }

    const todayKey = `${userId}:${new Date().toISOString().slice(0, 10)}`;
    const current = this.localUsage.get(todayKey) || { bytes: 0, hits: 0 };
    current.bytes += bytesTransferred;
    current.hits += 1;
    this.localUsage.set(todayKey, current);
  }

  _logToConsole(payload) {
    const logLine = [
      payload.timestamp,
      payload.userId || 'anonymous',
      payload.clientIp || '-unknown-ip-',
      payload.domain,
      payload.action,
      payload.reason
    ].join(' | ');

    console.log(`[telemetry] ${logLine}`);
  }

  async getUsage(userId) {
    if (!userId) {
      return { bytes: 0, hits: 0 };
    }
    if (this.usageTracker) {
      try {
        return await this.usageTracker.getUsage(userId);
      } catch (error) {
        console.error('Falha ao ler uso no Redis:', error);
      }
    }
    const todayKey = `${userId}:${new Date().toISOString().slice(0, 10)}`;
    return this.localUsage.get(todayKey) || { bytes: 0, hits: 0 };
  }

  getNodeMetadata() {
    return {
      hostname: os.hostname(),
      platform: os.platform(),
      release: os.release()
    };
  }
}

module.exports = {
  TelemetryService
};
