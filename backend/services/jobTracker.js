const { redactSensitiveText } = require('../utils/logger');

const jobRegistry = new Map();
const STUCK_RUNNING_THRESHOLD_MS = 10 * 60 * 1000;

function ensureJob(name, schedule = 'periodic') {
  if (!jobRegistry.has(name)) {
    jobRegistry.set(name, {
      name,
      schedule,
      status: 'registered',
      lastRunAt: null,
      lastSuccessAt: null,
      lastDurationMs: null,
      runCount: 0,
      errorCount: 0,
      lastError: null,
    });
  } else if (schedule && jobRegistry.get(name).schedule === 'periodic') {
    jobRegistry.get(name).schedule = schedule;
  }
  return jobRegistry.get(name);
}

function registerJob(name, schedule = 'periodic') {
  return ensureJob(name, schedule);
}

async function trackJobRun(name, fn, schedule = 'periodic') {
  const entry = ensureJob(name, schedule);
  const start = Date.now();
  entry.status = 'running';
  entry.lastRunAt = new Date().toISOString();
  entry.runCount += 1;

  try {
    const result = await fn();
    entry.status = 'healthy';
    entry.lastSuccessAt = new Date().toISOString();
    entry.lastDurationMs = Date.now() - start;
    entry.lastError = null;
    return result;
  } catch (err) {
    entry.status = 'error';
    entry.lastDurationMs = Date.now() - start;
    entry.errorCount += 1;
    entry.lastError = redactSensitiveText(err?.message || 'Background job execution failed');
    throw err;
  }
}

function getJobTelemetry() {
  const nowMs = Date.now();
  return Array.from(jobRegistry.values()).map((j) => {
    const lastRunMs = j.lastRunAt ? new Date(j.lastRunAt).getTime() : null;
    const isStuck =
      j.status === 'running' &&
      lastRunMs !== null &&
      nowMs - lastRunMs > STUCK_RUNNING_THRESHOLD_MS;
    return {
      ...j,
      isStuck,
    };
  });
}

function clearJobTelemetryForTests() {
  jobRegistry.clear();
}

module.exports = {
  registerJob,
  trackJobRun,
  getJobTelemetry,
  clearJobTelemetryForTests,
};
