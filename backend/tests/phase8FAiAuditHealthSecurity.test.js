const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_phase8f_jwt_secret_1234567890abcdef';
process.env.JWT_REFRESH_SECRET = 'test_phase8f_refresh_secret_1234567890';
process.env.SESSION_SECRET = 'test_phase8f_session_secret_1234567890';
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const User = require('../models/User');
const Event = require('../models/Event');
const Note = require('../models/Note');
const LearningResource = require('../models/LearningResource');
const AIProviderConfig = require('../models/AIProviderConfig');
const AIUsageRecord = require('../models/AIUsageRecord');
const { GovernanceAuditLog } = require('../models/GovernanceAuditLog');

const adminGovernanceRoutes = require('../routes/adminGovernance');
const aiAssistantRoutes = require('../routes/aiAssistant');
const adminCrudRoutes = require('../routes/adminCrud');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;

let superAdmin;
let platformAdmin;
let deptAdminCse;
let eventManager;
let studentCse;
let studentEce;

let superToken;
let platformToken;
let deptCseToken;
let eventMgrToken;
let studentToken;

function signToken(u) {
  return jwt.sign({ id: u._id.toString(), role: u.role }, getJwtSecret(), { expiresIn: '1h' });
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/admin/governance', adminGovernanceRoutes);
  app.use('/api/ai-assistant', aiAssistantRoutes);
  app.use('/api/admin/collections', adminCrudRoutes);

  superAdmin = await User.create({
    username: 'p8f_super',
    email: 'p8f_super@studenthub.test',
    password: 'Password!123',
    full_name: 'Phase8F Super Admin',
    role: 'admin',
    adminRole: 'super',
    governanceRole: 'super_admin',
    department: 'ADMIN',
  });

  platformAdmin = await User.create({
    username: 'p8f_platform',
    email: 'p8f_platform@studenthub.test',
    password: 'Password!123',
    full_name: 'Phase8F Platform Admin',
    role: 'student',
    governanceRole: 'platform_admin',
    department: 'ADMIN',
  });

  deptAdminCse = await User.create({
    username: 'p8f_dept_cse',
    email: 'p8f_dept_cse@studenthub.test',
    password: 'Password!123',
    full_name: 'CSE Dept Coordinator',
    role: 'student',
    governanceRole: 'department_admin',
    department: 'CSE',
  });

  eventManager = await User.create({
    username: 'p8f_event_mgr',
    email: 'p8f_event_mgr@studenthub.test',
    password: 'Password!123',
    full_name: 'Event Manager',
    role: 'student',
    governanceRole: 'event_manager',
    department: 'ECE',
  });

  studentCse = await User.create({
    username: 'p8f_student_cse',
    email: 'p8f_quantum_cse@studenthub.test',
    password: 'Password!123',
    full_name: 'Quantum Alpha CSE',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
  });

  studentEce = await User.create({
    username: 'p8f_student_ece',
    email: 'p8f_quantum_ece@studenthub.test',
    password: 'Password!123',
    full_name: 'Quantum Beta ECE',
    role: 'student',
    governanceRole: 'student',
    department: 'ECE',
  });

  superToken = signToken(superAdmin);
  platformToken = signToken(platformAdmin);
  deptCseToken = signToken(deptAdminCse);
  eventMgrToken = signToken(eventManager);
  studentToken = signToken(studentCse);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Phase 8F: AI Governance, Audit Logs, Monitoring, Search & Security', () => {
  test('1. Students and unprivileged admins cannot access AI config, audit logs, health, or collection CRUD', async () => {
    const endpoints = [
      '/api/admin/governance/overview',
      '/api/admin/governance/ai/overview',
      '/api/admin/governance/audit-logs',
      '/api/admin/governance/health',
      '/api/admin/governance/search?q=Quantum',
      '/api/admin/collections',
    ];

    for (const ep of endpoints) {
      const res = await request(app).get(ep).set('Authorization', `Bearer ${studentToken}`);
      expect(res.status).toBe(403);
    }

    // Platform Admin can view AI telemetry & audit logs, CANNOT modify AI credentials or policy or manage collections
    const platAiRead = await request(app)
      .get('/api/admin/governance/ai/overview')
      .set('Authorization', `Bearer ${platformToken}`);
    expect(platAiRead.status).toBe(200);
    expect(platAiRead.body.canManageConfig).toBe(false);

    const platAiWrite = await request(app)
      .patch('/api/admin/governance/ai/config')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ dailyLimitPerUser: 100 });
    expect(platAiWrite.status).toBe(403);

    const platVaultWrite = await request(app)
      .put('/api/ai-assistant/config')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ scope: 'platform', provider: 'gemini', apiKey: ['AIza', 'SyFakeTestSecretValue1234567890'].join('') });
    expect(platVaultWrite.status).toBe(403);

    const platValidate = await request(app)
      .post('/api/ai-assistant/config/validate')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ scope: 'platform' });
    expect(platValidate.status).toBe(403);

    const platCrud = await request(app)
      .get('/api/admin/collections')
      .set('Authorization', `Bearer ${platformToken}`);
    expect(platCrud.status).toBe(403);

    // Self-escalation blocked
    const selfEscalate = await request(app)
      .patch(`/api/admin/governance/users/${platformAdmin._id}/role`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ governanceRole: 'super_admin' });
    expect(selfEscalate.status).toBe(403);
  });

  test('2. AI governance protects full API keys and accurately tracks provider-reported vs estimated tokens & failures', async () => {
    const rawSecret = ['AIza', 'SySuperSecretPhase8FTestKey9876'].join('');
    const saveKeyRes = await request(app)
      .put('/api/ai-assistant/config')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        scope: 'platform',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        apiKey: rawSecret,
        dailyLimitPerUser: 65,
        allowUserProvidedKeys: false,
        isEnabled: true,
      });

    expect(saveKeyRes.status).toBe(200);
    expect(saveKeyRes.body.config.hasKey).toBe(true);
    expect(JSON.stringify(saveKeyRes.body)).not.toContain(rawSecret);

    // Update policy via governance PATCH endpoint
    const patchPolicy = await request(app)
      .patch('/api/admin/governance/ai/config')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ dailyLimitPerUser: 75, isEnabled: true });
    expect(patchPolicy.status).toBe(200);
    expect(patchPolicy.body.platformConfig.dailyLimitPerUser).toBe(75);

    // Seed real AIUsageRecord entries across statuses and token sources
    await AIUsageRecord.create([
      {
        userId: studentCse._id,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        feature: 'notes_summarizer',
        status: 'success',
        tokenSource: 'provider_reported',
        promptTokens: 120,
        completionTokens: 280,
        totalTokens: 400,
        latencyMs: 320,
      },
      {
        userId: studentEce._id,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        feature: 'assistant_chat',
        status: 'success',
        tokenSource: 'estimated',
        promptTokens: 50,
        completionTokens: 150,
        totalTokens: 200,
        latencyMs: 210,
      },
      {
        userId: studentCse._id,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        feature: 'assistant_chat',
        status: 'failed',
        tokenSource: 'none',
        totalTokens: 0,
        errorCode: 'PROVIDER_TIMEOUT',
      },
      {
        userId: studentCse._id,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        feature: 'assistant_chat',
        status: 'rate_limited',
        tokenSource: 'none',
        totalTokens: 0,
        errorCode: 'AI_DAILY_LIMIT',
      },
    ]);

    const overviewRes = await request(app)
      .get('/api/admin/governance/ai/overview?days=7')
      .set('Authorization', `Bearer ${platformToken}`);

    expect(overviewRes.status).toBe(200);
    expect(JSON.stringify(overviewRes.body)).not.toContain(rawSecret);
    expect(overviewRes.body.platformConfig.maskedKey).toBeTruthy();
    expect(overviewRes.body.providersSummary).toHaveLength(2);
    expect(overviewRes.body.telemetry.totalRequests).toBe(4);
    expect(overviewRes.body.telemetry.successRequests).toBe(2);
    expect(overviewRes.body.telemetry.failedRequests).toBe(1);
    expect(overviewRes.body.telemetry.rateLimitedRequests).toBe(1);
    expect(overviewRes.body.telemetry.tokenSummary.providerReportedTokens).toBe(400);
    expect(overviewRes.body.telemetry.tokenSummary.estimatedTokens).toBe(200);
    expect(overviewRes.body.telemetry.tokenSummary.providerReportedCostUsd).toBeNull();
    expect(overviewRes.body.telemetry.topUsers[0].calls).toBe(3);

    // Ensure raw secret never leaked into Audit logs
    const aiLogs = await GovernanceAuditLog.find({ category: 'ai' }).lean();
    expect(aiLogs.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(aiLogs)).not.toContain(rawSecret);
  });

  test('3. GovernanceAuditLog records are strictly immutable and support date, actor, action & targetType filters', async () => {
    const sampleLog = await GovernanceAuditLog.findOne({ category: 'ai' });
    expect(sampleLog).toBeTruthy();

    // Verify all mutation/deletion hooks throw
    await expect(GovernanceAuditLog.updateOne({ _id: sampleLog._id }, { $set: { action: 'tampered' } })).rejects.toThrow(
      /immutable/i
    );
    await expect(GovernanceAuditLog.updateMany({}, { $set: { action: 'tampered' } })).rejects.toThrow(/immutable/i);
    await expect(GovernanceAuditLog.findOneAndUpdate({ _id: sampleLog._id }, { action: 'tampered' })).rejects.toThrow(
      /immutable/i
    );
    await expect(GovernanceAuditLog.deleteOne({ _id: sampleLog._id })).rejects.toThrow(/immutable/i);
    await expect(GovernanceAuditLog.deleteMany({})).rejects.toThrow(/immutable/i);
    await expect(GovernanceAuditLog.findOneAndDelete({ _id: sampleLog._id })).rejects.toThrow(/immutable/i);

    // Super admin Collection Explorer cannot view or touch GovernanceAuditLog or AIProviderConfig
    const blockedAuditCrud = await request(app)
      .get('/api/admin/collections/GovernanceAuditLog')
      .set('Authorization', `Bearer ${superToken}`);
    expect([400, 403]).toContain(blockedAuditCrud.status);

    const blockedAiCrud = await request(app)
      .get('/api/admin/collections/AIProviderConfig')
      .set('Authorization', `Bearer ${superToken}`);
    expect([400, 403]).toContain(blockedAiCrud.status);

    // Filtered audit log query + detail inspection
    const todayIso = new Date().toISOString().slice(0, 10);
    const filterRes = await request(app)
      .get(`/api/admin/governance/audit-logs?category=ai&targetType=ai_provider_config&action=ai_governance_policy_updated&dateFrom=${todayIso}&dateTo=${todayIso}`)
      .set('Authorization', `Bearer ${platformToken}`);

    expect(filterRes.status).toBe(200);
    expect(filterRes.body.logs.length).toBeGreaterThanOrEqual(1);

    const detailRes = await request(app)
      .get(`/api/admin/governance/audit-logs/${filterRes.body.logs[0]._id}`)
      .set('Authorization', `Bearer ${platformToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.log.action).toBe('ai_governance_policy_updated');
  });

  test('4. Platform health returns live telemetry without faking unconfigured systems and Global Search obeys permissions & dept scope', async () => {
    const healthRes = await request(app)
      .get('/api/admin/governance/health')
      .set('Authorization', `Bearer ${platformToken}`);

    expect(healthRes.status).toBe(200);
    expect(healthRes.body.errorRates).toBeDefined();
    expect(healthRes.body.externalMonitoring).toBeDefined();
    const dbCheck = healthRes.body.checks.find((c) => c.id === 'database');
    expect(dbCheck.status).toBe('healthy');
    const smtpCheck = healthRes.body.checks.find((c) => c.id === 'email_smtp');
    expect(smtpCheck.status).toBe('not_configured');

    // Seed cross-department content & resources matching "Quantum"
    await Event.create([
      {
        title: 'Quantum Computing CSE Workshop',
        description: 'CSE Quantum workshop',
        eventType: 'workshop',
        startDate: new Date(Date.now() + 86400000),
        endDate: new Date(Date.now() + 172800000),
        startTime: '10:00',
        endTime: '12:00',
        hostName: 'CSE Club',
        hostedBy: studentCse._id,
        department: 'CSE',
        status: 'approved',
      },
      {
        title: 'Quantum Circuits ECE Seminar',
        description: 'ECE Quantum seminar',
        eventType: 'seminar',
        startDate: new Date(Date.now() + 86400000),
        endDate: new Date(Date.now() + 172800000),
        startTime: '14:00',
        endTime: '16:00',
        hostName: 'ECE Club',
        hostedBy: studentEce._id,
        department: 'ECE',
        status: 'approved',
      },
    ]);

    await LearningResource.create({
      youtubeId: 'yt_quantum_primer_8f',
      title: 'Quantum Algorithms Primer',
      description: 'Guide to Grover and Shor algorithms.',
      technology: 'Python',
      topic: 'Algorithms',
      difficulty: 'Intermediate',
      type: 'video',
      submitter: studentCse._id,
      status: 'ACTIVE',
    });

    await Note.create({
      title: 'Quantum Notes CSE',
      subject: 'Algorithms',
      branch: 'CSE',
      semester: 5,
      file_url: '/uploads/quantum.pdf',
      user_id: studentCse._id,
      moderationStatus: 'approved',
    });

    // Event Manager sees ONLY events and announcements (never users, reports, notes, opportunities)
    const evtSearch = await request(app)
      .get('/api/admin/governance/search?q=Quantum')
      .set('Authorization', `Bearer ${eventMgrToken}`);
    expect(evtSearch.status).toBe(200);
    expect(Object.keys(evtSearch.body.results).sort()).toEqual(['announcements', 'events']);
    expect(evtSearch.body.results.events).toHaveLength(2);

    // CSE Department Admin sees ONLY CSE users and CSE events (never ECE student/event!)
    const deptSearch = await request(app)
      .get('/api/admin/governance/search?q=Quantum')
      .set('Authorization', `Bearer ${deptCseToken}`);
    expect(deptSearch.status).toBe(200);
    expect(deptSearch.body.results.users.every((u) => u.department === 'CSE')).toBe(true);
    expect(deptSearch.body.results.events.every((e) => e.department === 'CSE')).toBe(true);
    expect(deptSearch.body.results.reports).toBeUndefined();

    // Super Admin sees resources, notes, users, events across all departments
    const superSearch = await request(app)
      .get('/api/admin/governance/search?q=Quantum')
      .set('Authorization', `Bearer ${superToken}`);
    expect(superSearch.status).toBe(200);
    expect(superSearch.body.results.resources).toHaveLength(1);
    expect(superSearch.body.results.notes).toHaveLength(1);
    expect(superSearch.body.results.users).toHaveLength(2);
    expect(superSearch.body.results.events).toHaveLength(2);
  });
});
