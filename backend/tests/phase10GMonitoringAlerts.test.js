const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const Notification = require('../models/Notification');
const monitoringRoutes = require('../routes/monitoring');
const adminGovernanceRoutes = require('../routes/adminGovernance');
const {
  requestContextMiddleware,
  getRuntimeRequestMetrics,
  clearRuntimeMetricsForTests,
} = require('../middleware/requestContext');
const { errorHandler } = require('../middleware/errorHandler');
const { registerJob, trackJobRun, getJobTelemetry, clearJobTelemetryForTests } = require('../services/jobTracker');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
}, 30000);

afterAll(async () => {
  clearRuntimeMetricsForTests();
  clearJobTelemetryForTests();
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 10G Monitoring, Error Grouping, Alerts & Admin Telemetry', () => {
  beforeEach(() => {
    clearRuntimeMetricsForTests();
    clearJobTelemetryForTests();
  });

  test('groups repeated server 5xx errors with count and captures sanitized frontend crashes via /api/monitoring/client-error', async () => {
    const app = express();
    app.use(express.json());
    app.use(requestContextMiddleware);
    app.use('/api/monitoring', monitoringRoutes);
    app.get('/fail-test', (_req, _res, next) => {
      next(new Error('Failure with Bearer secretJwt12345 for student.user@university.edu'));
    });
    app.use(errorHandler);

    await request(app).get('/fail-test');
    await request(app).get('/fail-test');
    await request(app).get('/fail-test');

    const cli1 = await request(app).post('/api/monitoring/client-error').send({
      route: '/dashboard?secret=123',
      name: 'TypeError',
      message: 'Failed with Bearer cliToken999 and ' + ['AIza', 'SyFakeClientKeyValue1234567890123456'].join(''),
      componentHint: 'at DashboardOverview',
    });
    const cli2 = await request(app).post('/api/monitoring/client-error').send({
      route: '/dashboard',
      name: 'TypeError',
      message: 'Failed with Bearer cliToken999 and ' + ['AIza', 'SyFakeClientKeyValue1234567890123456'].join(''),
      componentHint: 'at DashboardOverview',
    });

    expect(cli1.statusCode).toBe(202);
    expect(cli2.statusCode).toBe(202);

    const runtime = getRuntimeRequestMetrics();
    expect(runtime.serverErrors5xx).toBe(3);
    expect(runtime.recentServerErrors).toHaveLength(1);
    expect(runtime.recentServerErrors[0].count).toBe(3);
    expect(runtime.recentServerErrors[0].message).toContain('Bearer [REDACTED]');
    expect(runtime.recentServerErrors[0].message).toContain('s***@university.edu');
    expect(runtime.recentServerErrors[0].message).not.toContain('secretJwt12345');

    expect(runtime.clientExceptionsTotal).toBe(2);
    expect(runtime.recentClientErrors).toHaveLength(1);
    expect(runtime.recentClientErrors[0].count).toBe(2);
    expect(runtime.recentClientErrors[0].route).toBe('/dashboard');
    expect(runtime.recentClientErrors[0].message).toContain('[REDACTED_GOOGLE_KEY]');
    expect(runtime.recentClientErrors[0].message).not.toContain('cliToken999');
  });

  test('jobTracker flags long-running stuck jobs cleanly', async () => {
    const job = registerJob('stuck_worker', 'every 1m');
    job.status = 'running';
    job.lastRunAt = new Date(Date.now() - 12 * 60 * 1000).toISOString();

    const list = getJobTelemetry();
    const found = list.find((j) => j.name === 'stuck_worker');
    expect(found.isStuck).toBe(true);

    await expect(
      trackJobRun('broken_worker', async () => {
        throw new Error('Worker exception');
      })
    ).rejects.toThrow('Worker exception');
  });

  test('admin governance health endpoint restricts student access (403) and returns real alerts, jobs & redacted email failure breakdown to admins', async () => {
    const admin = await User.create({
      email: 'ops.admin@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Ops Super Admin',
      role: 'admin',
      adminRole: 'super',
      governanceRole: 'super_admin',
    });
    const student = await User.create({
      email: 'ops.student@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Regular Student',
      role: 'student',
    });

    await Notification.insertMany(
      Array.from({ length: 6 }, () => ({
        userId: student._id,
        type: 'alert',
        message: 'Notice',
        deliveryChannels: ['email'],
        emailStatus: 'failed',
        emailAttempts: 3,
        emailFailureReason: 'SMTP timeout delivering to ops.student@studenthub.test',
      }))
    );

    const broken = registerJob('sync_worker', 'hourly');
    broken.status = 'error';
    broken.errorCount = 2;

    const app = express();
    app.use('/api/admin/governance', adminGovernanceRoutes);

    const studentTok = jwt.sign({ id: student._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
    const adminTok = jwt.sign({ id: admin._id.toString(), role: 'admin', adminRole: 'super' }, getJwtSecret(), { expiresIn: '1h' });

    const forbiddenRes = await request(app)
      .get('/api/admin/governance/health')
      .set('Authorization', `Bearer ${studentTok}`);
    expect(forbiddenRes.statusCode).toBe(403);

    const adminRes = await request(app)
      .get('/api/admin/governance/health')
      .set('Authorization', `Bearer ${adminTok}`);
    expect(adminRes.statusCode).toBe(200);
    expect(Array.isArray(adminRes.body.activeAlerts)).toBe(true);
    expect(adminRes.body.activeAlerts.some((a) => a.id === 'email_failure_rate')).toBe(true);
    expect(adminRes.body.activeAlerts.some((a) => a.id === 'background_worker_degraded')).toBe(true);
    expect(adminRes.body.failedEmailBreakdown[0].count).toBe(6);
    expect(adminRes.body.failedEmailBreakdown[0].reason).toContain('o***@studenthub.test');
    expect(adminRes.body.failedEmailBreakdown[0].reason).not.toContain('ops.student@');
    expect(adminRes.body.databaseTelemetry).toBeDefined();
    expect(adminRes.body.runtimeMetrics).toBeDefined();
  });
});
