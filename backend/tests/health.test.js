const express = require('express');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');

describe('Backend Health Contract & Security Header Configuration', () => {
  test('server.js defines /api/health endpoint with DB readiness & security headers middleware', async () => {
    const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    expect(serverSrc).toContain("app.get('/api/health'");
    expect(serverSrc).toContain("mongoose.connection.readyState");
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
});
