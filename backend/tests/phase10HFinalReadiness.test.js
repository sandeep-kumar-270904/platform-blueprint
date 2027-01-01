const express = require('express');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const Community = require('../models/Community');
const Space = require('../models/Space');
const CommunityMembership = require('../models/CommunityMembership');
const searchRoutes = require('../routes/search');
const adminGovernanceRoutes = require('../routes/adminGovernance');
const { isOriginAllowed } = require('../config/cors');
const { createHealthHandlers } = require('../config/health');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 10H Final Production Audit & Cross-Module Regression Gates', () => {
  test('server.js enforces production seed guardrails, cron disable checks, and UserActivity initialization', () => {
    const serverSource = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    expect(serverSource).toMatch(/if\s*\(\s*!isDeployedEnv\(\)\s*&&\s*process\.env\.NODE_ENV\s*!==\s*'test'\s*\)/);
    expect(serverSource).toMatch(/if\s*\(\s*!isCronDisabled\(\)\s*\)\s*\{\s*[\r\n]+\s*legacyHourlyCronTimer\s*=\s*setInterval/);
    expect(serverSource).toContain('clearInterval(legacyHourlyCronTimer)');

    const autoCompletionIdx = serverSource.indexOf('// --- Mentor Booking Auto-Completion Cron Job ---');
    const userActivityUsageIdx = serverSource.indexOf('await UserActivity.create', autoCompletionIdx);
    const userActivityRequireIdx = serverSource.indexOf("require('./models/UserActivity')", autoCompletionIdx);
    expect(autoCompletionIdx).toBeGreaterThan(-1);
    expect(userActivityRequireIdx).toBeGreaterThan(autoCompletionIdx);
    expect(userActivityRequireIdx).toBeLessThan(userActivityUsageIdx);
  });

  test('CORS validator restricts unapproved origins in production and allows configured FRONTEND_URL', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevFrontend = process.env.FRONTEND_URL;
    const prevCors = process.env.CORS_ALLOWED_ORIGINS;
    try {
      process.env.NODE_ENV = 'development';
      expect(isOriginAllowed('http://localhost:8080')).toBe(true);

      process.env.NODE_ENV = 'production';
      process.env.FRONTEND_URL = 'https://platform-blueprint.vercel.app/';
      process.env.CORS_ALLOWED_ORIGINS = 'https://staging-app.example.com';

      expect(isOriginAllowed('https://platform-blueprint.vercel.app')).toBe(true);
      expect(isOriginAllowed('https://staging-app.example.com')).toBe(true);
      expect(isOriginAllowed('http://localhost:8080')).toBe(false);
      expect(isOriginAllowed('https://evil-phishing.example.com')).toBe(false);
    } finally {
      if (prevEnv !== undefined) process.env.NODE_ENV = prevEnv;
      else delete process.env.NODE_ENV;
      if (prevFrontend !== undefined) process.env.FRONTEND_URL = prevFrontend;
      else delete process.env.FRONTEND_URL;
      if (prevCors !== undefined) process.env.CORS_ALLOWED_ORIGINS = prevCors;
      else delete process.env.CORS_ALLOWED_ORIGINS;
    }
  });

  test('Cross-module /api/search respects profile privacy settings and private community/space permissions', async () => {
    const owner = await User.create({
      email: '10h.owner@studenthub.test',
      password: 'StrongPassword#123',
      username: '10h_owner',
      full_name: 'Public Owner Alpha10H',
      role: 'student',
      privacySettings: { profileVisibility: 'public', searchable: true },
    });
    const privateStudent = await User.create({
      email: '10h.private@studenthub.test',
      password: 'StrongPassword#123',
      username: '10h_hidden_student',
      full_name: 'Hidden Student Alpha10H',
      role: 'student',
      privacySettings: { profileVisibility: 'private', searchable: false },
    });
    const outsider = await User.create({
      email: '10h.outsider@studenthub.test',
      password: 'StrongPassword#123',
      username: '10h_outsider',
      full_name: 'Outsider Student',
      role: 'student',
    });

    const publicCommunity = await Community.create({
      name: 'Alpha10H Open Study Collective',
      slug: 'alpha10h-open-study',
      description: 'Open peer collaboration hub',
      category: 'Academic',
      visibility: 'public',
      owner: owner._id,
    });
    const privateCommunity = await Community.create({
      name: 'Alpha10H Vault Research Lab',
      slug: 'alpha10h-vault-lab',
      description: 'Private research space',
      category: 'Research',
      visibility: 'private',
      owner: owner._id,
    });

    await CommunityMembership.create({
      community: privateCommunity._id,
      user: owner._id,
      role: 'owner',
      status: 'active',
    });

    await Space.create({
      community: publicCommunity._id,
      createdBy: owner._id,
      name: 'Alpha10H General Channel',
      slug: 'alpha10h-general',
      visibility: 'all_members',
    });
    await Space.create({
      community: privateCommunity._id,
      createdBy: owner._id,
      name: 'Alpha10H Restricted Mods Room',
      slug: 'alpha10h-mods-room',
      visibility: 'roles',
      allowedRoles: ['owner', 'moderator'],
    });

    const app = express();
    app.use('/api/search', searchRoutes);

    const outsiderToken = jwt.sign({ id: outsider._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
    const ownerToken = jwt.sign({ id: owner._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

    const outsiderRes = await request(app)
      .get('/api/search?q=Alpha10H')
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(outsiderRes.statusCode).toBe(200);
    expect(outsiderRes.body.users.some((u) => u.username === '10h_owner')).toBe(true);
    expect(outsiderRes.body.users.some((u) => u._id === privateStudent._id.toString())).toBe(false);
    expect(outsiderRes.body.communities.some((c) => c.slug === 'alpha10h-open-study')).toBe(true);
    expect(outsiderRes.body.communities.some((c) => c.slug === 'alpha10h-vault-lab')).toBe(false);
    expect(outsiderRes.body.spaces.some((s) => s.slug === 'alpha10h-mods-room')).toBe(false);

    const ownerRes = await request(app)
      .get('/api/search?q=Alpha10H')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.statusCode).toBe(200);
    expect(ownerRes.body.communities.some((c) => c.slug === 'alpha10h-vault-lab')).toBe(true);
    expect(ownerRes.body.spaces.some((s) => s.slug === 'alpha10h-mods-room')).toBe(true);
  });

  test('Admin governance health route enforces RBAC and health probes flip to 503 during shutdown', async () => {
    const student = await User.create({
      email: '10h.student.rbac@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'RBAC Student',
      role: 'student',
    });
    const admin = await User.create({
      email: '10h.superadmin.rbac@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'RBAC SuperAdmin',
      role: 'admin',
      adminRole: 'super',
    });

    const studentToken = jwt.sign({ id: student._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
    const adminToken = jwt.sign({ id: admin._id.toString(), role: 'admin' }, getJwtSecret(), { expiresIn: '1h' });

    let draining = false;
    const { handleLivenessProbe, handleReadinessProbe } = createHealthHandlers({
      getIsShuttingDown: () => draining,
      connection: mongoose.connection,
    });

    const app = express();
    app.get('/api/health', handleLivenessProbe);
    app.get('/api/ready', handleReadinessProbe);
    app.use('/api/admin/governance', adminGovernanceRoutes);

    const studentHealth = await request(app)
      .get('/api/admin/governance/health')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentHealth.statusCode).toBe(403);

    const adminHealth = await request(app)
      .get('/api/admin/governance/health')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminHealth.statusCode).toBe(200);
    expect(adminHealth.body).toHaveProperty('activeAlerts');

    const readyOk = await request(app).get('/api/ready');
    expect(readyOk.statusCode).toBe(200);
    expect(readyOk.body.status).toBe('ready');

    draining = true;
    const readyDraining = await request(app).get('/api/ready');
    expect(readyDraining.statusCode).toBe(503);
    expect(readyDraining.body.status).toBe('shutting_down');
  });
});
