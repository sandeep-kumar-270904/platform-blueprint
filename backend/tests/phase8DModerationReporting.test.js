const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_phase8d_jwt_secret_1234567890abcdef';
process.env.JWT_REFRESH_SECRET = 'test_phase8d_refresh_secret_1234567890';
process.env.SESSION_SECRET = 'test_phase8d_session_secret_1234567890';
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const User = require('../models/User');
const Note = require('../models/Note');
const LearningResource = require('../models/LearningResource');
const Community = require('../models/Community');
const CommunityPost = require('../models/CommunityPost');
const Event = require('../models/Event');
const Job = require('../models/Job');
const InterviewExperience = require('../models/InterviewExperience');
const GovernanceReport = require('../models/GovernanceReport');

const adminGovernanceRoutes = require('../routes/adminGovernance');
const notesRoutes = require('../routes/notes');
const communitiesRoutes = require('../routes/communities');
const opportunitiesRoutes = require('../routes/opportunities');
const interviewRoutes = require('../routes/interviewExperiences');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;

let superAdmin;
let contentMod;
let communityMod;
let student1;
let student2;

let superToken;
let contentModToken;
let commModToken;
let student1Token;
let student2Token;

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
  app.use('/api/notes', notesRoutes);
  app.use('/api/communities', communitiesRoutes);
  app.use('/api/opportunities', opportunitiesRoutes);
  app.use('/api/interview-experiences', interviewRoutes);

  superAdmin = await User.create({
    email: 'super8d@studenthub.test',
    password: 'Password!123',
    full_name: 'Super Admin 8D',
    role: 'admin',
    adminRole: 'super',
    governanceRole: 'super_admin',
    department: 'ADMIN',
  });

  contentMod = await User.create({
    email: 'cmod8d@studenthub.test',
    password: 'Password!123',
    full_name: 'Content Mod 8D',
    role: 'admin',
    adminRole: 'moderator',
    governanceRole: 'content_moderator',
    department: 'CSE',
  });

  communityMod = await User.create({
    email: 'commmod8d@studenthub.test',
    password: 'Password!123',
    full_name: 'Community Mod 8D',
    role: 'admin',
    governanceRole: 'community_moderator',
    department: 'CSE',
  });

  student1 = await User.create({
    email: 'stu1.8d@studenthub.test',
    password: 'Password!123',
    full_name: 'Student One 8D',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
  });

  student2 = await User.create({
    email: 'stu2.8d@studenthub.test',
    password: 'Password!123',
    full_name: 'Student Two 8D',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
  });

  superToken = signToken(superAdmin);
  contentModToken = signToken(contentMod);
  commModToken = signToken(communityMod);
  student1Token = signToken(student1);
  student2Token = signToken(student2);
}, 25000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 25000);

describe('Phase 8D: Content Moderation and Reporting Center', () => {
  test('1. Student reporting validates evidence URLs, prevents duplicates & mirrors module reports into unified center', async () => {
    // Reject unsafe protocol in evidenceReferences
    const badEvidence = await request(app)
      .post('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        category: 'harassment',
        targetType: 'user',
        targetId: String(student2._id),
        targetUserId: String(student2._id),
        reason: 'Unsafe link check',
        evidenceReferences: ['javascript:alert(1)'],
      });
    expect(badEvidence.status).toBe(400);

    // Valid report with category abusive_behavior + evidence reference succeeds
    const okRep = await request(app)
      .post('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        category: 'abusive_behavior',
        targetType: 'user',
        targetId: String(student2._id),
        targetUserId: String(student2._id),
        targetTitle: 'Student Two 8D',
        reason: 'Repeated abusive comments',
        details: 'Occurred during peer review discussion',
        evidenceReferences: ['https://example.com/screenshot-1.png'],
      });
    expect(okRep.status).toBe(201);
    expect(okRep.body.evidenceReferences).toEqual(['https://example.com/screenshot-1.png']);

    // Duplicate open report blocked with 429
    const dupRep = await request(app)
      .post('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        category: 'harassment',
        targetType: 'user',
        targetId: String(student2._id),
        reason: 'Duplicate try',
      });
    expect(dupRep.status).toBe(429);

    // Self-report blocked
    const selfRep = await request(app)
      .post('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        category: 'spam',
        targetType: 'user',
        targetId: String(student1._id),
        targetUserId: String(student1._id),
        reason: 'Self report',
      });
    expect(selfRep.status).toBe(400);

    // Module-native opportunity report mirrors into GovernanceReport automatically
    const job = await Job.create({
      title: 'Suspicious Unpaid Role',
      description: 'Test opportunity listing',
      company: { name: 'Mystery Corp' },
      status: 'published',
      postedBy: superAdmin._id,
    });
    const jobReportRes = await request(app)
      .post(`/api/opportunities/${job._id}/report`)
      .set('Authorization', `Bearer ${student2Token}`)
      .send({ reason: 'fraud_scam', details: 'Asked for upfront payment' });
    expect(jobReportRes.status).toBe(201);

    const mirrored = await GovernanceReport.findOne({ targetType: 'opportunity', targetId: String(job._id) }).lean();
    expect(mirrored).toBeTruthy();
    expect(mirrored.category).toBe('misleading_opportunity');
    expect(mirrored.priority).toBe('high');
  });

  test('2. Report queue supports search, category/targetType/priority filters, sorting, pagination & full lifecycle transitions', async () => {
    // Student access rejected
    const denyStudent = await request(app)
      .get('/api/admin/governance/reports')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(denyStudent.status).toBe(403);

    // Filter + search + sort by priority + pagination
    const queueRes = await request(app)
      .get('/api/admin/governance/reports?sort=priority&page=1&limit=1')
      .set('Authorization', `Bearer ${contentModToken}`);
    expect(queueRes.status).toBe(200);
    expect(queueRes.body.reports).toHaveLength(1);
    expect(queueRes.body.total).toBeGreaterThanOrEqual(2);
    expect(queueRes.body.reports[0].priority).toBe('high');
    expect(queueRes.body.reports[0].reporter.label).toMatch(/^Verified Reporter #/);

    const searchUserRep = await request(app)
      .get('/api/admin/governance/reports?targetType=user&q=abusive')
      .set('Authorization', `Bearer ${contentModToken}`);
    expect(searchUserRep.status).toBe(200);
    expect(searchUserRep.body.reports).toHaveLength(1);
    const reportId = searchUserRep.body.reports[0]._id;

    // Report Detail inspection returns safe preview + evidenceReferences + masked reporter
    const detailRes = await request(app)
      .get(`/api/admin/governance/reports/${reportId}`)
      .set('Authorization', `Bearer ${contentModToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.report.evidenceReferences).toContain('https://example.com/screenshot-1.png');
    expect(detailRes.body.targetPreview.title).toBe('Student Two 8D');
    expect(detailRes.body.report.reporter.label).toMatch(/^Verified Reporter #/);

    // Assign -> Escalate -> Resolve lifecycle
    const assignRes = await request(app)
      .patch(`/api/admin/governance/reports/${reportId}/lifecycle`)
      .set('Authorization', `Bearer ${contentModToken}`)
      .send({
        assignedModeratorId: contentMod._id.toString(),
        internalNote: 'Assigned for initial review.',
      });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.report.status).toBe('assigned');

    const escalateRes = await request(app)
      .patch(`/api/admin/governance/reports/${reportId}/lifecycle`)
      .set('Authorization', `Bearer ${contentModToken}`)
      .send({
        escalate: true,
        internalNote: 'Escalated due to pattern.',
      });
    expect(escalateRes.status).toBe(200);
    expect(escalateRes.body.report.status).toBe('action_required');
    expect(escalateRes.body.report.priority).toBe('high');

    const resolveRes = await request(app)
      .patch(`/api/admin/governance/reports/${reportId}/lifecycle`)
      .set('Authorization', `Bearer ${contentModToken}`)
      .send({
        status: 'resolved',
        resolutionSummary: 'User warned and post removed.',
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.report.status).toBe('resolved');
    expect(resolveRes.body.report.statusHistory.length).toBeGreaterThanOrEqual(4);
  });

  test('3. Content moderation enforces domain permissions, blocks self-approval, and reflects in student modules', async () => {
    const modOwnedNote = await Note.create({
      user_id: contentMod._id,
      title: 'Mod Own Study Note',
      subject: 'Algorithms',
      moderationStatus: 'pending',
    });

    const studentNote = await Note.create({
      user_id: student1._id,
      title: 'System Architecture Notes',
      subject: 'Systems',
      moderationStatus: 'pending',
    });

    const exp = await InterviewExperience.create({
      author: student1._id,
      companyName: 'CloudScale',
      role: 'Backend Intern',
      recruitmentType: 'internship',
      title: 'CloudScale Backend Round',
      outcome: 'Shared Advice',
      status: 'pending',
    });

    const comm = await Community.create({
      name: 'Archived Club Test',
      slug: 'archived-club-test',
      description: 'Community to be archived',
      category: 'Engineering',
      owner: student1._id,
      visibility: 'public',
      status: 'active',
    });

    const post = await CommunityPost.create({
      user_id: student1._id,
      communityId: comm._id,
      title: 'Check this guide',
      content: 'Public discussion post',
      status: 'active',
    });

    // community_moderator (lacks approve_resources / manage_events) CANNOT access notes or events queue (403)
    const commModNoteQueue = await request(app)
      .get('/api/admin/governance/content?type=note')
      .set('Authorization', `Bearer ${commModToken}`);
    expect(commModNoteQueue.status).toBe(403);

    // Non-super moderator CANNOT approve their own submission
    const selfApprove = await request(app)
      .post(`/api/admin/governance/content/note/${modOwnedNote._id}/moderate`)
      .set('Authorization', `Bearer ${contentModToken}`)
      .send({ action: 'approve' });
    expect(selfApprove.status).toBe(403);

    // Moderator removes student note -> public /api/notes excludes it immediately
    const removeNote = await request(app)
      .post(`/api/admin/governance/content/note/${studentNote._id}/moderate`)
      .set('Authorization', `Bearer ${contentModToken}`)
      .send({ action: 'remove', reason: 'Off-topic content' });
    expect(removeNote.status).toBe(200);
    expect(removeNote.body.status).toBe('removed');

    const publicNotes = await request(app).get('/api/notes');
    expect(publicNotes.status).toBe(200);
    expect(publicNotes.body.some((n) => String(n._id) === String(studentNote._id))).toBe(false);

    // Moderator approves InterviewExperience -> becomes visible in GET /api/interview-experiences
    const approveExp = await request(app)
      .post(`/api/admin/governance/content/interview_experience/${exp._id}/moderate`)
      .set('Authorization', `Bearer ${contentModToken}`)
      .send({ action: 'approve' });
    expect(approveExp.status).toBe(200);

    const publicExp = await request(app).get('/api/interview-experiences');
    expect(publicExp.status).toBe(200);
    expect(publicExp.body.experiences.some((e) => String(e._id) === String(exp._id))).toBe(true);

    // Community governance archive immediately removes community from /api/communities/discover
    const archiveComm = await request(app)
      .post(`/api/admin/governance/communities/${comm._id}/governance`)
      .set('Authorization', `Bearer ${commModToken}`)
      .send({ action: 'archive', reason: 'Inactive community' });
    expect(archiveComm.status).toBe(200);

    const publicComms = await request(app).get('/api/communities/discover');
    expect(publicComms.status).toBe(200);
    expect(publicComms.body.communities.some((c) => String(c._id) === String(comm._id))).toBe(false);

    // Content detail endpoint returns item preview & moderation audit history
    const contentDetail = await request(app)
      .get(`/api/admin/governance/content/note/${studentNote._id}`)
      .set('Authorization', `Bearer ${contentModToken}`);
    expect(contentDetail.status).toBe(200);
    expect(contentDetail.body.item.title).toBe('System Architecture Notes');
    expect(contentDetail.body.auditHistory.length).toBeGreaterThanOrEqual(1);

    // Community moderator CAN inspect and flag community_post
    const flagPost = await request(app)
      .post(`/api/admin/governance/content/community_post/${post._id}/moderate`)
      .set('Authorization', `Bearer ${commModToken}`)
      .send({ action: 'flag', reason: 'Flagged for community review' });
    expect(flagPost.status).toBe(200);
    expect(flagPost.body.status).toBe('hidden');

    const flaggedList = await request(app)
      .get('/api/admin/governance/content?type=community_post&status=flagged')
      .set('Authorization', `Bearer ${commModToken}`);
    expect(flaggedList.status).toBe(200);
    expect(flaggedList.body.items.some((i) => String(i._id) === String(post._id) && i.status === 'flagged')).toBe(true);
  });
});
