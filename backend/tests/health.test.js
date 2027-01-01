const express = require('express');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');

describe('Backend Health, Readiness, Production Config & Security Headers', () => {
  test('server.js defines /api/health, /api/ready, trust proxy, keepAliveTimeout, and Socket.IO shutdown cleanup', async () => {
    const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    expect(serverSrc).toContain("app.get('/api/health'");
    expect(serverSrc).toContain("app.get('/api/ready'");
    expect(serverSrc).toContain("app.set('trust proxy', 1)");
    expect(serverSrc).toContain('serverInstance.keepAliveTimeout');
    expect(serverSrc).toContain('io.close()');
    expect(serverSrc).toContain('mongoose.connection.readyState');
    expect(serverSrc).toContain("app.disable('x-powered-by')");
    expect(serverSrc).toContain("Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)'");

    const vercelCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'vercel.json'), 'utf8'));
    const allHeaders = (vercelCfg.headers || []).flatMap((h) => h.headers || []);
    const permHeader = allHeaders.find((h) => h.key === 'Permissions-Policy');
    expect(permHeader?.value).toBe('camera=(self), microphone=(self), geolocation=(self)');

    const app = express();
    app.disable('x-powered-by');
    app.use((req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      next();
    });
    app.get('/api/health', (req, res) => {
      const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
      res.json({ status: 'ok', database: dbStatus, environment: process.env.NODE_ENV || 'development' });
    });

    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(['connected', 'disconnected']).toContain(res.body.database);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  test('validateDeploymentSecrets enforces JWT_SECRET, JWT_REFRESH_SECRET, SESSION_SECRET & ENCRYPTION_KEY and reports all invalid keys at once', () => {
    const keys = ['NODE_ENV', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'SESSION_SECRET', 'ENCRYPTION_KEY'];
    const backup = Object.fromEntries(keys.map((k) => [k, process.env[k]]));

    try {
      process.env.NODE_ENV = 'production';
      delete process.env.JWT_SECRET;
      process.env.JWT_REFRESH_SECRET = 'replace_with_secret';
      process.env.SESSION_SECRET = 'short';
      delete process.env.ENCRYPTION_KEY;

      const { validateDeploymentSecrets, getJwtSecret } = require('../config/secrets');
      let caught;
      try {
        validateDeploymentSecrets();
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeTruthy();
      expect(caught.message).toMatch(/JWT_SECRET/);
      expect(caught.message).toMatch(/JWT_REFRESH_SECRET/);
      expect(caught.message).toMatch(/SESSION_SECRET/);
      expect(caught.message).toMatch(/ENCRYPTION_KEY/);

      process.env.JWT_SECRET = 'a'.repeat(64);
      process.env.JWT_REFRESH_SECRET = 'b'.repeat(64);
      process.env.SESSION_SECRET = 'c'.repeat(64);
      process.env.ENCRYPTION_KEY = 'd'.repeat(64);
      expect(() => validateDeploymentSecrets()).not.toThrow();
      expect(getJwtSecret()).toBe('a'.repeat(64));
    } finally {
      for (const k of keys) {
        if (backup[k] !== undefined) process.env[k] = backup[k];
        else delete process.env[k];
      }
    }
  });

  test('JWT signing & authMiddleware verify tokens using getJwtSecret() in production mode', async () => {
    const jwt = require('jsonwebtoken');
    const User = require('../models/User');
    const authMiddleware = require('../middleware/auth');
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    const spy = jest.spyOn(User, 'findById').mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
      role: 'student',
      banned: false,
      quizBanned: false,
      community_suspended: false,
      deletedAt: null,
      adminRole: null
    });

    try {
      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET = 'prod_verified_jwt_secret_64_chars_minimum_entropy_0123456789abcd';
      const { getJwtSecret } = require('../config/secrets');
      const token = jwt.sign({ id: '507f1f77bcf86cd799439011', role: 'student' }, getJwtSecret(), { expiresIn: '15m' });

      const app = express();
      app.get('/protected', authMiddleware, (req, res) => res.json({ ok: true, userId: req.user.id }));

      const okRes = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);
      expect(okRes.statusCode).toBe(200);
      expect(okRes.body.userId).toBe('507f1f77bcf86cd799439011');

      const badRes = await request(app).get('/protected').set('Authorization', 'Bearer invalid.jwt.token');
      expect(badRes.statusCode).toBe(401);
    } finally {
      spy.mockRestore();
      process.env.NODE_ENV = prevEnv;
      if (prevSecret !== undefined) process.env.JWT_SECRET = prevSecret;
      else delete process.env.JWT_SECRET;
    }
  });

  test('server.js subprocess refuses production startup when secrets are missing and reports all missing keys', () => {
    const { spawnSync } = require('child_process');
    const cleanEnv = { ...process.env, NODE_ENV: 'production' };
    delete cleanEnv.JWT_SECRET;
    delete cleanEnv.JWT_REFRESH_SECRET;
    delete cleanEnv.SESSION_SECRET;
    delete cleanEnv.ENCRYPTION_KEY;

    const result = spawnSync(process.execPath, ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: cleanEnv,
      encoding: 'utf8',
      timeout: 15000
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('[SECURITY] Missing or weak JWT_SECRET, JWT_REFRESH_SECRET, SESSION_SECRET, ENCRYPTION_KEY');
  });

  test('cors.js restricts origins strictly to FRONTEND_URL / CORS_ALLOWED_ORIGINS when NODE_ENV=production', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevFrontend = process.env.FRONTEND_URL;
    const prevAllowed = process.env.CORS_ALLOWED_ORIGINS;
    process.env.NODE_ENV = 'production';
    process.env.FRONTEND_URL = 'https://app.studenthub.example/';
    process.env.CORS_ALLOWED_ORIGINS = 'https://staging.studenthub.example';

    const { isOriginAllowed } = require('../config/cors');
    expect(isOriginAllowed('https://app.studenthub.example')).toBe(true);
    expect(isOriginAllowed('https://staging.studenthub.example')).toBe(true);
    expect(isOriginAllowed('http://localhost:8080')).toBe(false);
    expect(isOriginAllowed('https://evil.example')).toBe(false);

    process.env.NODE_ENV = prevEnv;
    if (prevFrontend !== undefined) process.env.FRONTEND_URL = prevFrontend;
    else delete process.env.FRONTEND_URL;
    if (prevAllowed !== undefined) process.env.CORS_ALLOWED_ORIGINS = prevAllowed;
    else delete process.env.CORS_ALLOWED_ORIGINS;
  });

  test('real health and readiness probe handlers enforce 200 healthy, 503 disconnected/ping-failed, and 503 shutting down without exposing secrets', async () => {
    const { createHealthHandlers } = require('../config/health');
    let shuttingDown = false;
    let fakeConn = {
      readyState: 1,
      db: { admin: () => ({ ping: async () => ({ ok: 1 }) }) }
    };

    const { handleLivenessProbe, handleReadinessProbe } = createHealthHandlers({
      getIsShuttingDown: () => shuttingDown,
      connection: {
        get readyState() {
          return fakeConn.readyState;
        },
        get db() {
          return fakeConn.db;
        }
      },
      pingTimeoutMs: 250
    });

    const app = express();
    app.get(['/health', '/health/live', '/api/health'], handleLivenessProbe);
    app.get(['/health/ready', '/api/ready'], handleReadinessProbe);

    // 1. Healthy DB
    const liveOk = await request(app).get('/health/live');
    expect(liveOk.statusCode).toBe(200);
    expect(liveOk.body.status).toBe('ok');
    expect(JSON.stringify(liveOk.body)).not.toMatch(/mongodb|secret|password/i);

    const readyOk = await request(app).get('/health/ready');
    expect(readyOk.statusCode).toBe(200);
    expect(readyOk.body.status).toBe('ready');
    expect(readyOk.body.database).toBe('connected');

    // 2. Disconnected DB
    fakeConn.readyState = 0;
    const readyDown = await request(app).get('/api/ready');
    expect(readyDown.statusCode).toBe(503);
    expect(readyDown.body.status).toBe('not_ready');
    expect(readyDown.body.database).toBe('disconnected');

    // 3. Ping throws error even with readyState === 1
    fakeConn.readyState = 1;
    fakeConn.db = { admin: () => ({ ping: async () => { throw new Error('topology closed'); } }) };
    const readyPingFail = await request(app).get('/health/ready');
    expect(readyPingFail.statusCode).toBe(503);
    expect(readyPingFail.body.database).toBe('degraded');

    // 4. Graceful shutdown draining returns 503 for both live & ready
    shuttingDown = true;
    const liveDrain = await request(app).get('/health');
    const readyDrain = await request(app).get('/health/ready');
    expect(liveDrain.statusCode).toBe(503);
    expect(liveDrain.body.status).toBe('draining');
    expect(readyDrain.statusCode).toBe(503);
    expect(readyDrain.body.status).toBe('shutting_down');
  });
});
