const express = require('express');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase4_security_audit_only_987654';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase4_audit_only_987654';
process.env.SESSION_SECRET = 'test_session_secret_for_phase4_audit_only_987654';

const User = require('../models/User');
const CreatorContent = require('../models/CreatorContent');
const creatorsRoutes = require('../routes/creators');
const communityRoutes = require('../routes/community');
const adminCrudRoutes = require('../routes/adminCrud');
const adminAnalyticsRoutes = require('../routes/adminAnalytics');
const calendarRoutes = require('../routes/calendar');
const { validatePublicHttpUrl, isPrivateOrReservedIp } = require('../utils/urlSafety');
const { escapeRegex, buildSafeRegex } = require('../utils/regexSafety');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let studentUser;
let adminUser;
let studentToken;
let adminToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/creators', creatorsRoutes);
  app.use('/api/community', communityRoutes);
  app.use('/api/admin/collections', adminCrudRoutes);
  app.use('/api/admin/analytics', adminAnalyticsRoutes);
  app.use('/api/calendar', calendarRoutes);

  studentUser = await User.create({
    email: 'phase4.student@studenthub.test',
    password: 'StrongPassword!123',
    full_name: 'Phase4 Student',
    role: 'student'
  });

  adminUser = await User.create({
    email: 'phase4.admin@studenthub.test',
    password: 'StrongPassword!123',
    full_name: 'Phase4 Admin',
    role: 'admin'
  });

  studentToken = jwt.sign({ id: studentUser._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
  adminToken = jwt.sign({ id: adminUser._id.toString(), role: 'admin' }, getJwtSecret(), { expiresIn: '1h' });
}, 20000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 4 Cybersecurity Audit Regressions', () => {
  test('PH4-SEC-01: /api/creators/admin/content* enforces admin RBAC', async () => {
    const item = await CreatorContent.create({
      userId: studentUser._id,
      creatorName: 'Phase4 Student',
      title: 'Test Creator Article',
      description: 'Draft description',
      body: 'Full article body content for Phase 4 RBAC test.',
      type: 'article',
      status: 'published'
    });

    const anonRes = await request(app).get('/api/creators/admin/content');
    expect(anonRes.status).toBe(401);

    const studentRes = await request(app)
      .get('/api/creators/admin/content')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentRes.status).toBe(403);

    const studentActionRes = await request(app)
      .post(`/api/creators/admin/content/${item._id}/action`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ action: 'delete' });
    expect(studentActionRes.status).toBe(403);

    const adminRes = await request(app)
      .get('/api/creators/admin/content')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(Array.isArray(adminRes.body)).toBe(true);
  });

  test('PH4-SEC-02: SSRF urlSafety and /api/community/link-preview block internal/metadata/non-HTTP targets', async () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('10.12.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.10')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('8.8.8.8')).toBe(false);

    await expect(validatePublicHttpUrl('http://169.254.169.254/latest/meta-data/')).rejects.toThrow();
    await expect(validatePublicHttpUrl('http://localhost:5000/api/health')).rejects.toThrow();
    await expect(validatePublicHttpUrl('file:///etc/passwd')).rejects.toThrow();
    await expect(
      validatePublicHttpUrl('https://rebind.example.com/page', {
        lookupFn: async () => [{ address: '127.0.0.1', family: 4 }]
      })
    ).rejects.toThrow(/private/i);

    const validParsed = await validatePublicHttpUrl('https://example.com/post', {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }]
    });
    expect(validParsed.hostname).toBe('example.com');

    const unauthPreview = await request(app).get('/api/community/link-preview?url=https://example.com');
    expect(unauthPreview.status).toBe(401);

    const ssrfAttempt = await request(app)
      .get('/api/community/link-preview?url=http://169.254.169.254/latest/meta-data/')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(ssrfAttempt.status).toBe(400);
  });

  test('PH4-SEC-03 & Calendar OAuth: rejects weak fallback "secret" & non-OAuth tokens on calendar callback', async () => {
    const forgedState = jwt.sign({ id: studentUser._id.toString() }, 'secret', { expiresIn: '10m' });
    const forgedRes = await request(app).get(`/api/calendar/auth/google/callback?code=abc&state=${forgedState}`);
    expect(forgedRes.status).toBe(302);
    expect(forgedRes.headers.location).toContain('calendar=error');

    // Regular session token signed with real secret but missing purpose claim must also fail
    const wrongPurposeState = jwt.sign({ id: studentUser._id.toString() }, getJwtSecret(), { expiresIn: '10m' });
    const wrongPurposeRes = await request(app).get(`/api/calendar/auth/google/callback?code=abc&state=${wrongPurposeState}`);
    expect(wrongPurposeRes.status).toBe(302);
    expect(wrongPurposeRes.headers.location).toContain('calendar=error');
  });

  test('PH4-SEC-04: Security response headers present and x-powered-by disabled in server.js source', async () => {
    const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    expect(serverSrc).toContain("app.disable('x-powered-by')");
    expect(serverSrc).toContain('X-Content-Type-Options');
    expect(serverSrc).toContain('X-Frame-Options');
    expect(serverSrc).toContain('Referrer-Policy');
    expect(serverSrc).toContain('Content-Security-Policy');
    expect(serverSrc).toContain("script-src 'self'");

    const authSrc = fs.readFileSync(path.join(__dirname, '..', 'routes', 'auth.js'), 'utf8');
    expect(authSrc).toContain('httpOnly: true');
    expect(authSrc).toContain("sameSite: process.env.COOKIE_SAMESITE || 'lax'");

    const res = await request(app).get('/api/creators/admin/content');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
  });

  test('PH4-SEC-05: regexSafety escapes ReDoS metacharacters and caps length', () => {
    const evilInput = '(a+)+$'.repeat(40);
    const escaped = escapeRegex(evilInput, 100);
    expect(escaped.length).toBeLessThanOrEqual(200);
    const re = buildSafeRegex('(a+)+$', 'i', true);
    const start = Date.now();
    expect(re.test('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!')).toBe(false);
    expect(re.test('(a+)+$')).toBe(true);
    expect(Date.now() - start).toBeLessThan(50);
  });

  test('PH4-SEC-06: /api/admin/collections and /api/admin/analytics enforce auth + admin cleanly', async () => {
    const anonCrud = await request(app).get('/api/admin/collections');
    expect(anonCrud.status).toBe(401);

    const anonAnalytics = await request(app).get('/api/admin/analytics/growth');
    expect(anonAnalytics.status).toBe(401);

    const studentCrud = await request(app)
      .get('/api/admin/collections')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentCrud.status).toBe(403);

    const adminUsersCrud = await request(app)
      .get('/api/admin/collections/User')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminUsersCrud.status).toBe(200);
    expect(adminUsersCrud.body.records.length).toBeGreaterThan(0);
    expect(adminUsersCrud.body.records[0].passwordHash).toBeUndefined();
    expect(adminUsersCrud.body.records[0].password).toBeUndefined();
  });
});
