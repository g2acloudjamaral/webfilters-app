const path = require('path');
const { spawn } = require('child_process');
const { Worker, QueueEvents } = require('bullmq');
const { QUEUE_NAME, connection } = require('./queues/etlQueue');

function runEtlJob(job) {
  const scriptPath = path.resolve(__dirname, '../../etl-node-project/main.js');
  const start = Date.now();

  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd: path.resolve(__dirname, '..', '..'),
      env: { ...process.env },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', chunk => {
      const text = chunk.toString();
      stdout += text;
      process.stdout.write(`[ETL ${job.id}] ${text}`);
    });

    child.stderr.on('data', chunk => {
      const text = chunk.toString();
      stderr += text;
      process.stderr.write(`[ETL ${job.id}][ERR] ${text}`);
    });

    child.on('error', reject);

    child.on('close', code => {
      const durationMs = Date.now() - start;
      if (code === 0) {
        resolve({
          exitCode: code,
          durationMs,
          stdout
        });
      } else {
        const error = new Error(`ETL process exited with code ${code}`);
        error.code = code;
        error.stdout = stdout;
        error.stderr = stderr;
        error.durationMs = durationMs;
        reject(error);
      }
    });
  });
}

const worker = new Worker(QUEUE_NAME, async job => {
  return runEtlJob(job);
}, { connection });

const queueEvents = new QueueEvents(QUEUE_NAME, { connection });

queueEvents.on('failed', ({ jobId, failedReason }) => {
  console.error(`[ETL][FAILED] Job ${jobId}: ${failedReason}`);
});

queueEvents.on('completed', ({ jobId }) => {
  console.log(`[ETL][COMPLETED] Job ${jobId}`);
});

async function shutdown(signal) {
  console.log(`Worker received ${signal}, shutting down...`);
  await worker.close();
  await queueEvents.close();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

console.log(`Worker listening on queue ${QUEUE_NAME}`);