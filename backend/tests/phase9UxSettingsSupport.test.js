const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_phase9_jwt_secret_1234567890abcdef';
process.env.JWT_REFRESH_SECRET = 'test_phase9_refresh_secret_1234567890';
process.env.SESSION_SECRET = 'test_phase9_session_secret_1234567890';
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const User = require('../models/User');
const UserSession = require('../models/UserSession');
const Notification = require('../models/Notification');
const NotificationPreference = require('../models/NotificationPreference');
const AuthEvent = require('../models/AuthEvent');
const SupportTicket = require('../models/SupportTicket');
const HelpArticle = require('../models/HelpArticle');
const { GovernanceAuditLog } = require('../models/GovernanceAuditLog');

const authRoutes = require('../routes/auth');
const usersRoutes = require('../routes/users');
const settingsRoutes = require('../routes/settings');
const searchRoutes = require('../routes/search');
const supportRoutes = require('../routes/support');
const productFeedbackRoutes = require('../routes/productFeedback');
const adminGovernanceRoutes = require('../routes/adminGovernance');
const notificationService = require('../services/notificationService');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let studentA;
let studentB;
let modAdmin;
let tokenA;
let tokenB;
let tokenMod;

function signSessionToken(user, sid) {
  return jwt.sign({ id: user._id.toString(), role: user.role, sid }, getJwtSecret(), { expiresIn: '1h' });
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.set('io', { to: () => ({ emit: () => {} }) });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/support', supportRoutes);
  app.use('/api/product-feedback', productFeedbackRoutes);
  app.use('/api/admin/governance', adminGovernanceRoutes);

  const hashedTestPassword = await bcrypt.hash('Password!123', 10);

  studentA = await User.create({
    email: 'phase9_a@studenthub.test',
    password: hashedTestPassword,
    username: 'phase9_student_a',
    full_name: 'Alice Student',
    university: 'State Tech',
    department: 'Computer Science',
    role: 'student',
    isEmailVerified: true,
    institutionVerified: false,
  });

  studentB = await User.create({
    email: 'phase9_b@studenthub.test',
    password: hashedTestPassword,
    username: 'phase9_student_b',
    full_name: 'Bob Private',
    university: 'State Tech',
    department: 'Computer Science',
    role: 'student',
    privacySettings: {
      profileVisibility: 'private',
      searchable: false,
      showDepartmentYear: false,
      showConnections: false,
      showActivity: false,
      showOnlineStatus: false,
      showContactInfo: false,
      showLearningProgress: false,
      showSharedResources: false,
      showCommunityMemberships: false,
      showSkillsProfile: false,
      allowMessagesFrom: 'none',
    },
  });

  modAdmin = await User.create({
    email: 'phase9_mod@studenthub.test',
    password: 'Password!123',
    username: 'phase9_mod',
    full_name: 'Support Moderator',
    role: 'admin',
    adminRole: 'moderator',
    governanceRole: 'content_moderator',
  });

  tokenA = signSessionToken(studentA, 'sid_a_initial');
  tokenB = signSessionToken(studentB, 'sid_b_initial');
  tokenMod = signSessionToken(modAdmin, 'sid_mod_initial');
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 9: Onboarding, Preferences, Privacy, Sessions, Support & Lifecycle', () => {
  test('saves and resumes 7-stage onboarding without auto-verifying institution', async () => {
    const putRes = await request(app)
      .put('/api/users/me/onboarding')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        hasCompletedOnboarding: false,
        onboardingProgress: {
          currentStep: 4,
          completedSteps: ['welcome', 'basic_profile', 'academic_info'],
          skippedSteps: [],
        },
        profileUpdates: {
          academicYear: '3rd Year',
          semester: 'Sem 5',
          section: 'A',
          institutionVerified: true, // Attempted privilege escalation must be ignored
        },
      });

    expect(putRes.status).toBe(200);
    const getRes = await request(app)
      .get('/api/users/me/onboarding')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.hasCompletedOnboarding).toBe(false);
    expect(getRes.body.onboardingProgress.currentStep).toBe(4);
    expect(getRes.body.profile.academicYear).toBe('3rd Year');
    expect(getRes.body.profile.semester).toBe('Sem 5');

    const freshA = await User.findById(studentA._id).lean();
    expect(freshA.institutionVerified).toBe(false);
  });

  test('saves dashboard preferences, UX preferences, and restores dashboard defaults', async () => {
    const updDash = await request(app)
      .put('/api/users/me/dashboard-preferences')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        layout: 'compact',
        widgetVisibility: { aiQuickWidget: false, supportUpdates: true },
        quickShortcuts: ['learning', 'support'],
        preferredSubjects: ['Algorithms', 'Distributed Systems'],
      });
    expect(updDash.status).toBe(200);
    expect(updDash.body.dashboardPreferences.layout).toBe('compact');
    expect(updDash.body.dashboardPreferences.widgetVisibility.aiQuickWidget).toBe(false);

    const resetRes = await request(app)
      .post('/api/users/me/dashboard-preferences/reset')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.dashboardPreferences.layout).toBe('balanced');
    expect(resetRes.body.dashboardPreferences.widgetVisibility.aiQuickWidget).toBe(true);

    const uxRes = await request(app)
      .put('/api/users/me/preferences')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ theme: 'dark', reducedMotion: 'reduce', fontSize: 'large', highContrast: true });
    expect(uxRes.status).toBe(200);
    expect(uxRes.body.userPreferences.theme).toBe('dark');
    expect(uxRes.body.userPreferences.reducedMotion).toBe('reduce');
    expect(uxRes.body.userPreferences.highContrast).toBe(true);
  });

  test('enforces privacy & unsearchable profile controls across discover, users/search, api/search, and profile view', async () => {
    const discoverRes = await request(app)
      .get('/api/users/discover?q=Bob Private')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(discoverRes.status).toBe(200);
    const discoverIds = (discoverRes.body.users || []).map((u) => String(u._id));
    expect(discoverIds).not.toContain(String(studentB._id));

    const userSearchRes = await request(app)
      .get('/api/users/search?q=phase9_student_b')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(userSearchRes.status).toBe(200);
    expect((userSearchRes.body.users || []).map((u) => String(u._id))).not.toContain(String(studentB._id));

    const globalSearchRes = await request(app)
      .get('/api/search?q=Bob Private&type=people')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(globalSearchRes.status).toBe(200);
    expect((globalSearchRes.body.results?.people || []).map((u) => String(u._id))).not.toContain(String(studentB._id));

    const profileRes = await request(app)
      .get(`/api/users/${studentB._id}/profile`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.department).toBeUndefined();
    expect(profileRes.body.email).toBeUndefined();
    expect(profileRes.body.canMessage).toBe(false);
  });

  test('updates notification channels, digest frequency, quiet hours, phase8, and suppresses in-app when muted (except importantSecurityAlert)', async () => {
    const saveRes = await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        preferences: {
          channels: { in_app: false, email: true },
          frequency: 'daily_digest',
          quiet_hours: { enabled: true, start_time: '23:00', end_time: '07:00' },
          toggles: { phase8: { official_announcements: true, support_ticket_updates: true } },
        },
      });
    expect(saveRes.status).toBe(200);

    const prefDoc = await NotificationPreference.findOne({ user_id: studentA._id }).lean();
    expect(prefDoc.channels.in_app).toBe(false);
    expect(prefDoc.frequency).toBe('daily_digest');
    expect(prefDoc.quiet_hours.start_time).toBe('23:00');

    const mutedResult = await notificationService.createNotification({
      userId: studentA._id,
      actorId: modAdmin._id,
      type: 'announcement',
      title: 'General Campus Notice',
      message: 'Should be suppressed in-app because in_app=false',
    });
    expect(mutedResult).toBeNull();

    const secResult = await notificationService.createNotification({
      userId: studentA._id,
      actorId: modAdmin._id,
      type: 'account_security_alert',
      title: 'Security Alert',
      message: 'Session revoked',
      importantSecurityAlert: true,
    });
    expect(secResult).toBeTruthy();

    // Restore in-app for remaining tests
    await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ preferences: { channels: { in_app: true, email: true }, frequency: 'instant' } });
  });

  test('tracks real active sessions, revokes another session, and rejects revoked JWTs', async () => {
    const login1 = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'Mozilla/5.0 Chrome/120.0 Windows')
      .send({ email: 'phase9_a@studenthub.test', password: 'Password!123' });
    expect(login1.status).toBe(200);
    const tok1 = login1.body.token;

    const login2 = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'Mozilla/5.0 Firefox/121.0 Linux')
      .send({ email: 'phase9_a@studenthub.test', password: 'Password!123' });
    expect(login2.status).toBe(200);
    const tok2 = login2.body.token;

    const overview = await request(app)
      .get('/api/settings/security-overview')
      .set('Authorization', `Bearer ${tok1}`);
    expect(overview.status).toBe(200);
    expect(overview.body.sessions.length).toBeGreaterThanOrEqual(2);
    expect(overview.body.recentActivity.length).toBeGreaterThanOrEqual(1);
    const otherSession = overview.body.sessions.find((s) => !s.isCurrent);
    expect(otherSession).toBeTruthy();

    const revokeRes = await request(app)
      .post(`/api/settings/sessions/${otherSession.sessionId}/revoke`)
      .set('Authorization', `Bearer ${tok1}`);
    expect(revokeRes.status).toBe(200);

    // Revoked tok2 must immediately fail authMiddleware even if JWT signature is unexpired
    const blockedRes = await request(app)
      .get('/api/users/me/preferences')
      .set('Authorization', `Bearer ${tok2}`);
    expect(blockedRes.status).toBe(401);
  });

  test('Help Center articles search/vote, Support Ticket private isolation, staff workflow, reopen, and Product Feedback isolation', async () => {
    const helpRes = await request(app).get('/api/support/help-articles?q=onboarding');
    expect(helpRes.status).toBe(200);
    expect(helpRes.body.articles.length).toBeGreaterThanOrEqual(1);
    const firstSlug = helpRes.body.articles[0].slug;

    const voteRes = await request(app)
      .post(`/api/support/help-articles/${firstSlug}/feedback`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ helpful: true });
    expect(voteRes.status).toBe(200);
    expect(voteRes.body.helpfulCount).toBeGreaterThanOrEqual(1);

    const createTicket = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        subject: 'Calendar reminder mismatch',
        category: 'technical_issue',
        priority: 'high',
        description: 'Reminders show UTC time on my dashboard card.',
        attachments: [{ label: 'Bad JS link', url: 'javascript:alert(1)' }, { label: 'Doc', url: 'https://example.com/screen.png' }],
      });
    expect(createTicket.status).toBe(201);
    const ticketId = createTicket.body.ticket._id;
    expect(createTicket.body.ticket.attachments.length).toBe(1); // javascript: URI stripped

    // Student B cannot read Student A's support ticket
    const forbiddenTicket = await request(app)
      .get(`/api/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenTicket.status).toBe(403);

    // Moderator can resolve and reply via governance
    const staffUpdate = await request(app)
      .patch(`/api/admin/governance/support-tickets/${ticketId}`)
      .set('Authorization', `Bearer ${tokenMod}`)
      .send({ status: 'resolved', replyMessage: 'Fixed in timezone sync update.' });
    expect(staffUpdate.status).toBe(200);
    expect(staffUpdate.body.ticket.status).toBe('resolved');

    // Student can reopen resolved ticket
    const reopen = await request(app)
      .post(`/api/support/tickets/${ticketId}/reopen`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ reason: 'Still seeing offset on mobile' });
    expect(reopen.status).toBe(200);
    expect(reopen.body.ticket.status).toBe('open');

    // Product feedback is private per student and manageable by moderators
    const fbCreate = await request(app)
      .post('/api/product-feedback')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        category: 'ui_feedback',
        title: 'Love compact dashboard density',
        description: 'Compact mode keeps schedule and deadlines side by side.',
        rating: 5,
      });
    expect(fbCreate.status).toBe(201);

    const fbMineB = await request(app)
      .get('/api/product-feedback/mine')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(fbMineB.status).toBe(200);
    expect((fbMineB.body.feedback || []).length).toBe(0);

    const fbAdmin = await request(app)
      .patch(`/api/admin/governance/feedback/${fbCreate.body.feedback._id}`)
      .set('Authorization', `Bearer ${tokenMod}`)
      .send({ status: 'planned', adminNote: 'Scheduled for next polish sprint' });
    expect(fbAdmin.status).toBe(200);
    expect(fbAdmin.body.feedback.status).toBe('planned');

    const auditCount = await GovernanceAuditLog.countDocuments({ targetType: { $in: ['support_ticket', 'product_feedback'] } });
    expect(auditCount).toBeGreaterThanOrEqual(2);
  });

  test('supports account deactivation with reactivation and re-authenticated account deletion with anonymization', async () => {
    const hashedLifecyclePw = await bcrypt.hash('Password!123', 10);
    const tempUser = await User.create({
      email: 'phase9_lifecycle@studenthub.test',
      password: hashedLifecyclePw,
      username: 'phase9_lifecycle',
      full_name: 'Lifecycle Tester',
      role: 'student',
    });
    const loginTemp = await request(app)
      .post('/api/auth/login')
      .send({ email: 'phase9_lifecycle@studenthub.test', password: 'Password!123' });
    const tempTok = loginTemp.body.token;

    // Deactivate with wrong password must fail
    const badDeact = await request(app)
      .post('/api/settings/deactivate-account')
      .set('Authorization', `Bearer ${tempTok}`)
      .send({ confirmText: 'DEACTIVATE', currentPassword: 'WrongPassword!' });
    expect(badDeact.status).toBe(400);

    const goodDeact = await request(app)
      .post('/api/settings/deactivate-account')
      .set('Authorization', `Bearer ${tempTok}`)
      .send({ confirmText: 'DEACTIVATE', currentPassword: 'Password!123', reason: 'Summer break' });
    expect(goodDeact.status).toBe(200);

    // Login without reactivate returns 403 needsReactivation
    const blockedLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'phase9_lifecycle@studenthub.test', password: 'Password!123' });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.needsReactivation).toBe(true);

    // Login with reactivate: true succeeds
    const reactLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'phase9_lifecycle@studenthub.test', password: 'Password!123', reactivate: true });
    expect(reactLogin.status).toBe(200);
    const activeTok = reactLogin.body.token;

    // Delete with wrong password fails
    const badDel = await request(app)
      .post('/api/settings/delete-account')
      .set('Authorization', `Bearer ${activeTok}`)
      .send({ email: 'phase9_lifecycle@studenthub.test', currentPassword: 'WrongPassword!' });
    expect(badDel.status).toBe(400);

    // Delete with correct password anonymizes user & revokes sessions
    const goodDel = await request(app)
      .post('/api/settings/delete-account')
      .set('Authorization', `Bearer ${activeTok}`)
      .send({ email: 'phase9_lifecycle@studenthub.test', currentPassword: 'Password!123' });
    expect(goodDel.status).toBe(200);

    const deletedDoc = await User.findById(tempUser._id).lean();
    expect(deletedDoc.deletedAt).toBeTruthy();
    expect(deletedDoc.username).toMatch(/^DeletedUser_/);
    expect(deletedDoc.email).toMatch(/@deleted\.local$/);

    const activeSessions = await UserSession.countDocuments({ userId: tempUser._id, isRevoked: false });
    expect(activeSessions).toBe(0);
    const lifecycleEvents = await AuthEvent.countDocuments({
      userId: tempUser._id,
      eventType: { $in: ['account_deactivated', 'account_reactivated'] },
    });
    expect(lifecycleEvents).toBeGreaterThanOrEqual(2);
  });

  test('Phase 9A: validates profile/onboarding inputs, deduplicates tags, computes completion, and reuses tags in discovery', async () => {
    const badOnboarding = await request(app)
      .put('/api/users/me/onboarding')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        profileUpdates: {
          full_name: 'A',
          username: 'bad name!',
          graduation_year: 1900,
          avatar_url: 'javascript:alert(1)',
        },
      });
    expect(badOnboarding.status).toBe(400);
    expect(badOnboarding.body.errors.length).toBeGreaterThanOrEqual(3);

    const badProfile = await request(app)
      .put('/api/users/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ username: 'x' });
    expect(badProfile.status).toBe(400);

    const dedupRes = await request(app)
      .put('/api/users/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        batch: '2023-2027',
        skills: ['TypeScript', 'typescript', 'React'],
        nonTechnicalSkills: ['Leadership', 'leadership', 'Technical Writing'],
        preferredTechnologies: ['Docker', 'DOCKER', 'GraphQL'],
        careerInterests: ['Backend Engineering', 'backend engineering'],
        domainsOfInterest: ['FinTech', 'FINTECH'],
        careerGoal: { targetRole: 'Full-Stack Engineer' },
      });
    expect(dedupRes.status).toBe(200);
    expect(dedupRes.body.user.skills.map((s) => s.skillName)).toEqual(['TypeScript', 'React']);
    expect(dedupRes.body.user.nonTechnicalSkills).toEqual(['Leadership', 'Technical Writing']);
    expect(dedupRes.body.user.preferredTechnologies).toEqual(['Docker', 'GraphQL']);
    expect(dedupRes.body.user.careerInterests).toEqual(['Backend Engineering']);
    expect(dedupRes.body.user.domainsOfInterest).toEqual(['FinTech']);
    expect(dedupRes.body.user.batch).toBe('2023-2027');

    // Optional fields missing (bio/avatar empty) must still allow 100% core completion when core sections filled
    const compRes = await request(app)
      .get('/api/users/me/completion')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(compRes.status).toBe(200);
    expect(compRes.body.completion.percentage).toBe(100);
    expect(compRes.body.institutionVerified).toBe(false);

    // Discovery reuses preferredTechnologies / domainsOfInterest
    const discByTech = await request(app)
      .get('/api/users/discover?q=GraphQL')
      .set('Authorization', `Bearer ${tokenMod}`);
    expect(discByTech.status).toBe(200);
    expect((discByTech.body.users || []).some((u) => String(u._id) === String(studentA._id))).toBe(true);
  });

  test('Phase 9B: enforces password strength, revokes other sessions on password change, protects restricted fields, and prevents OAuth lockout', async () => {
    // Attempt privilege escalation on PUT /api/users/me
    const privEsc = await request(app)
      .put('/api/users/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ role: 'admin', adminRole: 'super', institutionVerified: true, location: 'Hyderabad' });
    expect(privEsc.status).toBe(200);
    const freshA = await User.findById(studentA._id).lean();
    expect(freshA.role).toBe('student');
    expect(freshA.adminRole).toBeNull();
    expect(freshA.institutionVerified).toBe(false);

    // Log in two sessions for studentA
    const s1 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'phase9_a@studenthub.test', password: 'Password!123' });
    const s2 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'phase9_a@studenthub.test', password: 'Password!123' });
    expect(s1.status).toBe(200);
    expect(s2.status).toBe(200);

    // Weak password rejected
    const weakPw = await request(app)
      .post('/api/settings/change-password')
      .set('Authorization', `Bearer ${s1.body.token}`)
      .send({ currentPassword: 'Password!123', newPassword: 'onlyletters' });
    expect(weakPw.status).toBe(400);

    // Wrong current password rejected
    const wrongCur = await request(app)
      .post('/api/settings/change-password')
      .set('Authorization', `Bearer ${s1.body.token}`)
      .send({ currentPassword: 'Wrong!123', newPassword: 'NewPassword!456' });
    expect(wrongCur.status).toBe(400);

    // Valid password change revokes s2 immediately while s1 remains active
    const okPw = await request(app)
      .post('/api/settings/change-password')
      .set('Authorization', `Bearer ${s1.body.token}`)
      .send({ currentPassword: 'Password!123', newPassword: 'NewPassword!456' });
    expect(okPw.status).toBe(200);

    const s2Check = await request(app)
      .get('/api/users/me/preferences')
      .set('Authorization', `Bearer ${s2.body.token}`);
    expect(s2Check.status).toBe(401);

    const s1Check = await request(app)
      .get('/api/users/me/preferences')
      .set('Authorization', `Bearer ${s1.body.token}`);
    expect(s1Check.status).toBe(200);

    // Verify OAuth unlink lockout protection for social-only account
    const oauthUser = await User.create({
      email: 'phase9_oauth@studenthub.test',
      username: 'phase9_oauth_user',
      full_name: 'OAuth Only',
      authProvider: 'google',
      googleId: 'google_12345',
      role: 'student',
    });
    const oauthTok = signSessionToken(oauthUser, 'sid_oauth_1');

    const soleUnlink = await request(app)
      .post('/api/settings/providers/google/unlink')
      .set('Authorization', `Bearer ${oauthTok}`)
      .send({});
    expect(soleUnlink.status).toBe(400);

    // Link a second provider (github) then unlink google succeeds cleanly
    await User.updateOne({ _id: oauthUser._id }, { $set: { githubId: 'github_678' } });
    const allowedUnlink = await request(app)
      .post('/api/settings/providers/google/unlink')
      .set('Authorization', `Bearer ${oauthTok}`)
      .send({});
    expect(allowedUnlink.status).toBe(200);
    expect(allowedUnlink.body.connectedProviders.google).toBe(false);
    expect(allowedUnlink.body.connectedProviders.github).toBe(true);
  });

  test('Phase 9C: enforces widget allowlists, timezone validation, quiet hours timezone, email channel & daily digest rules', async () => {
    // Unauthorized/unknown widgets are stripped by allowlist
    const dashAllow = await request(app)
      .put('/api/users/me/dashboard-preferences')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        layout: 'focus',
        widgetVisibility: { adminAuditPanel: true, statsOverview: false },
        widgetOrder: ['careerSummary', 'hackWidget', 'learningSummary'],
        quickShortcuts: ['learning', 'adminRoot'],
      });
    expect(dashAllow.status).toBe(200);
    expect(dashAllow.body.dashboardPreferences.widgetVisibility.adminAuditPanel).toBeUndefined();
    expect(dashAllow.body.dashboardPreferences.widgetVisibility.statsOverview).toBe(false);
    expect(dashAllow.body.dashboardPreferences.widgetOrder).not.toContain('hackWidget');
    expect(dashAllow.body.dashboardPreferences.quickShortcuts).toEqual(['learning']);

    // Invalid IANA timezone rejected with 400
    const badTz = await request(app)
      .put('/api/users/me/preferences')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ timezone: 'Mars/Olympus_Mons' });
    expect(badTz.status).toBe(400);

    // Invalid quiet hours time format rejected with 400
    const badQh = await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ preferences: { quiet_hours: { enabled: true, start_time: '25:99', end_time: '07:00' } } });
    expect(badQh.status).toBe(400);

    // Valid all-day quiet hours in Asia/Kolkata suppresses real-time non-security notification but allows critical security alert
    const qhSave = await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        preferences: {
          channels: { in_app: true, email: false },
          frequency: 'daily_digest',
          quiet_hours: { enabled: true, start_time: '00:00', end_time: '23:59', timezone: 'Asia/Kolkata' },
          toggles: { phase8: { official_announcements: false } },
        },
      });
    expect(qhSave.status).toBe(200);

    // Disabled category does not create notification
    const suppressedCat = await notificationService.createNotification({
      userId: studentA._id,
      actorId: modAdmin._id,
      type: 'platform_announcement',
      title: 'Campus Event Notice',
      message: 'Blocked because official_announcements=false',
    });
    expect(suppressedCat).toBeNull();

    // Enabled non-security notification honors daily_digest + suppressedDuringQuietHours + skips email when channels.email=false
    const quietedNotif = await notificationService.createNotification({
      userId: studentA._id,
      actorId: modAdmin._id,
      type: 'alumni_connection_request',
      title: 'Alumni Connect',
      message: 'Should capture digest & quiet hours without email',
    });
    expect(quietedNotif).toBeTruthy();
    expect(quietedNotif.deliveryChannels).not.toContain('email');
    expect(quietedNotif.metadata.deliveryCadence).toBe('daily_digest');
    expect(quietedNotif.metadata.suppressedDuringQuietHours).toBe(true);

    // Critical security alert bypasses quiet hours suppression
    const secNotif = await notificationService.createNotification({
      userId: studentA._id,
      actorId: modAdmin._id,
      type: 'account_security_alert',
      title: 'Critical Security Alert',
      message: 'Password updated',
      importantSecurityAlert: true,
    });
    expect(secNotif).toBeTruthy();
    expect(secNotif.metadata?.suppressedDuringQuietHours).toBeUndefined();
  });

  test('Phase 9D: Help Center draft isolation, support evidence uploads, duplicate/auth controls, private internal notes, escalation & staff RBAC', async () => {
    const hashedPw = await bcrypt.hash('Password!123', 10);
    const supportAgent = await User.create({
      email: 'phase9d_agent@studenthub.test',
      password: hashedPw,
      username: 'phase9d_agent',
      full_name: 'Support Specialist',
      role: 'user',
      governanceRole: 'support_staff',
      isVerified: true,
    });
    const eventMgr = await User.create({
      email: 'phase9d_evmgr@studenthub.test',
      password: hashedPw,
      username: 'phase9d_evmgr',
      full_name: 'Event Coordinator',
      role: 'user',
      governanceRole: 'event_manager',
      isVerified: true,
    });

    const tokenAgent = signSessionToken(supportAgent, 'sid_9d_agent');
    const tokenEvMgr = signSessionToken(eventMgr, 'sid_9d_evmgr');

    // 1. Help Center: 10 categories & draft article isolation
    const catList = await request(app).get('/api/support/help-articles');
    expect(catList.status).toBe(200);
    expect(catList.body.categories.length).toBe(10);

    // Non-support role rejected on admin help article management
    const deniedArt = await request(app)
      .post('/api/admin/governance/help-articles')
      .set('Authorization', `Bearer ${tokenEvMgr}`)
      .send({ title: 'Unauthorized Guide', category: 'technical_issues', summary: 'Should fail' });
    expect(deniedArt.status).toBe(403);

    // Support staff creates draft article -> NOT publicly exposed
    const createDraft = await request(app)
      .post('/api/admin/governance/help-articles')
      .set('Authorization', `Bearer ${tokenAgent}`)
      .send({
        title: 'Internal Draft Troubleshooting Note',
        category: 'technical_issues',
        summary: 'Draft summary hidden from students',
        body: 'Draft body only visible to staff',
        status: 'draft',
      });
    expect(createDraft.status).toBe(201);
    const draftSlug = createDraft.body.article.slug;

    const publicSearchDraft = await request(app).get('/api/support/help-articles?q=Internal Draft Troubleshooting');
    expect(publicSearchDraft.status).toBe(200);
    expect(publicSearchDraft.body.articles.some((a) => a.slug === draftSlug)).toBe(false);

    const publicDetailDraft = await request(app).get(`/api/support/help-articles/${draftSlug}`);
    expect(publicDetailDraft.status).toBe(404);

    // Publish draft -> becomes publicly searchable and readable
    const pubArt = await request(app)
      .patch(`/api/admin/governance/help-articles/${createDraft.body.article._id}`)
      .set('Authorization', `Bearer ${tokenAgent}`)
      .send({ status: 'published' });
    expect(pubArt.status).toBe(200);

    const publicDetailNow = await request(app).get(`/api/support/help-articles/${draftSlug}`);
    expect(publicDetailNow.status).toBe(200);
    expect(publicDetailNow.body.article.title).toBe('Internal Draft Troubleshooting Note');

    // Clean up test article
    const delArt = await request(app)
      .delete(`/api/admin/governance/help-articles/${createDraft.body.article._id}`)
      .set('Authorization', `Bearer ${tokenAgent}`);
    expect(delArt.status).toBe(200);

    // 2. Spoofed userId on ticket submission & short validation & duplicate prevention
    const spoofedRes = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        userId: studentB._id.toString(),
        subject: 'Spoofed user ticket attempt',
        description: 'Should be blocked with 403 immediately.',
      });
    expect(spoofedRes.status).toBe(403);

    const shortRes = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ subject: 'Hi', description: 'Short' });
    expect(shortRes.status).toBe(400);

    // 3. Secure evidence attachment upload (PNG magic bytes pass; spoofed binary fails)
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const uploadOk = await request(app)
      .post('/api/support/attachments')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', pngBytes, 'screenshot.png');
    expect(uploadOk.status).toBe(201);
    const uploadedDocId = uploadOk.body.attachment.docId;
    expect(uploadedDocId).toBeTruthy();

    const fakeExeAsPng = Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]); // MZ header with NUL
    const uploadBad = await request(app)
      .post('/api/support/attachments')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', fakeExeAsPng, 'malicious.png');
    expect(uploadBad.status).toBe(400);

    // Student B cannot attach Student A's docId
    const hijackAtt = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        subject: 'Hijack attachment test',
        description: 'Attempting to attach someone else upload docId.',
        attachments: [{ docId: uploadedDocId, label: 'Stolen', url: '/x' }],
      });
    expect(hijackAtt.status).toBe(403);

    // Student A submits valid ticket with uploaded evidence
    const tkCreate = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        subject: 'Phase 9D Classroom screen-share error',
        category: 'virtual_classrooms',
        priority: 'high',
        description: 'Screen share button shows permission error after joining lobby.',
        attachments: [uploadOk.body.attachment],
      });
    expect(tkCreate.status).toBe(201);
    const ticketId = tkCreate.body.ticket._id;

    // Duplicate ticket submission within 10 minutes blocked (409)
    const dupCreate = await request(app)
      .post('/api/support/tickets')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        subject: 'Phase 9D Classroom screen-share error',
        category: 'virtual_classrooms',
        description: 'Screen share button shows permission error again.',
      });
    expect(dupCreate.status).toBe(409);

    // Attachment download isolation: Student A & support_staff allowed; Student B forbidden
    const dlA = await request(app)
      .get(`/api/support/attachments/${uploadedDocId}/download`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(dlA.status).toBe(200);
    const dlAgent = await request(app)
      .get(`/api/support/attachments/${uploadedDocId}/download`)
      .set('Authorization', `Bearer ${tokenAgent}`);
    expect(dlAgent.status).toBe(200);
    const dlB = await request(app)
      .get(`/api/support/attachments/${uploadedDocId}/download`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(dlB.status).toBe(403);

    // 4. Support Staff RBAC + Private Internal Notes + Assignment + Escalation + Reply + Closed lifecycle
    const deniedQueue = await request(app)
      .get('/api/admin/governance/support-tickets')
      .set('Authorization', `Bearer ${tokenEvMgr}`);
    expect(deniedQueue.status).toBe(403);

    // Clear prior notifications for studentA and supportAgent to verify exact Phase 9D notification dispatch
    await Notification.deleteMany({ userId: { $in: [studentA._id, supportAgent._id] } });

    // Agent adds private internal note + assigns to self (MUST NOT leak or notify student!)
    const noteRes = await request(app)
      .patch(`/api/admin/governance/support-tickets/${ticketId}`)
      .set('Authorization', `Bearer ${tokenAgent}`)
      .send({
        assignedTo: supportAgent._id.toString(),
        internalNote: 'Confirmed WebRTC permissions bug on Safari 17; keep internal.',
      });
    expect(noteRes.status).toBe(200);
    expect(noteRes.body.ticket.internalNotes.length).toBe(1);

    const studentNotifAfterInternal = await Notification.countDocuments({
      userId: studentA._id,
      type: 'support_ticket_updated',
    });
    expect(studentNotifAfterInternal).toBe(0);

    // Student fetches ticket detail -> internalNotes is stripped!
    const studentDetail = await request(app)
      .get(`/api/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(studentDetail.status).toBe(200);
    expect(studentDetail.body.ticket.internalNotes).toBeUndefined();
    expect(studentDetail.body.ticket.escalationReason).toBeUndefined();

    // Agent escalates and replies publicly
    const escalateRes = await request(app)
      .patch(`/api/admin/governance/support-tickets/${ticketId}`)
      .set('Authorization', `Bearer ${tokenAgent}`)
      .send({
        escalate: true,
        escalationReason: 'Requires media server ICE configuration check',
        replyMessage: 'We have escalated your classroom issue to engineering.',
      });
    expect(escalateRes.status).toBe(200);
    expect(escalateRes.body.ticket.escalated).toBe(true);
    expect(escalateRes.body.ticket.priority).toBe('urgent');
    expect(escalateRes.body.ticket.status).toBe('in_progress');

    // Queue filter checks ('mine' & 'escalated')
    const mineQueue = await request(app)
      .get('/api/admin/governance/support-tickets?queue=mine')
      .set('Authorization', `Bearer ${tokenAgent}`);
    expect(mineQueue.status).toBe(200);
    expect(mineQueue.body.tickets.some((t) => String(t._id) === String(ticketId))).toBe(true);

    // Student replies -> triggers notification to assigned support agent
    await NotificationPreference.findOneAndUpdate(
      { user_id: supportAgent._id },
      { $set: { 'quiet_hours.enabled': false } },
      { upsert: true }
    );
    const studentReply = await request(app)
      .post(`/api/support/tickets/${ticketId}/replies`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'Happens on both Wi-Fi and mobile hotspot.' });
    expect(studentReply.status).toBe(201);
    expect(studentReply.body.ticket.internalNotes).toBeUndefined();
    expect(studentReply.body.ticket.replies.length).toBe(2);

    const agentNotifs = await Notification.find({ userId: supportAgent._id, type: 'support_ticket_updated' }).lean();
    expect(agentNotifs.length).toBeGreaterThanOrEqual(1);

    // Agent closes ticket -> further reopening or transition out of closed is blocked
    const closeRes = await request(app)
      .patch(`/api/admin/governance/support-tickets/${ticketId}`)
      .set('Authorization', `Bearer ${tokenAgent}`)
      .send({ status: 'closed', resolutionSummary: 'Resolved ICE relay timeout.' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.ticket.status).toBe('closed');

    const badTransition = await request(app)
      .patch(`/api/admin/governance/support-tickets/${ticketId}`)
      .set('Authorization', `Bearer ${tokenAgent}`)
      .send({ status: 'open' });
    expect(badTransition.status).toBe(400);

    const closedReopen = await request(app)
      .post(`/api/support/tickets/${ticketId}/reopen`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ reason: 'Try reopening closed ticket' });
    expect(closedReopen.status).toBe(400);

    // Audit records exist for assign/internal_note/escalate/close/help_article
    const audits = await GovernanceAuditLog.find({
      actorId: supportAgent._id,
      action: { $in: ['support_ticket_escalated', 'support_ticket_closed', 'help_article_created', 'support_ticket_assigned', 'support_ticket_internal_note'] },
    }).lean();
    expect(audits.length).toBeGreaterThanOrEqual(4);

    // Cleanup disk test upload cleanly
    const cleanTicket = await SupportTicket.findById(ticketId).lean();
    expect(cleanTicket.attachments.length).toBe(1);
    await HelpArticle.deleteMany({ slug: draftSlug });
  });

  test('Phase 9E: Product feedback categories/modules, evidence attachments, ownership, duplicate handling, private internal notes, RBAC & real analytics', async () => {
    const hashedPw = await bcrypt.hash('Password!123', 10);
    const feedbackStaff = await User.create({
      email: 'phase9e_staff@studenthub.test',
      password: hashedPw,
      username: 'phase9e_staff',
      full_name: 'Feedback Coordinator',
      role: 'user',
      governanceRole: 'support_staff',
      isVerified: true,
    });
    const eventMgr = await User.create({
      email: 'phase9e_evmgr@studenthub.test',
      password: hashedPw,
      username: 'phase9e_evmgr',
      full_name: 'Event Coordinator 9E',
      role: 'user',
      governanceRole: 'event_manager',
      isVerified: true,
    });
    const tokenFbStaff = signSessionToken(feedbackStaff, 'sid_9e_staff');
    const tokenEvMgr = signSessionToken(eventMgr, 'sid_9e_evmgr');

    // 1. Validation & Spoofed userId blocked
    const spoofedFb = await request(app)
      .post('/api/product-feedback')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        userId: studentB._id.toString(),
        category: 'platform_experience',
        module: 'dashboard',
        title: 'Spoofed user feedback',
        description: 'Should fail immediately with 403.',
      });
    expect(spoofedFb.status).toBe(403);

    const badFb = await request(app)
      .post('/api/product-feedback')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ category: 'bug_report', title: 'No', description: 'Too short' });
    expect(badFb.status).toBe(400);

    // 2. Attachment upload & magic-byte validation
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const fbUploadOk = await request(app)
      .post('/api/product-feedback/attachments')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', pngBytes, 'ui-bug.png');
    expect(fbUploadOk.status).toBe(201);
    const docId = fbUploadOk.body.attachment.docId;

    const fakeExe = Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const fbUploadBad = await request(app)
      .post('/api/product-feedback/attachments')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', fakeExe, 'evil.png');
    expect(fbUploadBad.status).toBe(400);

    // Student B cannot steal Student A's docId
    const hijackFbAtt = await request(app)
      .post('/api/product-feedback')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        category: 'bug_report',
        module: 'learning_workspace',
        title: 'Hijacked attachment feedback',
        description: 'Trying to reuse someone else uploaded attachment docId.',
        attachments: [{ docId, label: 'Stolen', url: '/x' }],
      });
    expect(hijackFbAtt.status).toBe(403);

    // 3. Submit primary & duplicate-candidate feedback across platform_experience & bug_report
    const fb1Res = await request(app)
      .post('/api/product-feedback')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        category: 'platform_experience',
        module: 'virtual_classrooms',
        title: 'Whiteboard zoom smoothness on tablet',
        description: 'Pinch-to-zoom inside virtual classroom whiteboard stutters slightly.',
        rating: 4,
        pageContext: '/classroom/live',
        attachments: [fbUploadOk.body.attachment],
      });
    expect(fb1Res.status).toBe(201);
    expect(fb1Res.body.feedback.feedbackRef).toMatch(/^FB-\d{4}-/);
    expect(fb1Res.body.feedback.status).toBe('new');
    const fb1Id = fb1Res.body.feedback._id;

    const fb2Res = await request(app)
      .post('/api/product-feedback')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        category: 'bug_report',
        module: 'virtual_classrooms',
        title: 'Tablet zoom lags inside classroom board',
        description: 'Duplicate observation of whiteboard zoom stutter on iPad.',
        rating: 3,
      });
    expect(fb2Res.status).toBe(201);
    const fb2Id = fb2Res.body.feedback._id;

    // 4. Student isolation & attachment access control
    const forbiddenDetail = await request(app)
      .get(`/api/product-feedback/${fb1Id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenDetail.status).toBe(403);

    const dlA = await request(app)
      .get(`/api/product-feedback/attachments/${docId}/download`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(dlA.status).toBe(200);
    const dlStaff = await request(app)
      .get(`/api/product-feedback/attachments/${docId}/download`)
      .set('Authorization', `Bearer ${tokenFbStaff}`);
    expect(dlStaff.status).toBe(200);
    const dlB = await request(app)
      .get(`/api/product-feedback/attachments/${docId}/download`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(dlB.status).toBe(403);

    // 5. RBAC enforcement on Admin Feedback Queue & Analytics
    const deniedQueue = await request(app)
      .get('/api/admin/governance/feedback')
      .set('Authorization', `Bearer ${tokenEvMgr}`);
    expect(deniedQueue.status).toBe(403);

    const deniedAnalytics = await request(app)
      .get('/api/admin/governance/feedback/analytics')
      .set('Authorization', `Bearer ${tokenEvMgr}`);
    expect(deniedAnalytics.status).toBe(403);

    await Notification.deleteMany({ userId: { $in: [studentA._id, feedbackStaff._id] } });

    // Staff assigns & adds private internalNote -> MUST NOT expose to studentA or trigger notification
    const assignNoteRes = await request(app)
      .patch(`/api/admin/governance/feedback/${fb1Id}`)
      .set('Authorization', `Bearer ${tokenFbStaff}`)
      .send({
        assignedTo: feedbackStaff._id.toString(),
        priority: 'high',
        internalNote: 'Reproduced on iOS Safari canvas 2d layer; keep triage internal.',
      });
    expect(assignNoteRes.status).toBe(200);
    expect(assignNoteRes.body.feedback.internalNotes.length).toBe(1);

    const notifAfterInternal = await Notification.countDocuments({
      userId: studentA._id,
      type: 'product_feedback_updated',
    });
    expect(notifAfterInternal).toBe(0);

    const studentDetail = await request(app)
      .get(`/api/product-feedback/${fb1Id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(studentDetail.status).toBe(200);
    expect(studentDetail.body.feedback.internalNotes).toBeUndefined();

    // Student adds follow-up -> notifies assigned feedbackStaff
    await NotificationPreference.findOneAndUpdate(
      { user_id: feedbackStaff._id },
      { $set: { 'quiet_hours.enabled': false } },
      { upsert: true }
    );
    const fuRes = await request(app)
      .post(`/api/product-feedback/${fb1Id}/followups`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'Happens mainly when zoom exceeds 200%.' });
    expect(fuRes.status).toBe(201);
    expect(fuRes.body.feedback.followUps.length).toBe(1);

    const staffFbNotifs = await Notification.countDocuments({
      userId: feedbackStaff._id,
      type: 'product_feedback_updated',
    });
    expect(staffFbNotifs).toBeGreaterThanOrEqual(1);

    // Staff moves fb1 to planned with publicReply & marks fb2 as duplicate of fb1
    const pubReplyRes = await request(app)
      .patch(`/api/admin/governance/feedback/${fb1Id}`)
      .set('Authorization', `Bearer ${tokenFbStaff}`)
      .send({
        status: 'in_progress',
        adminNote: 'Canvas optimization is scheduled in the next classroom patch.',
        publicReply: 'Thanks! We have reproduced and started optimizing zoom frame pacing.',
      });
    expect(pubReplyRes.status).toBe(200);
    expect(pubReplyRes.body.feedback.statusHistory.length).toBeGreaterThanOrEqual(2);

    const dupMarkRes = await request(app)
      .patch(`/api/admin/governance/feedback/${fb2Id}`)
      .set('Authorization', `Bearer ${tokenFbStaff}`)
      .send({
        status: 'duplicate',
        duplicateOf: fb1Id,
      });
    expect(dupMarkRes.status).toBe(200);
    expect(dupMarkRes.body.feedback.status).toBe('duplicate');
    expect(String(dupMarkRes.body.feedback.duplicateOf._id)).toBe(String(fb1Id));

    // 6. Real Analytics checks: virtual_classrooms filter separates unique vs duplicate accurately
    const analyticsRes = await request(app)
      .get('/api/admin/governance/feedback/analytics?module=virtual_classrooms')
      .set('Authorization', `Bearer ${tokenFbStaff}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.totalSubmissions).toBeGreaterThanOrEqual(2);
    expect(analyticsRes.body.duplicateCount).toBeGreaterThanOrEqual(1);
    expect(analyticsRes.body.uniqueIssuesCount).toBe(
      analyticsRes.body.totalSubmissions - analyticsRes.body.duplicateCount
    );
    expect(analyticsRes.body.byModule.some((m) => m._id === 'virtual_classrooms')).toBe(true);
    expect(analyticsRes.body.trend.length).toBeGreaterThanOrEqual(1);

    const fbAudits = await GovernanceAuditLog.find({
      actorId: feedbackStaff._id,
      targetType: 'product_feedback',
    }).lean();
    expect(fbAudits.length).toBeGreaterThanOrEqual(3);
  });

  test('Phase 9F: Account deletion request with 14-day recovery cancellation, admin RBAC processing, anonymization & discover isolation', async () => {
    const hashedPw = await bcrypt.hash('Password!123', 10);
    const reqUser = await User.create({
      email: 'phase9f_req@studenthub.test',
      password: hashedPw,
      username: 'phase9f_req',
      full_name: 'Deletion Requester',
      role: 'student',
      department: 'CSE',
    });
    const platAdmin = await User.create({
      email: 'phase9f_admin@studenthub.test',
      password: hashedPw,
      username: 'phase9f_admin',
      full_name: 'Platform Admin 9F',
      role: 'user',
      governanceRole: 'platform_admin',
      isVerified: true,
    });

    const loginReq = await request(app)
      .post('/api/auth/login')
      .send({ email: 'phase9f_req@studenthub.test', password: 'Password!123' });
    expect(loginReq.status).toBe(200);
    const reqTok = loginReq.body.token;
    const adminTok = signSessionToken(platAdmin, 'sid_9f_admin');

    // Initial lifecycle status is active
    const initLife = await request(app)
      .get('/api/settings/account-lifecycle')
      .set('Authorization', `Bearer ${reqTok}`);
    expect(initLife.status).toBe(200);
    expect(initLife.body.accountStatus).toBe('active');

    // Wrong password rejected on deletion request
    const badDelReq = await request(app)
      .post('/api/settings/deletion-request')
      .set('Authorization', `Bearer ${reqTok}`)
      .send({ email: 'phase9f_req@studenthub.test', currentPassword: 'WrongPassword!' });
    expect(badDelReq.status).toBe(400);

    // Valid deletion request creates 14-day schedule
    const goodDelReq = await request(app)
      .post('/api/settings/deletion-request')
      .set('Authorization', `Bearer ${reqTok}`)
      .send({
        email: 'phase9f_req@studenthub.test',
        currentPassword: 'Password!123',
        reason: 'Graduating this term',
      });
    expect(goodDelReq.status).toBe(201);
    expect(goodDelReq.body.deletionRequestStatus).toBe('pending');
    expect(goodDelReq.body.deletionScheduledFor).toBeTruthy();

    // Duplicate deletion request blocked with 409
    const dupDelReq = await request(app)
      .post('/api/settings/deletion-request')
      .set('Authorization', `Bearer ${reqTok}`)
      .send({ email: 'phase9f_req@studenthub.test', currentPassword: 'Password!123' });
    expect(dupDelReq.status).toBe(409);

    // Student cancels deletion request cleanly during grace period
    const cancelRes = await request(app)
      .post('/api/settings/deletion-request/cancel')
      .set('Authorization', `Bearer ${reqTok}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.deletionRequestStatus).toBe('cancelled');

    // Student re-requests deletion -> Admin processes & anonymizes
    const reReq = await request(app)
      .post('/api/settings/deletion-request')
      .set('Authorization', `Bearer ${reqTok}`)
      .send({
        email: 'phase9f_req@studenthub.test',
        currentPassword: 'Password!123',
        reason: 'Proceeding with closure',
      });
    expect(reReq.status).toBe(201);

    // Non-admin student blocked from admin deletion queue (403)
    const deniedList = await request(app)
      .get('/api/admin/governance/deletion-requests')
      .set('Authorization', `Bearer ${reqTok}`);
    expect(deniedList.status).toBe(403);

    // Platform Admin views pending request & processes approve_anonymize
    const adminList = await request(app)
      .get('/api/admin/governance/deletion-requests?status=pending')
      .set('Authorization', `Bearer ${adminTok}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.requests.some((r) => String(r._id) === String(reqUser._id))).toBe(true);

    const processRes = await request(app)
      .post(`/api/admin/governance/deletion-requests/${reqUser._id}/process`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ decision: 'approve_anonymize', note: 'Processed per student request' });
    expect(processRes.status).toBe(200);

    const finalUser = await User.findById(reqUser._id).lean();
    expect(finalUser.deletedAt).toBeTruthy();
    expect(finalUser.deletionRequestStatus).toBe('completed');
    expect(finalUser.username).toMatch(/^DeletedUser_/);
    expect(finalUser.email).toMatch(/@deleted\.local$/);

    // Anonymized user cannot sign in and is excluded from discover
    const blockedLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'phase9f_req@studenthub.test', password: 'Password!123' });
    expect([401, 403]).toContain(blockedLogin.status);

    const discoverRes = await request(app)
      .get('/api/users/discover?q=DeletedUser')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(discoverRes.status).toBe(200);
    expect((discoverRes.body.users || []).some((u) => String(u._id) === String(reqUser._id))).toBe(false);

    const delAudit = await GovernanceAuditLog.findOne({
      actorId: platAdmin._id,
      action: 'account_deletion_processed',
      targetId: String(reqUser._id),
    }).lean();
    expect(delAudit).toBeTruthy();
  });
});
