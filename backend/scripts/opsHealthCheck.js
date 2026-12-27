/**
 * Read-only operational liveness & readiness verifier for StudentHub API.
 * Usage: node backend/scripts/opsHealthCheck.js [BASE_URL]
 */
async function probeEndpoint(url, timeoutMs = 5000) {
  const start = performance.now();
  const res = await fetch(url, {
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined
  });
  const latencyMs = Number((performance.now() - start).toFixed(1));
  const body = await res.json().catch(() => null);
  return { url, status: res.status, latencyMs, body };
}

async function checkTargetHealth(baseUrl = 'http://localhost:5000', timeoutMs = 5000) {
  const origin = String(baseUrl).replace(/\/+$/, '');
  const [health, ready] = await Promise.all([
    probeEndpoint(`${origin}/api/health`, timeoutMs),
    probeEndpoint(`${origin}/api/ready`, timeoutMs)
  ]);

  const ok =
    health.status === 200 &&
    health.body?.status === 'ok' &&
    ready.status === 200 &&
    ready.body?.status === 'ready' &&
    ready.body?.database === 'connected';

  return {
    ok,
    checkedAt: new Date().toISOString(),
    health: { status: health.status, latencyMs: health.latencyMs, database: health.body?.database || 'unknown' },
    ready: {
      status: ready.status,
      latencyMs: ready.latencyMs,
      database: ready.body?.database || 'unknown',
      uptimeSeconds: ready.body?.uptimeSeconds ?? null,
      memoryRssMb: ready.body?.memoryRssMb ?? null
    }
  };
}

if (require.main === module) {
  const target = process.argv[2] || 'http://localhost:5000';
  checkTargetHealth(target)
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(report.ok ? 0 : 1);
    })
    .catch((err) => {
      console.error('Ops health probe failed:', err.message);
      process.exit(1);
    });
}

module.exports = { checkTargetHealth, probeEndpoint };
