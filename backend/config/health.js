const mongoose = require('mongoose');

async function verifyDatabasePing(connection, timeoutMs = 1500) {
  if (!connection || connection.readyState !== 1) {
    return { ready: false, dbStatus: 'disconnected' };
  }

  // If connection.db is present (real MongoDB / MongoMemoryServer), perform a bounded ping
  if (connection.db && typeof connection.db.admin === 'function') {
    let timer;
    try {
      await Promise.race([
        connection.db.admin().ping(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('DB ping timeout')), timeoutMs);
          if (typeof timer.unref === 'function') timer.unref();
        }),
      ]);
      return { ready: true, dbStatus: 'connected' };
    } catch {
      return { ready: false, dbStatus: 'degraded' };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return { ready: true, dbStatus: 'connected' };
}

function buildLivenessPayload({ isShuttingDown = false, connection = mongoose.connection } = {}) {
  const dbStatus = connection && connection.readyState === 1 ? 'connected' : 'disconnected';
  return {
    status: isShuttingDown ? 'draining' : 'ok',
    timestamp: new Date(),
    database: dbStatus,
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime()),
  };
}

async function buildReadinessPayload({ isShuttingDown = false, connection = mongoose.connection, pingTimeoutMs = 1500 } = {}) {
  if (isShuttingDown) {
    return {
      ok: false,
      payload: {
        status: 'shutting_down',
        database: connection && connection.readyState === 1 ? 'connected' : 'disconnected',
        timestamp: new Date(),
      },
    };
  }

  const { ready, dbStatus } = await verifyDatabasePing(connection, pingTimeoutMs);
  if (!ready) {
    return {
      ok: false,
      payload: {
        status: 'not_ready',
        database: dbStatus,
        timestamp: new Date(),
      },
    };
  }

  const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  return {
    ok: true,
    payload: {
      status: 'ready',
      database: dbStatus,
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: memMb,
      timestamp: new Date(),
    },
  };
}

function createHealthHandlers({ getIsShuttingDown = () => false, connection = mongoose.connection, pingTimeoutMs = 1500 } = {}) {
  const handleLivenessProbe = async (_req, res) => {
    try {
      const isShuttingDown = Boolean(getIsShuttingDown());
      const payload = buildLivenessPayload({ isShuttingDown, connection });
      return res.status(isShuttingDown ? 503 : 200).json(payload);
    } catch {
      return res.status(500).json({ status: 'error', message: 'Health check failed' });
    }
  };

  const handleReadinessProbe = async (_req, res) => {
    try {
      const isShuttingDown = Boolean(getIsShuttingDown());
      const { ok, payload } = await buildReadinessPayload({ isShuttingDown, connection, pingTimeoutMs });
      return res.status(ok ? 200 : 503).json(payload);
    } catch {
      return res.status(503).json({ status: 'not_ready', database: 'degraded', timestamp: new Date() });
    }
  };

  return {
    handleLivenessProbe,
    handleReadinessProbe,
  };
}

module.exports = {
  verifyDatabasePing,
  buildLivenessPayload,
  buildReadinessPayload,
  createHealthHandlers,
};
