const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');

const { validateStartupEnv, isCronDisabled } = require('../config/env');
const logger = require('../utils/logger');
const sanitizeMiddleware = require('../middleware/sanitize');
const { requestContextMiddleware, getRuntimeRequestMetrics } = require('../middleware/requestContext');
const { errorHandler } = require('../middleware/errorHandler');
const { registerJob, trackJobRun, getJobTelemetry, clearJobTelemetryForTests } = require('../services/jobTracker');

describe('Phase 10 Production Readiness, Security & Reliability Controls', () => {
  afterEach(() => {
    clearJobTelemetryForTests();
  });

  test('validateStartupEnv fails fast on missing MONGO_URI or invalid PORT in production and returns safe summary when valid', () => {
    const keys = ['NODE_ENV', 'PORT', 'MONGO_URI', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'SESSION_SECRET', 'ENCRYPTION_KEY'];
    const backup = Object.fromEntries(keys.map((k) => [k, process.env[k]]));

    try {
      process.env.NODE_ENV = 'production';
      process.env.PORT = 'not-a-port';
      process.env.MONGO_URI = 'mongodb+srv://user:<password>@cluster.mongodb.net/db';
      process.env.JWT_SECRET = 'a'.repeat(48);
      process.env.JWT_REFRESH_SECRET = 'b'.repeat(48);
      process.env.SESSION_SECRET = 'c'.repeat(48);
      process.env.ENCRYPTION_KEY = 'd'.repeat(48);

      expect(() => validateStartupEnv()).toThrow(/PORT.*MONGO_URI/);

      process.env.PORT = '5000';
      process.env.MONGO_URI = 'mongodb+srv://appuser:strongpass@cluster0.mongodb.net/studenthub';
      const summary = validateStartupEnv();
      expect(summary.environment).toBe('production');
      expect(summary.cronsEnabled).toBe(true);
      expect(JSON.stringify(summary)).not.toContain('strongpass');
      expect(JSON.stringify(summary)).not.toContain(process.env.JWT_SECRET);
    } finally {
      for (const k of keys) {
        if (backup[k] !== undefined) process.env[k] = backup[k];
        else delete process.env[k];
      }
    }
  });

  test('isCronDisabled returns true in test environment or when DISABLE_CRONS=true', () => {
    expect(isCronDisabled()).toBe(true);
  });

  test('redactSensitiveText masks tokens, DB passwords, API keys, and email addresses', () => {
    const raw =
      'Authorization: Bearer eyJhbGciOi.payload.sig uri=mongodb+srv://admin:SuperSecret123@cluster.mongodb.net/app ' +
      'email=student.test@university.edu key=' + ['AIza', 'SyTestFakeKeyValue123456789012345678'].join('');
    const redacted = logger.redactSensitiveText(raw);
    expect(redacted).toContain('Bearer [REDACTED]');
    expect(redacted).toContain('mongodb+srv://[REDACTED]:[REDACTED]@');
    expect(redacted).toContain('s***@university.edu');
    expect(redacted).toContain('[REDACTED_GOOGLE_KEY]');
    expect(redacted).not.toContain('SuperSecret123');
    expect(redacted).not.toContain('eyJhbGciOi');
  });

  test('sanitizeMiddleware strips NoSQL operator injection, prototype pollution keys & XSS across req.body and Express 5 req.query', async () => {
    const app = express();
    app.set('query parser', 'extended');
    app.use(express.json());
    app.use(sanitizeMiddleware);
    app.post('/echo', (req, res) => {
      res.json({ body: req.body, query: req.query });
    });

    const res = await request(app)
      .post('/echo?email[$ne]=null&safe=hello&evil=<script>alert(1)</script>')
      .send({
        name: '<img src=x onerror=alert(1)>Alice',
        $where: 'this.password.length > 0',
        nested: { $gt: '', 'user.role': 'admin', ok: 'valid' },
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.body.$where).toBeUndefined();
    expect(res.body.body.nested.$gt).toBeUndefined();
    expect(res.body.body.nested['user.role']).toBeUndefined();
    expect(res.body.body.nested.ok).toBe('valid');
    expect(res.body.body.name).not.toContain('onerror');
    expect(res.body.query.safe).toBe('hello');
    expect(res.body.query.email).toEqual({});
    expect(res.body.query.evil).not.toContain('<script');
  });

  test('requestContextMiddleware and errorHandler normalize Mongoose errors, attach X-Request-Id, and hide stacks in production', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const app = express();
      app.use(requestContextMiddleware);

      app.get('/ok', (_req, res) => res.json({ ok: true }));
      app.get('/cast-error', (_req, _res, next) => {
        const err = new mongoose.Error.CastError('ObjectId', 'bad-id', '_id');
        next(err);
      });
      app.get('/duplicate-error', (_req, _res, next) => {
        const err = new Error('E11000 duplicate key error');
        err.code = 11000;
        next(err);
      });
      app.get('/boom', (_req, _res, next) => next(new Error('Database secret=topsecret leaked')));
      app.use(errorHandler);

      const okRes = await request(app).get('/ok').set('x-request-id', 'req_trace_123456');
      expect(okRes.statusCode).toBe(200);
      expect(okRes.headers['x-request-id']).toBe('req_trace_123456');

      const castRes = await request(app).get('/cast-error');
      expect(castRes.statusCode).toBe(400);
      expect(castRes.body.errorCode).toBe('INVALID_IDENTIFIER');
      expect(castRes.body.requestId).toBeTruthy();

      const dupRes = await request(app).get('/duplicate-error');
      expect(dupRes.statusCode).toBe(409);
      expect(dupRes.body.errorCode).toBe('DUPLICATE_RESOURCE');

      const boomRes = await request(app).get('/boom');
      expect(boomRes.statusCode).toBe(500);
      expect(boomRes.body.message).toBe('Internal Server Error');
      expect(boomRes.body.stack).toBeUndefined();

      const runtime = getRuntimeRequestMetrics();
      expect(runtime.totalRequests).toBeGreaterThanOrEqual(4);
      expect(runtime.serverErrors5xx).toBeGreaterThanOrEqual(1);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  test('jobTracker records healthy runs and redacted error counts cleanly', async () => {
    registerJob('sample_worker', 'every 5m');
    await trackJobRun('sample_worker', async () => 'done', 'every 5m');

    await expect(
      trackJobRun('sample_worker', async () => {
        throw new Error('Failed for ops.user@university.edu with Bearer token12345');
      })
    ).rejects.toThrow();

    const [entry] = getJobTelemetry();
    expect(entry.name).toBe('sample_worker');
    expect(entry.runCount).toBe(2);
    expect(entry.errorCount).toBe(1);
    expect(entry.status).toBe('error');
    expect(entry.lastError).toContain('Bearer [REDACTED]');
    expect(entry.lastError).toContain('o***@university.edu');
    expect(entry.lastError).not.toContain('token12345');
  });
});
