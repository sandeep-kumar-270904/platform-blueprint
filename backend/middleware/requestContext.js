const crypto = require('crypto');
const { redactSensitiveText } = require('../utils/logger');

const SAFE_REQ_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;
const MAX_RECENT_ERRORS = 50;

const metrics = {
  startedAt: new Date().toISOString(),
  totalRequests: 0,
  clientErrors4xx: 0,
  serverErrors5xx: 0,
  recentServerErrors: [],
};

function resolveRequestId(headerValue) {
  if (typeof headerValue === 'string' && SAFE_REQ_ID_RE.test(headerValue.trim())) {
    return headerValue.trim();
  }
  return crypto.randomUUID();
}

function recordServerError({ requestId, method, path, statusCode, message }) {
  metrics.recentServerErrors.unshift({
    timestamp: new Date().toISOString(),
    requestId: requestId || null,
    method: String(method || 'UNKNOWN').slice(0, 12),
    path: String(path || '/').split('?')[0].slice(0, 140),
    statusCode: Number(statusCode) || 500,
    message: redactSensitiveText(message || 'Internal Server Error').slice(0, 240),
  });
  if (metrics.recentServerErrors.length > MAX_RECENT_ERRORS) {
    metrics.recentServerErrors.length = MAX_RECENT_ERRORS;
  }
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
  return {
    startedAt: metrics.startedAt,
    totalRequests: metrics.totalRequests,
    clientErrors4xx: metrics.clientErrors4xx,
    serverErrors5xx: metrics.serverErrors5xx,
    recentServerErrors: metrics.recentServerErrors.slice(0, 15),
  };
}

module.exports = {
  requestContextMiddleware,
  recordServerError,
  getRuntimeRequestMetrics,
};
