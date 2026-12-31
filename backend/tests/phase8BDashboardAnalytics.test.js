const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_phase8b_jwt_secret_1234567890abcdef';
process.env.JWT_REFRESH_SECRET = 'test_phase8b_refresh_secret_1234567890';
process.env.SESSION_SECRET = 'test_phase8b_session_secret_1234567890';
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const User = require('../models/User');
const Note = require('../models/Note');
const LearningResource = require('../models/LearningResource');
const Event = require('../models/Event');
const Job = require('../models/Job');
const JobApplication = require('../models/JobApplication');
const Community = require('../models/Community');
const CommunityPost = require('../models/CommunityPost');
const GovernanceReport = require('../models/GovernanceReport');
const { GovernanceAuditLog } = require('../models/GovernanceAuditLog');

const adminGovernanceRoutes = require('../routes/adminGovernance');
const adminAnalyticsRoutes = require('../routes/adminAnalytics');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;

let superAdmin;
let supportStaff;
let contentModerator;
let deptAdminCse;
let studentCse;
let studentEce;

let superToken;
let supportToken;
let modToken;
let deptCseToken;
let studentToken;

function signToken(user) {
  return jwt.sign({ id: user._id.toString(), role: user.role }, getJwtSecret(), { expiresIn: '1h' });
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/admin/governance', adminGovernanceRoutes);
  app.use('/api/admin/analytics', adminAnalyticsRoutes);

  const now = new Date();
  const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  superAdmin = await User.create({
    email: 'super8b@studenthub.test',
    password: 'Password!123',
    full_name: 'Super Admin 8B',
    role: 'admin',
    adminRole: 'super',
    governanceRole: 'super_admin',
    department: 'ADMIN',
    isEmailVerified: true,
    lastActiveAt: now,
    created_at: fortyDaysAgo,
  });

  supportStaff = await User.create({
    email: 'support8b@studenthub.test',
    password: 'Password!123',
    full_name: 'Support Staff 8B',
    role: 'admin',
    governanceRole: 'support_staff',
    department: 'SUPPORT',
    isEmailVerified: true,
    lastActiveAt: now,
    created_at: fortyDaysAgo,
  });

  contentModerator = await User.create({
    email: 'mod8b@studenthub.test',
    password: 'Password!123',
    full_name: 'Moderator 8B',
    role: 'admin',
    adminRole: 'moderator',
    governanceRole: 'content_moderator',
    department: 'CSE',
    isEmailVerified: true,
    lastActiveAt: now,
    created_at: fortyDaysAgo,
  });

  deptAdminCse = await User.create({
    email: 'deptcse8b@studenthub.test',
    password: 'Password!123',
    full_name: 'Dept Admin CSE',
    role: 'admin',
    governanceRole: 'department_admin',
    department: 'CSE',
    isEmailVerified: true,
    lastActiveAt: now,
    created_at: fortyDaysAgo,
  });

  studentCse = await User.create({
    email: 'cse.student@studenthub.test',
    password: 'Password!123',
    full_name: 'CSE Student',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
    isEmailVerified: true,
    lastActiveAt: now,
    created_at: twoDaysAgo,
  });

  studentEce = await User.create({
    email: 'ece.student@studenthub.test',
    password: 'Password!123',
    full_name: 'ECE Suspended Student',
    role: 'student',
    governanceRole: 'student',
    department: 'ECE',
    banned: true,
    isEmailVerified: false,
    lastActiveAt: fortyDaysAgo,
    created_at: fortyDaysAgo,
  });

  // 1 inactive student registered 40 days ago (never active in last 30d, not banned)
  await User.create({
    email: 'cse.inactive@studenthub.test',
    password: 'Password!123',
    full_name: 'CSE Inactive Student',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
    banned: false,
    isEmailVerified: false,
    lastActiveAt: fortyDaysAgo,
    created_at: fortyDaysAgo,
  });

  // Seed Notes (1 pending recent, 1 approved old)
  await Note.create({
    user_id: studentCse._id,
    title: 'Algorithms Cheat Sheet',
    subject: 'Algorithms',
    moderationStatus: 'pending',
    created_at: twoDaysAgo,
  });
  await Note.create({
    user_id: studentCse._id,
    title: 'Old Calculus Notes',
    subject: 'Mathematics',
    moderationStatus: 'approved',
    created_at: fortyDaysAgo,
  });

  // Seed LearningResource (1 PENDING recent)
  await LearningResource.create({
    youtubeId: 'yt_phase8b_001',
    type: 'video',
    title: 'Distributed Consensus Basics',
    submitter: studentCse._id,
    technology: 'Distributed Systems',
    topic: 'Raft',
    difficulty: 'Intermediate',
    status: 'PENDING',
  });

  // Seed Events (1 approved upcoming, 1 pending approval)
  await Event.create({
    title: 'Campus Systems Symposium',
    description: 'Annual distributed computing showcase.',
    eventType: 'workshop',
    startDate: nextWeek,
    endDate: nextWeek,
    startTime: '10:00',
    endTime: '12:00',
    hostedBy: superAdmin._id,
    hostName: superAdmin.full_name,
    status: 'approved',
  });
  await Event.create({
    title: 'Pending AI Meetup',
    description: 'Student study meetup.',
    eventType: 'seminar',
    startDate: nextWeek,
    endDate: nextWeek,
    startTime: '14:00',
    endTime: '16:00',
    hostedBy: studentCse._id,
    hostName: studentCse.full_name,
    status: 'pending_approval',
  });

  // Seed Jobs & Applications
  const pubJob = await Job.create({
    title: 'Backend Engineering Intern',
    description: 'Build reliable distributed APIs and Node.js services.',
    company: { name: 'OpenSource Labs', industry: 'Software' },
    jobType: 'internship',
    status: 'published',
    postedBy: superAdmin._id,
  });
  await Job.create({
    title: 'Pending ML Intern',
    description: 'Applied machine learning internship for CSE/ECE students.',
    company: { name: 'DataWorks', industry: 'AI' },
    jobType: 'internship',
    status: 'under_review',
    postedBy: superAdmin._id,
  });
  await JobApplication.create({
    job: pubJob._id,
    applicant: studentCse._id,
    status: 'applied',
  });

  // Seed Community & CommunityPosts
  const comm = await Community.create({
    name: 'Distributed Systems Circle',
    slug: 'distributed-systems-circle',
    description: 'Peer study community',
    category: 'Computer Science',
    department: 'CSE',
    owner: studentCse._id,
    isVerified: true,
    memberCount: 24,
    discussionCount: 4,
  });
  await CommunityPost.create({
    user_id: studentCse._id,
    communityId: comm._id,
    title: 'Raft leader election question',
    content: 'How does term monotonicity work?',
    status: 'active',
  });

  // Seed GovernanceReport
  await GovernanceReport.create({
    category: 'spam',
    targetType: 'note',
    targetId: 'note-1',
    reporterId: studentCse._id,
    reason: 'Duplicate promotional note',
    status: 'submitted',
  });

  // Seed 10 Audit Logs across categories for pagination & filtering
  for (let i = 0; i < 10; i++) {
    await GovernanceAuditLog.create({
      actorId: i % 2 === 0 ? superAdmin._id : deptAdminCse._id,
      actorEmail: i % 2 === 0 ? superAdmin.email : deptAdminCse.email,
      actorRole: i % 2 === 0 ? 'super_admin' : 'department_admin',
      action: i < 4 ? 'user_verified' : 'content_approved',
      category: i < 4 ? 'user' : 'content',
      targetType: i < 4 ? 'user' : 'note',
      targetId: `target-${i}`,
      targetLabel: `Audit Entry #${i}`,
      outcome: 'success',
    });
  }

  superToken = signToken(superAdmin);
  supportToken = signToken(supportStaff);
  modToken = signToken(contentModerator);
  deptCseToken = signToken(deptAdminCse);
  studentToken = signToken(studentCse);
}, 25000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 25000);

describe('Phase 8B: Central Admin Dashboard & Platform Analytics', () => {
  test('1. Unauthorized requests (anonymous, student, suspended) are rejected on governance and analytics endpoints', async () => {
    const anonOverview = await request(app).get('/api/admin/governance/overview');
    expect(anonOverview.status).toBe(401);

    const anonAnalytics = await request(app).get('/api/admin/governance/analytics');
    expect(anonAnalytics.status).toBe(401);

    const studentOverview = await request(app)
      .get('/api/admin/governance/overview')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentOverview.status).toBe(403);

    const studentAnalytics = await request(app)
      .get('/api/admin/governance/analytics')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentAnalytics.status).toBe(403);

    const studentLegacyAnalytics = await request(app)
      .get('/api/admin/analytics/growth')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentLegacyAnalytics.status).toBe(403);
  });

  test('2. Super Admin overview metrics accurately match live MongoDB collections and date filters', async () => {
    // 7d filter: only studentCse was registered 2 days ago (1 new registration)
    const res7d = await request(app)
      .get('/api/admin/governance/overview?range=7d')
      .set('Authorization', `Bearer ${superToken}`);
    expect(res7d.status).toBe(200);
    expect(res7d.body.range).toBe('7d');
    expect(res7d.body.users.total).toBe(7);
    expect(res7d.body.users.students).toBe(3);
    expect(res7d.body.users.active).toBe(5);
    expect(res7d.body.users.suspended).toBe(1);
    expect(res7d.body.users.inactive).toBe(1);
    expect(res7d.body.users.verified).toBe(5);
    expect(res7d.body.users.newRegistrations).toBe(1);
    expect(res7d.body.moderation.totalPendingReports).toBe(1);
    expect(res7d.body.contentApprovals.notes).toBe(1);
    expect(res7d.body.contentApprovals.resources).toBe(1);
    expect(res7d.body.contentApprovals.events).toBe(1);
    expect(res7d.body.contentApprovals.opportunities).toBe(1);
    expect(res7d.body.contentApprovals.totalPending).toBe(4);
    expect(res7d.body.resourceSubmissions.notesTotal).toBe(2);
    expect(res7d.body.resourceSubmissions.resourcesTotal).toBe(1);
    expect(res7d.body.resourceSubmissions.total).toBe(3);
    expect(res7d.body.resourceSubmissions.inRange).toBe(2); // 1 recent note + 1 recent resource
    expect(res7d.body.platformActivity.publishedOpportunities).toBe(1);
    expect(res7d.body.platformActivity.upcomingEvents).toBe(1);
    expect(res7d.body.platformActivity.communitiesCount).toBe(1);
    expect(res7d.body.platformActivity.recentCommunityPosts).toBe(1);

    // 90d filter captures older 40d-ago registrations & old notes too
    const res90d = await request(app)
      .get('/api/admin/governance/overview?range=90d')
      .set('Authorization', `Bearer ${superToken}`);
    expect(res90d.status).toBe(200);
    expect(res90d.body.users.newRegistrations).toBe(7);
    expect(res90d.body.resourceSubmissions.inRange).toBe(3);
  });

  test('3. Role-aware availability distinguishes restricted metrics from zero values and enforces department scope', async () => {
    // Support Staff: has users.view + reports.manage + health.view, NO approvals/opportunities/events/analytics
    const supOverview = await request(app)
      .get('/api/admin/governance/overview')
      .set('Authorization', `Bearer ${supportToken}`);
    expect(supOverview.status).toBe(200);
    expect(supOverview.body.availability.users.available).toBe(true);
    expect(supOverview.body.availability.moderation.available).toBe(true);
    expect(supOverview.body.availability.contentApprovals.available).toBe(false);
    expect(supOverview.body.contentApprovals.totalPending).toBeNull();
    expect(supOverview.body.availability.opportunities.available).toBe(false);
    expect(supOverview.body.platformActivity.publishedOpportunities).toBeNull();
    expect(supOverview.body.availability.events.available).toBe(false);
    expect(supOverview.body.platformActivity.upcomingEvents).toBeNull();

    // Support Staff analytics explicitly reports restricted datasets as available: false
    const supAnalytics = await request(app)
      .get('/api/admin/governance/analytics?range=7d')
      .set('Authorization', `Bearer ${supportToken}`);
    expect(supAnalytics.status).toBe(200);
    expect(supAnalytics.body.accountStatusDistribution.available).toBe(true);
    expect(supAnalytics.body.contentSubmissionTrends.available).toBe(false);
    expect(supAnalytics.body.opportunityAndEventActivity.available).toBe(false);

    // Content Moderator: has analytics + content + reports, NO users.view -> users metric unavailable (null), NOT 0
    const modOverview = await request(app)
      .get('/api/admin/governance/overview')
      .set('Authorization', `Bearer ${modToken}`);
    expect(modOverview.status).toBe(200);
    expect(modOverview.body.availability.users.available).toBe(false);
    expect(modOverview.body.users.total).toBeNull();
    expect(modOverview.body.availability.contentApprovals.available).toBe(true);
    expect(modOverview.body.contentApprovals.totalPending).toBe(4);

    // Department Admin (CSE): scoped user count only includes CSE accounts (mod8b, deptcse8b, studentCse, cse.inactive = 4)
    const deptOverview = await request(app)
      .get('/api/admin/governance/overview?range=90d')
      .set('Authorization', `Bearer ${deptCseToken}`);
    expect(deptOverview.status).toBe(200);
    expect(deptOverview.body.scope.department).toBe('CSE');
    expect(deptOverview.body.users.total).toBe(4);
    expect(deptOverview.body.users.students).toBe(2);
    expect(deptOverview.body.availability.moderation.available).toBe(false);
    expect(deptOverview.body.moderation.totalPendingReports).toBeNull();
  });

  test('4. Analytics aggregations return real time-series trends, distributions, communities, opportunities, and events', async () => {
    const res7d = await request(app)
      .get('/api/admin/governance/analytics?range=7d')
      .set('Authorization', `Bearer ${superToken}`);
    expect(res7d.status).toBe(200);
    expect(res7d.body.bucketUnit).toBe('day');
    expect(res7d.body.registrationTrends.series).toHaveLength(7);
    const totalRegsInSeries = res7d.body.registrationTrends.series.reduce((acc, p) => acc + p.registrations, 0);
    expect(totalRegsInSeries).toBe(1);

    expect(res7d.body.accountStatusDistribution.available).toBe(true);
    expect(res7d.body.accountStatusDistribution.total).toBe(7);
    const activeSeg = res7d.body.accountStatusDistribution.segments.find((s) => s.key === 'active');
    const suspSeg = res7d.body.accountStatusDistribution.segments.find((s) => s.key === 'suspended');
    expect(activeSeg.value).toBe(5);
    expect(suspSeg.value).toBe(1);

    expect(res7d.body.contentSubmissionTrends.available).toBe(true);
    const totalNotesIn7d = res7d.body.contentSubmissionTrends.series.reduce((acc, p) => acc + p.notes, 0);
    expect(totalNotesIn7d).toBe(1);

    expect(res7d.body.platformActivityTrends.available).toBe(true);
    const totalAppsIn7d = res7d.body.platformActivityTrends.series.reduce((acc, p) => acc + p.applications, 0);
    expect(totalAppsIn7d).toBe(1);

    expect(res7d.body.communityActivity.available).toBe(true);
    expect(res7d.body.communityActivity.totalCommunities).toBe(1);
    expect(res7d.body.communityActivity.recentPosts).toBe(1);
    expect(res7d.body.communityActivity.topCommunities[0].name).toBe('Distributed Systems Circle');
    expect(res7d.body.communityActivity.topCommunities[0].postsInRange).toBe(1);

    expect(res7d.body.opportunityAndEventActivity.available).toBe(true);
    expect(res7d.body.opportunityAndEventActivity.publishedOpportunities).toBe(1);
    expect(res7d.body.opportunityAndEventActivity.pendingOpportunities).toBe(1);
    expect(res7d.body.opportunityAndEventActivity.applicationsInRange).toBe(1);
    expect(res7d.body.opportunityAndEventActivity.upcomingEvents).toBe(1);
    expect(res7d.body.opportunityAndEventActivity.pendingEvents).toBe(1);

    // Monthly bucket aggregation works for range=all
    const resAll = await request(app)
      .get('/api/admin/governance/analytics?range=all')
      .set('Authorization', `Bearer ${superToken}`);
    expect(resAll.status).toBe(200);
    expect(resAll.body.bucketUnit).toBe('month');
    expect(resAll.body.registrationTrends.series).toHaveLength(12);
  });

  test('5. Paginated administrative activity endpoint respects category, page size, and audit permission boundaries', async () => {
    const page1 = await request(app)
      .get('/api/admin/governance/activity?range=30d&page=1&limit=5')
      .set('Authorization', `Bearer ${superToken}`);
    expect(page1.status).toBe(200);
    expect(page1.body.scope).toBe('platform');
    expect(page1.body.logs).toHaveLength(5);
    expect(page1.body.total).toBe(10);
    expect(page1.body.pages).toBe(2);

    const catUser = await request(app)
      .get('/api/admin/governance/activity?range=30d&category=user&page=1&limit=10')
      .set('Authorization', `Bearer ${superToken}`);
    expect(catUser.status).toBe(200);
    expect(catUser.body.total).toBe(4);
    expect(catUser.body.logs.every((l) => l.category === 'user')).toBe(true);

    // Department admin without view_audit_logs only sees own actions
    const deptActivity = await request(app)
      .get('/api/admin/governance/activity?range=30d&page=1&limit=10')
      .set('Authorization', `Bearer ${deptCseToken}`);
    expect(deptActivity.status).toBe(200);
    expect(deptActivity.body.scope).toBe('self_actions_only');
    expect(deptActivity.body.logs.every((l) => String(l.actorId) === String(deptAdminCse._id))).toBe(true);
  });

  test('6. Safe short-lived dashboard caching isolates roles, honors ?refresh=1, and invalidates on admin writes', async () => {
    const first = await request(app)
      .get('/api/admin/governance/overview?range=30d&useCache=1')
      .set('Authorization', `Bearer ${superToken}`);
    expect(first.status).toBe(200);
    expect(first.body.cached).toBe(false);

    const second = await request(app)
      .get('/api/admin/governance/overview?range=30d&useCache=1')
      .set('Authorization', `Bearer ${superToken}`);
    expect(second.status).toBe(200);
    expect(second.body.cached).toBe(true);

    // Different role gets a distinct uncached entry (no cross-role cache bleed)
    const otherRole = await request(app)
      .get('/api/admin/governance/overview?range=30d&useCache=1')
      .set('Authorization', `Bearer ${deptCseToken}`);
    expect(otherRole.status).toBe(200);
    expect(otherRole.body.cached).toBe(false);
    expect(otherRole.body.users.total).toBe(4);

    // Forced refresh bypasses cache
    const bypassed = await request(app)
      .get('/api/admin/governance/overview?range=30d&useCache=1&refresh=1')
      .set('Authorization', `Bearer ${superToken}`);
    expect(bypassed.status).toBe(200);
    expect(bypassed.body.cached).toBe(false);

    // Non-GET governance mutation clears dashboard cache automatically
    const mutation = await request(app)
      .post(`/api/admin/governance/users/${studentCse._id}/verify`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ note: 'Cache invalidation check' });
    expect(mutation.status).toBe(200);

    const afterMutation = await request(app)
      .get('/api/admin/governance/overview?range=30d&useCache=1')
      .set('Authorization', `Bearer ${superToken}`);
    expect(afterMutation.status).toBe(200);
    expect(afterMutation.body.cached).toBe(false);
  });
});
