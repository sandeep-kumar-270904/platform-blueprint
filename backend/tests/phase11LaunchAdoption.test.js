const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const Institution = require('../models/Institution');
const InstitutionalInquiry = require('../models/InstitutionalInquiry');
const ProductEvent = require('../models/ProductEvent');
const authRoutes = require('../routes/auth');
const institutionRoutes = require('../routes/institution');
const platformReferralRoutes = require('../routes/platformReferrals');
const productAnalyticsRoutes = require('../routes/productAnalytics');
const adminGovernanceRoutes = require('../routes/adminGovernance');
const dashboardRoutes = require('../routes/dashboard');
const usersRoutes = require('../routes/users');
const Community = require('../models/Community');
const { getJwtSecret } = require('../config/secrets');
const { recordProductEvent, computeProductEngagementMetrics } = require('../services/productAnalyticsService');

let mongoServer;
const prevMockEmail = process.env.MOCK_EMAIL;

beforeAll(async () => {
  process.env.MOCK_EMAIL = 'true';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
}, 30000);

afterAll(async () => {
  if (prevMockEmail !== undefined) process.env.MOCK_EMAIL = prevMockEmail;
  else delete process.env.MOCK_EMAIL;
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/institution', institutionRoutes);
  app.use('/api/platform-referrals', platformReferralRoutes);
  app.use('/api/analytics', productAnalyticsRoutes);
  app.use('/api/admin/governance', adminGovernanceRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/users', usersRoutes);
  return app;
}

describe('Phase 11 Adoption, Pilot, Privacy Analytics, Multi-College & Referrals', () => {
  test('11A/11E: Public institutional inquiry endpoint validates and persists requests cleanly', async () => {
    const app = buildApp();

    const bad = await request(app).post('/api/institution/inquiries').send({
      institutionName: 'A',
      contactName: 'B',
      contactEmail: 'invalid-email',
      message: 'short',
    });
    expect(bad.statusCode).toBe(400);

    const res = await request(app).post('/api/institution/inquiries').send({
      institutionName: 'ANITS Pilot Campus',
      contactName: 'Dr. Ramesh Rao',
      contactEmail: 'ramesh@anits.edu.in',
      roleTitle: 'Dean Academics',
      domain: 'https://anits.edu.in/portal',
      estimatedStudents: 420,
      message: 'Requesting controlled student pilot onboarding for 3rd-year CSE and ECE cohorts.',
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.inquiry.institutionName).toBe('ANITS Pilot Campus');

    const stored = await InstitutionalInquiry.findById(res.body.inquiry._id).lean();
    expect(stored.domain).toBe('anits.edu.in');
    expect(stored.status).toBe('new');
  });

  test('11B/11F: Referrals generate non-predictable tokens, attribute at registration without fake wallet cash, and support Ambassador review', async () => {
    const app = buildApp();

    const referrer = await User.create({
      email: '11f.referrer@studenthub.test',
      password: 'StrongPassword#123',
      username: 'ref_leader_11f',
      full_name: 'Referral Leader',
      role: 'student',
    });
    const superAdmin = await User.create({
      email: '11f.super@studenthub.test',
      password: 'StrongPassword#123',
      username: 'super_11f',
      full_name: 'Super Admin 11F',
      role: 'admin',
      adminRole: 'super',
    });

    const refToken = jwt.sign({ id: referrer._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
    const adminToken = jwt.sign({ id: superAdmin._id.toString(), role: 'admin' }, getJwtSecret(), { expiresIn: '1h' });

    const meRes = await request(app).get('/api/platform-referrals/me').set('Authorization', `Bearer ${refToken}`);
    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.referralCode).toMatch(/^SH-[A-Z0-9]{6,}/);
    expect(meRes.body.walletCredit).toBeUndefined();

    // Register a new pilot student with referrer's code
    const signupRes = await request(app).post('/api/auth/register').send({
      email: '11f.newstudent@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Referred Pilot Student',
      consent: true,
      referralCode: meRes.body.referralCode,
      pilotCohort: 'pilot-cohort-1',
    });
    expect(signupRes.statusCode).toBe(201);

    const newStudent = await User.findOne({ email: '11f.newstudent@studenthub.test' }).lean();
    expect(String(newStudent.referredBy)).toBe(String(referrer._id));
    expect(newStudent.isPilotParticipant).toBe(true);
    expect(newStudent.pilotCohort).toBe('pilot-cohort-1');
    expect(newStudent.walletCredit).toBe(0);

    // Self-referral and duplicate apply blocked
    const dupApply = await request(app)
      .post('/api/platform-referrals/apply')
      .set('Authorization', `Bearer ${signupRes.body.token}`)
      .send({ code: meRes.body.referralCode });
    expect(dupApply.statusCode).toBe(400);

    // Ambassador apply & admin approve (no elevated RBAC granted)
    const ambRes = await request(app)
      .post('/api/platform-referrals/ambassador/apply')
      .set('Authorization', `Bearer ${refToken}`)
      .send({ motivation: 'Coordinating weekly DSA & coding study circles across 3rd-year sections.' });
    expect(ambRes.statusCode).toBe(201);
    expect(ambRes.body.ambassadorStatus).toBe('pending');

    const approveRes = await request(app)
      .patch(`/api/admin/governance/ambassadors/${referrer._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved' });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.ambassadorStatus).toBe('approved');

    const refreshedLeader = await User.findById(referrer._id).lean();
    expect(refreshedLeader.role).toBe('student');
    expect(refreshedLeader.governanceRole).toBe('student');
  });

  test('11C: Product analytics deduplicates events and strictly respects allowProductAnalytics=false opt-out', async () => {
    const app = buildApp();
    const student = await User.create({
      email: '11c.student@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Analytics Student',
      role: 'student',
    });
    const tok = jwt.sign({ id: student._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

    // Record same event twice -> deduplicated cleanly
    const first = await recordProductEvent({
      userId: student._id,
      eventType: 'note_viewed',
      module: 'notes',
      targetId: 'note_abc',
    });
    const second = await recordProductEvent({
      userId: student._id,
      eventType: 'note_viewed',
      module: 'notes',
      targetId: 'note_abc',
    });
    expect(first.recorded).toBe(true);
    expect(second.recorded).toBe(false);
    expect(second.reason).toBe('deduplicated');

    // Opt out via privacy settings API
    const optOut = await request(app)
      .put('/api/users/me/privacy')
      .set('Authorization', `Bearer ${tok}`)
      .send({ allowProductAnalytics: false });
    expect(optOut.statusCode).toBe(200);
    expect(optOut.body.privacySettings.allowProductAnalytics).toBe(false);

    const optedOutAttempt = await recordProductEvent({
      userId: student._id,
      eventType: 'ai_assistant_used',
      module: 'ai_assistant',
      dedupeKey: `optout_${Date.now()}`,
    });
    expect(optedOutAttempt.recorded).toBe(false);
    expect(optedOutAttempt.reason).toBe('opted_out');

    const countForStudent = await ProductEvent.countDocuments({ userId: student._id });
    expect(countForStudent).toBe(1);
  });

  test('11E: Multi-college isolation prevents College Admin A from viewing College B users, configs, or analytics', async () => {
    const app = buildApp();
    const instA = await Institution.create({
      name: 'Alpha Institute of Technology',
      domain: 'alpha-edu.test',
      seatLimit: 200,
      billingContact: 'admin@alpha-edu.test',
      status: 'active',
    });
    const instB = await Institution.create({
      name: 'Beta College of Engineering',
      domain: 'beta-edu.test',
      seatLimit: 200,
      billingContact: 'admin@beta-edu.test',
      status: 'active',
    });

    const collegeAdminA = await User.create({
      email: '11e.admin.a@alpha-edu.test',
      password: 'StrongPassword#123',
      full_name: 'College Admin A',
      role: 'admin',
      governanceRole: 'college_admin',
      institutionId: instA._id,
    });
    const studentA = await User.create({
      email: '11e.student.a@alpha-edu.test',
      password: 'StrongPassword#123',
      full_name: 'Alpha Student',
      role: 'student',
      institutionId: instA._id,
    });
    const studentB = await User.create({
      email: '11e.student.b@beta-edu.test',
      password: 'StrongPassword#123',
      full_name: 'Beta Student',
      role: 'student',
      institutionId: instB._id,
    });

    const adminAToken = jwt.sign({ id: collegeAdminA._id.toString(), role: 'admin' }, getJwtSecret(), { expiresIn: '1h' });

    // User list for Admin A only contains Alpha College accounts
    const listRes = await request(app)
      .get('/api/admin/governance/users')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(listRes.statusCode).toBe(200);
    const listedIds = (listRes.body.users || []).map((u) => u._id);
    expect(listedIds).toContain(studentA._id.toString());
    expect(listedIds).not.toContain(studentB._id.toString());

    // Direct access to Student B returns 403
    const detailB = await request(app)
      .get(`/api/admin/governance/users/${studentB._id}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(detailB.statusCode).toBe(403);

    // Cross-college institutional config or analytics returns 403
    const cfgB = await request(app)
      .get(`/api/admin/governance/institution?institutionId=${instB._id}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(cfgB.statusCode).toBe(403);

    const analyticsB = await request(app)
      .get(`/api/admin/governance/product-analytics?institutionId=${instB._id}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(analyticsB.statusCode).toBe(403);

    // Scoped own-institution analytics succeeds with real Alpha College metrics
    const analyticsA = await request(app)
      .get('/api/admin/governance/product-analytics?days=30')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(analyticsA.statusCode).toBe(200);
    expect(analyticsA.body.engagement.totalRegistered).toBe(2);
    expect(analyticsA.body.pilotHealth.expansionRecommendation).toBeTruthy();

    const directScoped = await computeProductEngagementMetrics({ days: 30, institutionId: instA._id });
    expect(directScoped.engagement.totalRegistered).toBe(2);
  });

  test('11D: /api/dashboard/recommendations returns authorized next actions and public communities cleanly', async () => {
    const app = buildApp();
    const user = await User.create({
      email: '11d.student@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Activation Student',
      role: 'student',
      hasCompletedOnboarding: false,
    });
    await Community.create({
      name: '11D Systems Study Circle',
      slug: '11d-systems-circle',
      description: 'Public systems prep',
      category: 'Academic',
      visibility: 'public',
      owner: user._id,
    });
    const tok = jwt.sign({ id: user._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

    const res = await request(app)
      .get('/api/dashboard/recommendations')
      .set('Authorization', `Bearer ${tok}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.nextActions.some((a) => a.id === 'complete_onboarding')).toBe(true);
    expect(res.body.recommendedCommunities.some((c) => c.slug === '11d-systems-circle')).toBe(true);
  });
});
