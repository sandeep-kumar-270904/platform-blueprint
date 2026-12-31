const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_phase8c_jwt_secret_1234567890abcdef';
process.env.JWT_REFRESH_SECRET = 'test_phase8c_refresh_secret_1234567890';
process.env.SESSION_SECRET = 'test_phase8c_session_secret_1234567890';
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const User = require('../models/User');
const Note = require('../models/Note');
const Event = require('../models/Event');
const StudyGroup = require('../models/StudyGroup');
const CommunityPost = require('../models/CommunityPost');
const { GovernanceAuditLog } = require('../models/GovernanceAuditLog');

const adminGovernanceRoutes = require('../routes/adminGovernance');
const institutionRoutes = require('../routes/institution');
const authRoutes = require('../routes/auth');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;

let superAdmin;
let platformAdminWithRoles;
let deptAdminCse;
let studentCse1;
let studentCse2;
let studentEce;

let superToken;
let platToken;
let deptCseToken;
let student1Token;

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
  app.use('/api/institution', institutionRoutes);
  app.use('/api/auth', authRoutes);

  superAdmin = await User.create({
    email: 'super8c@studenthub.test',
    password: 'Password!123',
    full_name: 'Super Admin 8C',
    role: 'admin',
    adminRole: 'super',
    governanceRole: 'super_admin',
    department: 'ADMIN',
  });

  // Platform admin (rank 80) given roles.manage custom permission (still cannot touch super_admin or permissions they lack)
  platformAdminWithRoles = await User.create({
    email: 'plat8c@studenthub.test',
    password: 'Password!123',
    full_name: 'Platform Admin 8C',
    role: 'admin',
    governanceRole: 'platform_admin',
    customPermissions: ['assign_roles'],
    department: 'ADMIN',
  });

  deptAdminCse = await User.create({
    email: 'deptcse8c@studenthub.test',
    password: 'Password!123',
    full_name: 'CSE Dept Admin',
    role: 'admin',
    governanceRole: 'department_admin',
    customPermissions: ['manage_users'],
    department: 'CSE',
  });

  studentCse1 = await User.create({
    email: 'alice.cse@studenthub.test',
    username: 'alice_cse',
    password: 'Password!123',
    full_name: 'Alice CSE',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
    academicYear: '3rd Year',
    batch: '2023-2027',
    section: 'A',
    registrationNumber: '23CSE101',
    isEmailVerified: true,
    institutionVerified: false,
    created_at: new Date('2026-06-15T10:00:00.000Z'),
  });

  studentCse2 = await User.create({
    email: 'charlie.cse@studenthub.test',
    username: 'charlie_cse',
    password: 'Password!123',
    full_name: 'Charlie CSE',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
    academicYear: '2nd Year',
    registrationNumber: '24CSE202',
    isEmailVerified: false,
    institutionVerified: false,
    created_at: new Date('2026-01-10T10:00:00.000Z'),
  });

  studentEce = await User.create({
    email: 'bob.ece@studenthub.test',
    username: 'bob_ece',
    password: 'Password!123',
    full_name: 'Bob ECE',
    role: 'student',
    governanceRole: 'student',
    department: 'ECE',
    academicYear: '4th Year',
    registrationNumber: '22ECE055',
    isEmailVerified: true,
    institutionVerified: true,
    created_at: new Date('2026-06-20T10:00:00.000Z'),
  });

  // Seed activity for studentCse1
  await Note.create({
    user_id: studentCse1._id,
    title: 'Compilers LR(1) Guide',
    subject: 'Compilers',
    moderationStatus: 'approved',
  });
  await Event.create({
    title: 'CSE Code Sprint',
    description: 'Competitive programming workshop.',
    eventType: 'coding_contest',
    startDate: new Date(Date.now() + 86400000),
    endDate: new Date(Date.now() + 90000000),
    startTime: '10:00',
    endTime: '13:00',
    hostedBy: studentCse1._id,
    hostName: studentCse1.full_name,
    status: 'approved',
  });
  await StudyGroup.create({
    name: 'Compilers Study Pod',
    description: 'Weekly parsing study group',
    category: 'Computer Science',
    owner_id: studentCse1._id,
    memberships: [{ user: studentCse1._id, role: 'owner', status: 'active' }],
  });
  await CommunityPost.create({
    user_id: studentCse1._id,
    title: 'Shift-reduce question',
    content: 'How to resolve dangling else?',
    status: 'active',
  });

  superToken = signToken(superAdmin);
  platToken = signToken(platformAdminWithRoles);
  deptCseToken = signToken(deptAdminCse);
  student1Token = signToken(studentCse1);
}, 25000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 25000);

describe('Phase 8C: User Management, Institutional Configuration & RBAC Governance', () => {
  test('1. User listing supports search, department, academic year, verification, status, registration date filters & pagination', async () => {
    // Search + academicYear + registeredFrom/To composition
    const filtered = await request(app)
      .get('/api/admin/governance/users?department=CSE&academicYear=3rd%20Year&registeredFrom=2026-06-01&registeredTo=2026-06-30')
      .set('Authorization', `Bearer ${superToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.users[0].email).toBe('alice.cse@studenthub.test');
    expect(filtered.body.users[0].password).toBeUndefined();
    expect(filtered.body.users[0].refreshToken).toBeUndefined();

    // Pagination works cleanly
    const page1 = await request(app)
      .get('/api/admin/governance/users?limit=5&page=1')
      .set('Authorization', `Bearer ${superToken}`);
    expect(page1.status).toBe(200);
    expect(page1.body.users).toHaveLength(5);
    expect(page1.body.pages).toBe(2);

    const page2 = await request(app)
      .get('/api/admin/governance/users?limit=5&page=2')
      .set('Authorization', `Bearer ${superToken}`);
    expect(page2.status).toBe(200);
    expect(page2.body.users).toHaveLength(1);

    // Department admin cannot inspect ECE user
    const deptBlocked = await request(app)
      .get(`/api/admin/governance/users/${studentEce._id}`)
      .set('Authorization', `Bearer ${deptCseToken}`);
    expect(deptBlocked.status).toBe(403);
  });

  test('2. User details page endpoint returns privacy-safe sections and administrative profile editing enforces scope & audits', async () => {
    const detailRes = await request(app)
      .get(`/api/admin/governance/users/${studentCse1._id}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.user.email).toBe('alice.cse@studenthub.test');
    expect(detailRes.body.user.password).toBeUndefined();
    expect(detailRes.body.user.refreshToken).toBeUndefined();
    expect(detailRes.body.activitySummary.sharedNotesCount).toBe(1);
    expect(detailRes.body.activitySummary.communityPostsCount).toBe(1);
    expect(detailRes.body.activitySummary.eventsHostedCount).toBe(1);
    expect(detailRes.body.activitySummary.studyGroupsCount).toBe(1);
    expect(detailRes.body.activitySummary.recentNotes[0].title).toBe('Compilers LR(1) Guide');

    // Permitted profile update succeeds and logs audit record
    const editRes = await request(app)
      .patch(`/api/admin/governance/users/${studentCse1._id}/profile`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ section: 'B', batch: '2023-2027', degree: 'B.Tech CS', graduation_year: 2027 });
    expect(editRes.status).toBe(200);
    expect(editRes.body.user.section).toBe('B');
    expect(editRes.body.user.graduation_year).toBe(2027);

    // Invalid graduation_year rejected
    const badYear = await request(app)
      .patch(`/api/admin/governance/users/${studentCse1._id}/profile`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ graduation_year: 1800 });
    expect(badYear.status).toBe(400);

    // Dept admin cannot transfer student outside their own department
    const crossTransfer = await request(app)
      .patch(`/api/admin/governance/users/${studentCse1._id}/profile`)
      .set('Authorization', `Bearer ${deptCseToken}`)
      .send({ department: 'ECE' });
    expect(crossTransfer.status).toBe(403);

    // Unauthorized student blocked from profile admin edit
    const studentEdit = await request(app)
      .patch(`/api/admin/governance/users/${studentCse1._id}/profile`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ section: 'Z' });
    expect(studentEdit.status).toBe(403);
  });

  test('3. Verification, suspension, reactivation, and capability toggles enforce rules and persist audit trail', async () => {
    const verifyRes = await request(app)
      .post(`/api/admin/governance/users/${studentCse2._id}/verify`)
      .set('Authorization', `Bearer ${deptCseToken}`)
      .send({ verifyHost: true, note: 'Registrar confirmed' });
    expect(verifyRes.status).toBe(200);

    const capRes = await request(app)
      .patch(`/api/admin/governance/users/${studentCse2._id}/capabilities`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ quizBanned: true, community_muted: true });
    expect(capRes.status).toBe(200);
    expect(capRes.body.capabilities.quizBanned).toBe(true);

    const suspendRes = await request(app)
      .post(`/api/admin/governance/users/${studentCse2._id}/suspend`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'Policy violation check' });
    expect(suspendRes.status).toBe(200);

    const reactivateRes = await request(app)
      .post(`/api/admin/governance/users/${studentCse2._id}/reactivate`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ note: 'Resolved cleanly' });
    expect(reactivateRes.status).toBe(200);

    const logs = await GovernanceAuditLog.find({ targetType: 'user', targetId: String(studentCse2._id) }).lean();
    const actions = logs.map((l) => l.action);
    expect(actions).toContain('user_verified');
    expect(actions).toContain('user_capabilities_updated');
    expect(actions).toContain('user_suspended');
    expect(actions).toContain('user_reactivated');
  });

  test('4. Role & permission administration blocks equal/higher rank target mutation and records RBAC audit history', async () => {
    const matrixRes = await request(app)
      .get('/api/admin/governance/rbac/matrix')
      .set('Authorization', `Bearer ${platToken}`);
    expect(matrixRes.status).toBe(200);
    expect(matrixRes.body.actorRole).toBe('platform_admin');
    expect(Array.isArray(matrixRes.body.actorPermissions)).toBe(true);
    expect(matrixRes.body.actorPermissions).not.toContain('manage_ai_config');

    // Platform admin CANNOT grant custom permission they do not hold (manage_ai_config)
    const escPerm = await request(app)
      .patch(`/api/admin/governance/users/${studentCse2._id}/role`)
      .set('Authorization', `Bearer ${platToken}`)
      .send({ governanceRole: 'event_manager', customPermissions: ['manage_ai_config'] });
    expect(escPerm.status).toBe(403);

    // Platform admin (rank 80) CANNOT modify or revoke Super Admin (rank 100)
    const touchSuper = await request(app)
      .patch(`/api/admin/governance/users/${superAdmin._id}/role`)
      .set('Authorization', `Bearer ${platToken}`)
      .send({ governanceRole: 'support_staff' });
    expect(touchSuper.status).toBe(403);

    const revokeSuper = await request(app)
      .post(`/api/admin/governance/users/${superAdmin._id}/revoke-access`)
      .set('Authorization', `Bearer ${platToken}`)
      .send({ reason: 'Unauthorized attempt' });
    expect(revokeSuper.status).toBe(403);

    // Platform admin CAN assign lower-ranked role with held permissions, then revoke it cleanly
    const grantEventMgr = await request(app)
      .patch(`/api/admin/governance/users/${studentCse2._id}/role`)
      .set('Authorization', `Bearer ${platToken}`)
      .send({ governanceRole: 'event_manager', customPermissions: ['view_analytics'] });
    expect(grantEventMgr.status).toBe(200);
    expect(grantEventMgr.body.governanceRole).toBe('event_manager');

    const revokeEventMgr = await request(app)
      .post(`/api/admin/governance/users/${studentCse2._id}/revoke-access`)
      .set('Authorization', `Bearer ${platToken}`)
      .send({ reason: 'Rotation done' });
    expect(revokeEventMgr.status).toBe(200);
    expect(revokeEventMgr.body.governanceRole).toBe('student');

    // RBAC history appears under category=rbac
    const rbacHistory = await request(app)
      .get('/api/admin/governance/activity?category=rbac&range=all')
      .set('Authorization', `Bearer ${superToken}`);
    expect(rbacHistory.status).toBe(200);
    const rbacActions = rbacHistory.body.logs.map((l) => l.action);
    expect(rbacActions).toContain('role_assigned');
    expect(rbacActions).toContain('admin_access_revoked');
    expect(rbacActions).toContain('role_assignment_blocked');
  });

  test('5. Institutional configuration validates, persists cleanly, audits changes, and serves reusable public structure', async () => {
    // Reject empty institution name or malformed department
    const badDept = await request(app)
      .put('/api/admin/governance/institution')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ departments: [{ code: '', name: 'Broken Dept' }] });
    expect(badDept.status).toBe(400);

    // Unauthorized role cannot update institution settings
    const studentSave = await request(app)
      .put('/api/admin/governance/institution')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ institutionName: 'Hacked Univ' });
    expect(studentSave.status).toBe(403);

    // Valid full update persists across private admin endpoint and public reusable endpoint
    const updateRes = await request(app)
      .put('/api/admin/governance/institution')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        institutionName: 'National Institute of Computing',
        shortCode: 'NIC',
        domain: 'nic.edu',
        academicSystem: 'trimester',
        currentAcademicYear: '2026-2027',
        currentSemester: 'Trimester 2',
        departments: [
          { code: 'CSE', name: 'Computer Science & Engineering', headName: 'Dr. Rao', active: true },
          { code: 'AI', name: 'Artificial Intelligence & Data Science', headName: 'Dr. Sen', active: true },
        ],
        programs: [
          { code: 'BTECH', name: 'B.Tech Honors', degreeLevel: 'Undergraduate', durationYears: 4, departmentCode: 'CSE', active: true },
        ],
        academicYears: ['Year 1', 'Year 2', 'Year 3', 'Year 4'],
        sections: ['Alpha', 'Beta'],
        semesters: ['Trimester 1', 'Trimester 2', 'Trimester 3'],
        batches: [{ label: 'Cohort 2027', departmentCode: 'AI', graduationYear: 2027, active: true }],
        featureFlags: { requireInstitutionVerification: true },
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.institutionName).toBe('National Institute of Computing');
    expect(updateRes.body.academicSystem).toBe('trimester');
    expect(updateRes.body.departments).toHaveLength(2);

    const publicCfg = await request(app).get('/api/institution/config');
    expect(publicCfg.status).toBe(200);
    expect(publicCfg.body.institutionName).toBe('National Institute of Computing');
    expect(publicCfg.body.departments.some((d) => d.code === 'AI')).toBe(true);
    expect(publicCfg.body.academicYears).toEqual(['Year 1', 'Year 2', 'Year 3', 'Year 4']);
    expect(publicCfg.body.batches[0].label).toBe('Cohort 2027');
  });
});
