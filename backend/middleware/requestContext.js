const crypto = require('crypto');
const { redactSensitiveText } = require('../utils/logger');

const SAFE_REQ_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;
const MAX_ERROR_GROUPS = 50;

const metrics = {
  startedAt: new Date().toISOString(),
  totalRequests: 0,
  clientErrors4xx: 0,
  serverErrors5xx: 0,
  clientExceptionsTotal: 0,
  recentServerErrorGroups: new Map(),
  recentClientErrorGroups: new Map(),
};

function resolveRequestId(headerValue) {
  if (typeof headerValue === 'string' && SAFE_REQ_ID_RE.test(headerValue.trim())) {
    return headerValue.trim();
  }
  return crypto.randomUUID();
}

function upsertGroupedError(groupMap, key, entry) {
  const nowIso = new Date().toISOString();
  const existing = groupMap.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastSeenAt = nowIso;
    existing.requestId = entry.requestId ?? existing.requestId;
    existing.message = entry.message || existing.message;
    // Move most recent to front
    groupMap.delete(key);
    groupMap.set(key, existing);
    return;
  }

  groupMap.set(key, {
    ...entry,
    count: 1,
    firstSeenAt: nowIso,
    lastSeenAt: nowIso,
  });

  if (groupMap.size > MAX_ERROR_GROUPS) {
    const oldestKey = groupMap.keys().next().value;
    groupMap.delete(oldestKey);
  }
}

function recordServerError({ requestId, method, path, statusCode, message }) {
  const safeMethod = String(method || 'UNKNOWN').slice(0, 12);
  const safePath = String(path || '/').split('?')[0].slice(0, 140);
  const code = Number(statusCode) || 500;
  const safeMsg = redactSensitiveText(message || 'Internal Server Error').slice(0, 240);

  upsertGroupedError(metrics.recentServerErrorGroups, `${safeMethod}:${safePath}:${code}`, {
    requestId: requestId || null,
    method: safeMethod,
    path: safePath,
    statusCode: code,
    message: safeMsg,
  });
}

function recordClientError({ route, name, message, componentHint }) {
  const safeRoute = String(route || '/').split('?')[0].slice(0, 120);
  const safeName = String(name || 'Error').slice(0, 60);
  const safeMsg = redactSensitiveText(message || 'Unexpected frontend error').slice(0, 200);
  const safeHint = componentHint ? String(componentHint).slice(0, 80) : null;

  metrics.clientExceptionsTotal += 1;
  upsertGroupedError(metrics.recentClientErrorGroups, `${safeRoute}:${safeName}:${safeMsg.slice(0, 60)}`, {
    route: safeRoute,
    name: safeName,
    message: safeMsg,
    componentHint: safeHint,
  });
}

function requestContextMiddleware(req, res, next) {
  const requestId = resolveRequestId(req.headers['x-request-id']);
  req.id = requestId;
  req.requestStartAt = Date.now();
  res.setHeader('X-Request-Id', requestId);

  metrics.totalRequests += 1;
  res.on('finish', () => {
    const code = res.statusCode || 200;
    if (code >= 500) {
      metrics.serverErrors5xx += 1;
    } else if (code >= 400) {
      metrics.clientErrors4xx += 1;
    }
  });

  next();
}

function getRuntimeRequestMetrics() {
  const serverErrors = Array.from(metrics.recentServerErrorGroups.values()).reverse().slice(0, 15);
  const clientErrors = Array.from(metrics.recentClientErrorGroups.values()).reverse().slice(0, 15);
  return {
    startedAt: metrics.startedAt,
    totalRequests: metrics.totalRequests,
    clientErrors4xx: metrics.clientErrors4xx,
    serverErrors5xx: metrics.serverErrors5xx,
    clientExceptionsTotal: metrics.clientExceptionsTotal,
    recentServerErrors: serverErrors,
    recentClientErrors: clientErrors,
  };
}

function clearRuntimeMetricsForTests() {
  metrics.totalRequests = 0;
  metrics.clientErrors4xx = 0;
  metrics.serverErrors5xx = 0;
  metrics.clientExceptionsTotal = 0;
  metrics.recentServerErrorGroups.clear();
  metrics.recentClientErrorGroups.clear();
}

module.exports = {
  requestContextMiddleware,
  recordServerError,
  recordClientError,
  getRuntimeRequestMetrics,
  clearRuntimeMetricsForTests,
};
