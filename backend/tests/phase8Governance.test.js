const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_phase8_jwt_secret_1234567890abcdef';
process.env.JWT_REFRESH_SECRET = 'test_phase8_refresh_secret_1234567890';
process.env.SESSION_SECRET = 'test_phase8_session_secret_1234567890';
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const User = require('../models/User');
const Note = require('../models/Note');
const Event = require('../models/Event');
const Community = require('../models/Community');
const Notification = require('../models/Notification');
const { GovernanceAuditLog, sanitizeAuditMetadata } = require('../models/GovernanceAuditLog');

const adminRoutes = require('../routes/admin');
const adminGovernanceRoutes = require('../routes/adminGovernance');
const adminPlacementRoutes = require('../routes/adminPlacement');
const adminCrudRoutes = require('../routes/adminCrud');
const adminCareerOpportunitiesRoutes = require('../routes/adminCareerOpportunities');
const adminFinancialsRoutes = require('../routes/adminFinancials');
const adminAlumniRegistryRoutes = require('../routes/adminAlumniRegistry');
const usersRoutes = require('../routes/users');
const aiAssistantRoutes = require('../routes/aiAssistant');
const notesRoutes = require('../routes/notes');
const placementDrivesRoutes = require('../routes/placementDrives');
const authRoutes = require('../routes/auth');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let superAdmin;
let contentModerator;
let placementAdmin;
let studentCse;
let studentEce;
let superToken;
let modToken;
let placementToken;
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
  app.set('io', { to: () => ({ emit: () => {} }), engine: { clientsCount: 3 } });

  app.use('/api/admin/governance', adminGovernanceRoutes);
  app.use('/api/admin/placement', adminPlacementRoutes);
  app.use('/api/admin/collections', adminCrudRoutes);
  app.use('/api/admin/career-opportunities', adminCareerOpportunitiesRoutes);
  app.use('/api/admin/financials', adminFinancialsRoutes);
  app.use('/api/admin/alumni-registry', adminAlumniRegistryRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/ai-assistant', aiAssistantRoutes);
  app.use('/api/notes', notesRoutes);
  app.use('/api/placement-drives', placementDrivesRoutes);

  superAdmin = await User.create({
    email: 'super@studenthub.test',
    password: 'Password!123',
    full_name: 'Super Admin',
    role: 'admin',
    adminRole: 'super',
    governanceRole: 'super_admin',
    department: 'ADMIN',
  });
  contentModerator = await User.create({
    email: 'mod@studenthub.test',
    password: 'Password!123',
    full_name: 'Content Moderator',
    role: 'admin',
    adminRole: 'moderator',
    governanceRole: 'content_moderator',
    department: 'CSE',
  });
  placementAdmin = await User.create({
    email: 'placement@studenthub.test',
    password: 'Password!123',
    full_name: 'Placement Admin',
    role: 'admin',
    governanceRole: 'placement_admin',
    department: 'PLACEMENT',
  });
  studentCse = await User.create({
    email: 'student.cse@studenthub.test',
    password: 'Password!123',
    full_name: 'Alice CSE',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
    academicYear: '3rd Year',
    registrationNumber: '23CSE001',
  });
  studentEce = await User.create({
    email: 'student.ece@studenthub.test',
    password: 'Password!123',
    full_name: 'Bob ECE',
    role: 'student',
    governanceRole: 'student',
    department: 'ECE',
    academicYear: '2nd Year',
    registrationNumber: '24ECE009',
  });

  superToken = signToken(superAdmin);
  modToken = signToken(contentModerator);
  placementToken = signToken(placementAdmin);
  studentToken = signToken(studentCse);
}, 25000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 25000);

describe('Phase 8: Governance, RBAC, Content Approval, Moderation Lifecycle & Audit Security', () => {
  test('1. Students are strictly blocked from all admin governance routes', async () => {
    const endpoints = [
      ['get', '/api/admin/governance/overview'],
      ['get', '/api/admin/governance/users'],
      ['get', '/api/admin/governance/rbac/matrix'],
      ['get', '/api/admin/governance/audit-logs'],
      ['get', '/api/admin/governance/health'],
      ['post', `/api/admin/governance/users/${studentEce._id}/verify`],
      ['post', '/api/admin/governance/announcements'],
    ];
    for (const [method, url] of endpoints) {
      const res = await request(app)[method](url).set('Authorization', `Bearer ${studentToken}`);
      expect(res.status).toBe(403);
    }
  });

  test('2. Granular RBAC blocks privilege escalation and restricts confidential placement/AI/collections routes', async () => {
    // Content moderator can inspect overview & reports, but NOT placement/roles/AI platform keys/CRUD
    const okRes = await request(app)
      .get('/api/admin/governance/overview')
      .set('Authorization', `Bearer ${modToken}`);
    expect(okRes.status).toBe(200);

    const denyPlacementSummary = await request(app)
      .get('/api/admin/governance/placement/summary')
      .set('Authorization', `Bearer ${modToken}`);
    expect(denyPlacementSummary.status).toBe(403);

    const denyPlacementDrivesStats = await request(app)
      .get('/api/admin/placement/stats')
      .set('Authorization', `Bearer ${modToken}`);
    expect(denyPlacementDrivesStats.status).toBe(403);

    const denyAiKey = await request(app)
      .put('/api/ai-assistant/config')
      .set('Authorization', `Bearer ${modToken}`)
      .send({ scope: 'platform', provider: 'gemini', model: 'gemini-2.5-flash' });
    expect(denyAiKey.status).toBe(403);

    const denyCrud = await request(app)
      .get('/api/admin/collections')
      .set('Authorization', `Bearer ${modToken}`);
    expect(denyCrud.status).toBe(403);

    // Placement admin CAN read placement summary
    const allowPlacement = await request(app)
      .get('/api/admin/governance/placement/summary')
      .set('Authorization', `Bearer ${placementToken}`);
    expect(allowPlacement.status).toBe(200);

    // Privilege escalation attempt blocked by backend & audited
    const escRes = await request(app)
      .patch(`/api/admin/governance/users/${studentEce._id}/role`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ governanceRole: 'super_admin' });
    expect(escRes.status).toBe(403);

    // Cannot downgrade the last remaining Super Admin
    const lastSuperDowngrade = await request(app)
      .patch(`/api/admin/governance/users/${superAdmin._id}/role`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ governanceRole: 'student' });
    expect(lastSuperDowngrade.status).toBe(400);

    // CRUD explorer blocks sensitive AIProviderConfig model even for super_admin
    const blockedCrud = await request(app)
      .get('/api/admin/collections/AIProviderConfig')
      .set('Authorization', `Bearer ${superToken}`);
    expect(blockedCrud.status).toBe(400);
  });

  test('3. User verification, suspension, reactivation, capabilities & role assignment work and audit cleanly', async () => {
    const verifyRes = await request(app)
      .post(`/api/admin/governance/users/${studentCse._id}/verify`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ verifyHost: true });
    expect(verifyRes.status).toBe(200);

    const suspRes = await request(app)
      .post(`/api/admin/governance/users/${studentEce._id}/suspend`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'Automated security suspension check' });
    expect(suspRes.status).toBe(200);

    // Suspended user token rejected cleanly by authMiddleware
    const eceToken = signToken(studentEce);
    const blockedStudent = await request(app)
      .post('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${eceToken}`)
      .send({ targetType: 'note', targetId: '123', reason: 'test' });
    expect(blockedStudent.status).toBe(403);

    const reactRes = await request(app)
      .post(`/api/admin/governance/users/${studentEce._id}/reactivate`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ note: 'Appeal approved' });
    expect(reactRes.status).toBe(200);

    // Search user directory by department & registration number
    const dirRes = await request(app)
      .get('/api/admin/governance/users?department=CSE&q=23CSE001')
      .set('Authorization', `Bearer ${superToken}`);
    expect(dirRes.status).toBe(200);
    expect(dirRes.body.users.some((u) => u.email === 'student.cse@studenthub.test')).toBe(true);
  });

  test('4. Content moderation approval/removal/restore reflects immediately in public Notes & Events', async () => {
    const note = await Note.create({
      user_id: studentCse._id,
      title: 'OS Scheduling Study Note',
      subject: 'Operating Systems',
      moderationStatus: 'pending',
    });

    const rejectRes = await request(app)
      .post(`/api/admin/governance/content/note/${note._id}/moderate`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ action: 'reject', reason: 'Incomplete syllabus references' });
    expect(rejectRes.status).toBe(200);

    const notesAfterReject = await request(app).get('/api/notes');
    expect(notesAfterReject.status).toBe(200);
    expect(notesAfterReject.body.some((n) => n._id === String(note._id))).toBe(false);

    const restoreRes = await request(app)
      .post(`/api/admin/governance/content/note/${note._id}/moderate`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({ action: 'restore', reason: 'Fixed' });
    expect(restoreRes.status).toBe(200);

    const notesAfterRestore = await request(app).get('/api/notes');
    expect(notesAfterRestore.body.some((n) => n._id === String(note._id))).toBe(true);

    // Event approval via Governance Content Queue
    const ev = await Event.create({
      title: 'Campus Systems Symposium',
      description: 'Annual technical showcase',
      eventType: 'seminar',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 90000000),
      startTime: '10:00',
      endTime: '12:00',
      hostedBy: studentCse._id,
      hostName: 'Alice CSE',
      status: 'pending_approval',
    });
    const evApprove = await request(app)
      .post(`/api/admin/governance/content/event/${ev._id}/moderate`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ action: 'approve' });
    expect(evApprove.status).toBe(200);
    const updatedEv = await Event.findById(ev._id).lean();
    expect(updatedEv.status).toBe('approved');
  });

  test('5. Abuse report submission, duplicate throttling, privacy masking, moderator assignment & lifecycle resolution work', async () => {
    const createReport = await request(app)
      .post('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        category: 'spam',
        targetType: 'community_post',
        targetId: 'post_12345',
        targetTitle: 'Promotional Spam Link',
        reason: 'Repeated commercial spam posting',
      });
    expect(createReport.status).toBe(201);
    const reportId = createReport.body._id;

    // Duplicate open report from same student is throttled
    const dupReport = await request(app)
      .post('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        category: 'spam',
        targetType: 'community_post',
        targetId: 'post_12345',
        reason: 'Spam again',
      });
    expect(dupReport.status).toBe(429);

    // Moderator queue masks reporter identity cleanly for content_moderator role
    const queueRes = await request(app)
      .get('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${modToken}`);
    expect(queueRes.status).toBe(200);
    const repItem = queueRes.body.reports.find((r) => String(r._id) === String(reportId));
    expect(repItem).toBeTruthy();
    expect(repItem.reporter.label).toMatch(/^Verified Reporter #/);
    expect(repItem.reporter.email).toBeUndefined();

    // Assign & resolve report
    const resolveRes = await request(app)
      .patch(`/api/admin/governance/reports/${reportId}/lifecycle`)
      .set('Authorization', `Bearer ${modToken}`)
      .send({
        status: 'resolved',
        priority: 'high',
        assignedModeratorId: contentModerator._id.toString(),
        internalNote: 'Confirmed spam post hidden from feed.',
        resolutionSummary: 'Content removed and author cautioned.',
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.report.status).toBe('resolved');
  });

  test('6. Institutional config, targeted announcements (preview/confirm), health checks & secret-safe audit logs work', async () => {
    const instRes = await request(app)
      .put('/api/admin/governance/institution')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        institutionName: 'Unified Campus Institute',
        shortCode: 'UCI',
        departments: [{ code: 'CSE', name: 'Computer Science', active: true }],
      });
    expect(instRes.status).toBe(200);
    expect(instRes.body.institutionName).toBe('Unified Campus Institute');

    // Preview returns count only, zero emails/PII leaked
    const previewRes = await request(app)
      .post('/api/admin/governance/announcements/preview')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ targetAudience: { departments: ['CSE'] } });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.matchingRecipientsCount).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(previewRes.body)).not.toContain('student.cse@studenthub.test');

    // Unconfirmed broadcast rejected
    const unconfirmedRes = await request(app)
      .post('/api/admin/governance/announcements')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        title: 'CSE Lab Schedule',
        message: 'Labs begin next Monday.',
        targetAudience: { departments: ['CSE'] },
        mode: 'send_now',
        confirmed: false,
      });
    expect(unconfirmedRes.status).toBe(400);

    // Confirmed broadcast notifies CSE student but NOT ECE student
    const sendRes = await request(app)
      .post('/api/admin/governance/announcements')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        title: 'CSE Lab Schedule',
        message: 'Labs begin next Monday.',
        priority: 'important',
        targetAudience: { departments: ['CSE'], roles: ['student'] },
        mode: 'send_now',
        confirmed: true,
      });
    expect(sendRes.status).toBe(201);
    expect(sendRes.body.announcement.deliveredCount).toBe(1);

    const cseNotif = await Notification.findOne({ userId: studentCse._id, type: 'platform_announcement' }).lean();
    const eceNotif = await Notification.findOne({ userId: studentEce._id, type: 'platform_announcement' }).lean();
    expect(cseNotif).toBeTruthy();
    expect(eceNotif).toBeNull();

    // Operational health returns truthful status entries without raw secrets
    const healthRes = await request(app)
      .get('/api/admin/governance/health')
      .set('Authorization', `Bearer ${superToken}`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.checks.some((c) => c.id === 'database' && c.mode === 'verified_live')).toBe(true);

    // Permission-aware global search respects moderator boundaries
    const searchMod = await request(app)
      .get('/api/admin/governance/search?q=Operating')
      .set('Authorization', `Bearer ${modToken}`);
    expect(searchMod.status).toBe(200);
    expect(searchMod.body.results.notes).toBeDefined();
    expect(searchMod.body.results.users).toBeUndefined();

    // Audit metadata redacts secrets and audit log endpoint lists actions
    const sanitized = sanitizeAuditMetadata({ apiKey: 'AIzaSySecret123', password: 'abc', note: 'ok' });
    expect(sanitized.apiKey).toBe('[REDACTED]');
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.note).toBe('ok');

    const auditRes = await request(app)
      .get('/api/admin/governance/audit-logs?category=user')
      .set('Authorization', `Bearer ${superToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs.length).toBeGreaterThanOrEqual(2);

    // Audit log records are immutable via findOneAndUpdate
    await expect(GovernanceAuditLog.findOneAndUpdate({}, { action: 'tampered' })).rejects.toThrow();
  });

  test('7. Phase 8A RBAC Foundation: dot-notation permissions, department scope isolation, immediate access revocation, and safe public registration', async () => {
    // Public registration ignores any forged admin/governanceRole claims
    const regRes = await request(app).post('/api/auth/register').send({
      email: 'forged.admin@studenthub.test',
      password: 'Password!1234',
      full_name: 'Regular Student',
      role: 'admin',
      adminRole: 'super',
      governanceRole: 'super_admin',
      consent: true,
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('user');
    expect(regRes.body.user.governanceRole).toBe('student');

    // Department Admin scoped to CSE can verify CSE student, blocked (403) from ECE student
    const deptAdminCse = await User.create({
      email: 'dept.cse@studenthub.test',
      password: 'Password!123',
      full_name: 'CSE Coordinator',
      role: 'admin',
      governanceRole: 'department_admin',
      department: 'CSE',
    });
    const deptToken = signToken(deptAdminCse);

    const meRes = await request(app).get('/api/admin/governance/me').set('Authorization', `Bearer ${deptToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.dotPermissions).toContain('users.verify');
    expect(meRes.body.dotPermissions).not.toContain('roles.manage');

    const cseOk = await request(app)
      .post(`/api/admin/governance/users/${studentCse._id}/verify`)
      .set('Authorization', `Bearer ${deptToken}`)
      .send({});
    expect(cseOk.status).toBe(200);

    const eceBlocked = await request(app)
      .post(`/api/admin/governance/users/${studentEce._id}/verify`)
      .set('Authorization', `Bearer ${deptToken}`)
      .send({});
    expect(eceBlocked.status).toBe(403);

    // Scoped /users directory returns only CSE accounts to CSE department_admin
    const deptDir = await request(app).get('/api/admin/governance/users').set('Authorization', `Bearer ${deptToken}`);
    expect(deptDir.status).toBe(200);
    expect(deptDir.body.users.every((u) => u.department === 'CSE')).toBe(true);

    // Self role-escalation rejected even for temporary platform admin with custom roles.manage
    const tempAdmin = await User.create({
      email: 'temp.admin@studenthub.test',
      password: 'Password!123',
      full_name: 'Temp Admin',
      role: 'admin',
      governanceRole: 'platform_admin',
      customPermissions: ['roles.manage'],
    });
    const tempToken = signToken(tempAdmin);

    const selfEsc = await request(app)
      .patch(`/api/admin/governance/users/${tempAdmin._id}/role`)
      .set('Authorization', `Bearer ${tempToken}`)
      .send({ governanceRole: 'super_admin' });
    expect(selfEsc.status).toBe(403);

    // Verify Temp Admin initially accesses governance overview (200)
    const beforeRevoke = await request(app)
      .get('/api/admin/governance/overview')
      .set('Authorization', `Bearer ${tempToken}`);
    expect(beforeRevoke.status).toBe(200);

    // Super Admin revokes Temp Admin access -> existing JWT is IMMEDIATELY blocked (403)
    const revokeRes = await request(app)
      .post(`/api/admin/governance/users/${tempAdmin._id}/revoke-access`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'Role rotation ended' });
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.revoked).toBe(true);

    const afterRevoke = await request(app)
      .get('/api/admin/governance/overview')
      .set('Authorization', `Bearer ${tempToken}`);
    expect(afterRevoke.status).toBe(403);
  });

  test('8. Communities governance, announcement draft/send/cancel lifecycle, specialized route RBAC & safe verify-institution queueing', async () => {
    // 8a. Communities governance (list, verify, archive, restore)
    const comm = await Community.create({
      name: 'Systems Engineering Guild',
      slug: 'systems-engineering-guild',
      description: 'Distributed systems study circle',
      category: 'Computer Science',
      department: 'CSE',
      owner: studentCse._id,
    });

    const commListRes = await request(app)
      .get('/api/admin/governance/communities?q=Systems')
      .set('Authorization', `Bearer ${superToken}`);
    expect(commListRes.status).toBe(200);
    expect(commListRes.body.communities.some((c) => String(c._id) === String(comm._id))).toBe(true);

    const verifyComm = await request(app)
      .post(`/api/admin/governance/communities/${comm._id}/governance`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ action: 'verify', reason: 'Verified academic community' });
    expect(verifyComm.status).toBe(200);
    expect(verifyComm.body.community.isVerified).toBe(true);

    const archiveComm = await request(app)
      .post(`/api/admin/governance/communities/${comm._id}/governance`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ action: 'archive', reason: 'End of semester' });
    expect(archiveComm.status).toBe(200);
    expect(archiveComm.body.community.status).toBe('archived');

    const restoreComm = await request(app)
      .post(`/api/admin/governance/communities/${comm._id}/governance`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ action: 'restore' });
    expect(restoreComm.status).toBe(200);
    expect(restoreComm.body.community.status).toBe('active');

    // 8b. Draft / scheduled announcements: draft -> send (confirmation required) & scheduled -> cancel
    const draftRes = await request(app)
      .post('/api/admin/governance/announcements')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        title: 'Lab Safety Briefing',
        message: 'Mandatory lab orientation next week.',
        priority: 'important',
        mode: 'draft',
        targetAudience: { departments: ['CSE'] },
      });
    expect(draftRes.status).toBe(201);
    expect(draftRes.body.announcement.status).toBe('draft');
    const draftId = draftRes.body.announcement._id;

    const unconfirmedSend = await request(app)
      .post(`/api/admin/governance/announcements/${draftId}/send`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ confirmed: false });
    expect(unconfirmedSend.status).toBe(400);

    const confirmedSend = await request(app)
      .post(`/api/admin/governance/announcements/${draftId}/send`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ confirmed: true });
    expect(confirmedSend.status).toBe(200);
    expect(confirmedSend.body.announcement.status).toBe('sent');

    const schedRes = await request(app)
      .post('/api/admin/governance/announcements')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        title: 'Upcoming Hackathon Window',
        message: 'Registrations open Friday.',
        mode: 'schedule',
        scheduledFor: new Date(Date.now() + 86400000).toISOString(),
        targetAudience: { departments: ['ECE'] },
      });
    expect(schedRes.status).toBe(201);
    expect(schedRes.body.announcement.status).toBe('scheduled');

    const cancelRes = await request(app)
      .patch(`/api/admin/governance/announcements/${schedRes.body.announcement._id}/cancel`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.announcement.status).toBe('cancelled');

    // 8c. Specialized route RBAC boundaries: content_moderator lacks opportunities.manage, collections.manage & users.verify
    const deniedRoutes = [
      '/api/admin/career-opportunities/overview',
      '/api/admin/financials/overview',
      '/api/admin/alumni-registry',
    ];
    for (const url of deniedRoutes) {
      const res = await request(app).get(url).set('Authorization', `Bearer ${modToken}`);
      expect(res.status).toBe(403);
    }

    // 8d. Arbitrary documentUrl on /api/users/me/institution-verify queues pending review (202) instead of self-verifying
    const unverifiedStudent = await User.create({
      email: 'unverified.cse@studenthub.test',
      password: 'Password!123',
      full_name: 'Unverified Student',
      role: 'student',
      governanceRole: 'student',
      department: 'CSE',
    });
    const verifySelfAttempt = await request(app)
      .post('/api/users/me/institution-verify')
      .set('Authorization', `Bearer ${signToken(unverifiedStudent)}`)
      .send({ documentUrl: 'https://example.com/id-card.png' });
    expect(verifySelfAttempt.status).toBe(202);
    expect(verifySelfAttempt.body.verified).toBe(false);
    expect(verifySelfAttempt.body.pendingReview).toBe(true);
    const updatedStudent = await User.findById(unverifiedStudent._id).lean();
    expect(updatedStudent.institutionVerified).toBeFalsy();
    expect(updatedStudent.host_verification_status).toBe('pending');
  });
});
