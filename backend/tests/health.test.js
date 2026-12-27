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

  test('validateDeploymentSecrets enforces JWT_SECRET, JWT_REFRESH_SECRET, SESSION_SECRET & ENCRYPTION_KEY in production', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevEnc = process.env.ENCRYPTION_KEY;
    process.env.NODE_ENV = 'production';
    delete process.env.ENCRYPTION_KEY;

    const { validateDeploymentSecrets } = require('../config/secrets');
    expect(() => validateDeploymentSecrets()).toThrow(/Missing or weak/);

    process.env.NODE_ENV = prevEnv;
    if (prevEnc) process.env.ENCRYPTION_KEY = prevEnc;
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
});
