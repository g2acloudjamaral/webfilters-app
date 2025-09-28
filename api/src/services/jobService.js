const { etlQueue } = require('../queues/etlQueue');

function formatJob(job, state) {
  return {
    id: job.id,
    name: job.name,
    state,
    queued_at: job.timestamp ? new Date(job.timestamp).toISOString() : null,
    started_at: job.processedOn ? new Date(job.processedOn).toISOString() : null,
    finished_at: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
    data: job.data,
    result: job.returnvalue ?? null,
    failed_reason: job.failedReason ?? null,
    attempts_made: job.attemptsMade ?? 0
  };
}

async function scheduleEtlJob(metadata = {}) {
  const job = await etlQueue.add('run-etl', {
    triggeredBy: metadata.triggeredBy || 'unknown',
    requestedAt: new Date().toISOString()
  });
  const state = await job.getState();
  return formatJob(job, state);
}

async function listJobs(limit = 25) {
  const statuses = ['active', 'waiting', 'delayed', 'completed', 'failed'];
  const seen = new Set();
  const collected = [];

  for (const status of statuses) {
    const jobs = await etlQueue.getJobs([status], 0, limit - 1, false);
    for (const job of jobs) {
      if (seen.has(job.id)) {
        continue;
      }
      seen.add(job.id);
      const state = await job.getState();
      collected.push(formatJob(job, state));
    }
  }

  collected.sort((a, b) => {
    const timeA = a.queued_at ? Date.parse(a.queued_at) : 0;
    const timeB = b.queued_at ? Date.parse(b.queued_at) : 0;
    return timeB - timeA;
  });

  return collected.slice(0, limit);
}

module.exports = {
  scheduleEtlJob,
  listJobs
};