const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const StripeEvent = require('../models/StripeEvent');
const Notification = require('../models/Notification');
const Event = require('../models/Event');
const MentorBooking = require('../models/MentorBooking');
const { checkTargetHealth } = require('../scripts/opsHealthCheck');
const { runDataIntegrityAudit } = require('../scripts/dataIntegrityAudit');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
}, 25000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 9 Post-Launch Operations: Health Probe & Read-Only Data Integrity Audit', () => {
  test('opsHealthCheck reports ok=true when /api/health and /api/ready return healthy 200 and ok=false when degraded', async () => {
    let dbReady = true;
    const app = express();
    app.get('/api/health', (_req, res) => res.json({ status: 'ok', database: dbReady ? 'connected' : 'disconnected' }));
    app.get('/api/ready', (_req, res) => {
      if (!dbReady) return res.status(503).json({ status: 'not_ready', database: 'disconnected' });
      return res.json({ status: 'ready', database: 'connected', uptimeSeconds: 42, memoryRssMb: 128 });
    });

    const srv = http.createServer(app);
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = srv.address().port;

    const healthyReport = await checkTargetHealth(`http://127.0.0.1:${port}`);
    expect(healthyReport.ok).toBe(true);
    expect(healthyReport.ready.uptimeSeconds).toBe(42);
    expect(healthyReport.ready.memoryRssMb).toBe(128);

    dbReady = false;
    const degradedReport = await checkTargetHealth(`http://127.0.0.1:${port}`);
    expect(degradedReport.ok).toBe(false);
    expect(degradedReport.ready.status).toBe(503);

    await new Promise((resolve) => srv.close(resolve));
  });

  test('runDataIntegrityAudit counts anomalies safely without mutating any records', async () => {
    const u = await User.create({
      email: 'ops.audit@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Ops Audit User',
      role: 'student'
    });
    await StripeEvent.create({ eventId: 'evt_ops_fail_1', type: 'invoice.payment_failed', status: 'failed' });
    await Notification.create({
      userId: u._id,
      type: 'alert',
      message: 'Failed email notice',
      deliveryChannels: ['email'],
      emailStatus: 'failed'
    });

    const report = await runDataIntegrityAudit({ StripeEvent, Notification, Event, MentorBooking, User });
    expect(report.healthy).toBe(false);
    expect(report.totalActiveUsers).toBeGreaterThanOrEqual(1);
    expect(report.findings.failedStripeEvents).toBe(1);
    expect(report.findings.failedEmailNotifications).toBe(1);
    expect(report.findings.negativeCapacityEvents).toBe(0);
    // Read-only guarantee: failed record untouched
    expect(await StripeEvent.countDocuments({ eventId: 'evt_ops_fail_1', status: 'failed' })).toBe(1);
  });
});
