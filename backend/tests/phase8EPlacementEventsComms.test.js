const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_phase8e_jwt_secret_1234567890abcdef';
process.env.JWT_REFRESH_SECRET = 'test_phase8e_refresh_secret_1234567890';
process.env.SESSION_SECRET = 'test_phase8e_session_secret_1234567890';
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const User = require('../models/User');
const Job = require('../models/Job');
const PlacementDrive = require('../models/PlacementDrive');
const PlacementRegistration = require('../models/PlacementRegistration');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const PlatformAnnouncement = require('../models/PlatformAnnouncement');
const Notification = require('../models/Notification');
const NotificationPreference = require('../models/NotificationPreference');
const { GovernanceAuditLog } = require('../models/GovernanceAuditLog');

const adminGovernanceRoutes = require('../routes/adminGovernance');
const adminCareerOpportunitiesRoutes = require('../routes/adminCareerOpportunities');
const placementDrivesRoutes = require('../routes/placementDrives');
const opportunitiesRoutes = require('../routes/opportunities');
const eventsRoutes = require('../routes/events');
const { processScheduledAnnouncements } = require('../services/announcementDispatchService');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;

let placementAdmin;
let readOnlyPlacementAuditor;
let eventManager;
let contentModerator;
let studentCse;
let studentEce;
let studentOptedOut;

let placementToken;
let readOnlyAuditorToken;
let eventManagerToken;
let contentModToken;
let studentCseToken;
let studentEceToken;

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
  app.use('/api/admin/career-opportunities', adminCareerOpportunitiesRoutes);
  app.use('/api/placement-drives', placementDrivesRoutes);
  app.use('/api/opportunities', opportunitiesRoutes);
  app.use('/api/events', eventsRoutes);

  placementAdmin = await User.create({
    username: 'p8e_placement_admin',
    email: 'p8e_placement@studenthub.test',
    password: 'Password!123',
    full_name: 'Placement Cell Head',
    role: 'student',
    governanceRole: 'placement_admin',
    department: 'CSE',
  });

  readOnlyPlacementAuditor = await User.create({
    username: 'p8e_auditor',
    email: 'p8e_auditor@studenthub.test',
    password: 'Password!123',
    full_name: 'Placement Auditor',
    role: 'student',
    governanceRole: 'support_staff',
    customPermissions: ['view_placement_applications'],
    department: 'CSE',
  });

  eventManager = await User.create({
    username: 'p8e_event_mgr',
    email: 'p8e_event@studenthub.test',
    password: 'Password!123',
    full_name: 'Campus Event Manager',
    role: 'student',
    governanceRole: 'event_manager',
    department: 'ECE',
  });

  contentModerator = await User.create({
    username: 'p8e_content_mod',
    email: 'p8e_mod@studenthub.test',
    password: 'Password!123',
    full_name: 'Content Mod',
    role: 'student',
    governanceRole: 'content_moderator',
    department: 'CSE',
  });

  studentCse = await User.create({
    username: 'p8e_student_cse',
    email: 'p8e_cse@studenthub.test',
    password: 'Password!123',
    full_name: 'Alice CSE',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
    academicYear: '4th Year',
    batch: 'Class of 2027',
    institutionVerified: true,
    graduation_year: 2027,
  });

  studentEce = await User.create({
    username: 'p8e_student_ece',
    email: 'p8e_ece@studenthub.test',
    password: 'Password!123',
    full_name: 'Bob ECE',
    role: 'student',
    governanceRole: 'student',
    department: 'ECE',
    academicYear: '3rd Year',
    batch: 'Class of 2028',
    institutionVerified: true,
    graduation_year: 2028,
  });

  studentOptedOut = await User.create({
    username: 'p8e_student_optout',
    email: 'p8e_optout@studenthub.test',
    password: 'Password!123',
    full_name: 'Charlie OptOut',
    role: 'student',
    governanceRole: 'student',
    department: 'CSE',
    academicYear: '4th Year',
    batch: 'Class of 2027',
    institutionVerified: true,
    graduation_year: 2027,
  });

  await NotificationPreference.create({
    user_id: studentOptedOut._id,
    toggles: {
      phase8: {
        placement_announcements: false,
      },
    },
  });

  placementToken = signToken(placementAdmin);
  readOnlyAuditorToken = signToken(readOnlyPlacementAuditor);
  eventManagerToken = signToken(eventManager);
  contentModToken = signToken(contentModerator);
  studentCseToken = signToken(studentCse);
  studentEceToken = signToken(studentEce);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Phase 8E: Placement, Events & Communication Administration', () => {
  test('1. Placement RBAC protects confidential applications and enforces write vs read separation', async () => {
    // Student and Event Manager cannot create drives
    const studentCreate = await request(app)
      .post('/api/placement-drives')
      .set('Authorization', `Bearer ${studentCseToken}`)
      .send({ company: 'Unauthorized Corp', role: 'Dev', description: 'Test', applicationDeadline: '2027-06-01' });
    expect(studentCreate.status).toBe(403);

    const readOnlyCreate = await request(app)
      .post('/api/placement-drives')
      .set('Authorization', `Bearer ${readOnlyAuditorToken}`)
      .send({ company: 'ReadOnly Corp', role: 'Dev', description: 'Test', applicationDeadline: '2027-06-01' });
    expect(readOnlyCreate.status).toBe(403);

    // Placement Admin creates drive
    const createRes = await request(app)
      .post('/api/placement-drives')
      .set('Authorization', `Bearer ${placementToken}`)
      .send({
        company: 'Vertex Cloud',
        role: 'Backend Intern',
        description: 'Campus placement drive for backend engineers.',
        applicationDeadline: '2027-07-01',
        eligibleDepartments: ['CSE'],
        rounds: [{ name: 'Online Assessment', stageType: 'coding_round', status: 'active' }],
      });
    expect(createRes.status).toBe(201);
    const driveId = createRes.body.drive._id;

    // Seed confidential student registration
    const reg = await PlacementRegistration.create({
      driveId,
      studentId: studentCse._id,
      status: 'registered',
      currentRoundNumber: 1,
    });

    // Event manager, content moderator, and other students CANNOT view confidential drive registrations or export
    const forbiddenEvtMgr = await request(app)
      .get(`/api/placement-drives/${driveId}/registrations`)
      .set('Authorization', `Bearer ${eventManagerToken}`);
    expect(forbiddenEvtMgr.status).toBe(403);

    const forbiddenStudentExport = await request(app)
      .get(`/api/placement-drives/${driveId}/export`)
      .set('Authorization', `Bearer ${studentEceToken}`);
    expect(forbiddenStudentExport.status).toBe(403);

    // Read-only auditor with view_placement_applications CAN view registrations, CANNOT mutate outcomes
    const auditorView = await request(app)
      .get(`/api/placement-drives/${driveId}/registrations`)
      .set('Authorization', `Bearer ${readOnlyAuditorToken}`);
    expect(auditorView.status).toBe(200);
    expect(auditorView.body.registrations).toHaveLength(1);

    const auditorMutate = await request(app)
      .patch(`/api/placement-drives/${driveId}/registrations/${reg._id}`)
      .set('Authorization', `Bearer ${readOnlyAuditorToken}`)
      .send({ status: 'selected' });
    expect(auditorMutate.status).toBe(403);

    // Placement Admin updates round schedule & notifies candidate
    const roundsRes = await request(app)
      .patch(`/api/placement-drives/${driveId}/rounds`)
      .set('Authorization', `Bearer ${placementToken}`)
      .send({
        rounds: [
          { roundNumber: 1, name: 'Online Coding Round', stageType: 'coding_round', scheduledAt: '2027-07-05T10:00:00.000Z', locationOrLink: 'Hall B', status: 'active' },
          { roundNumber: 2, name: 'Technical Interview', stageType: 'technical_interview', status: 'upcoming' },
        ],
        notifyStudents: true,
      });
    expect(roundsRes.status).toBe(200);
    expect(roundsRes.body.drive.rounds).toHaveLength(2);
    expect(roundsRes.body.drive.rounds[0].locationOrLink).toBe('Hall B');

    const roundNotif = await Notification.findOne({ userId: studentCse._id, type: 'placement_drive_announcement' });
    expect(roundNotif).toBeTruthy();
  });

  test('2. Opportunity approval lifecycle maintains publication history & isolates unpublished items', async () => {
    const pendingJob = await Job.create({
      title: 'Systems Analyst Trainee',
      company: { name: 'Nordic Tech', verified: false },
      description: 'Systems engineering role.',
      status: 'pending_review',
      sourceType: 'recruiter',
      postedBy: studentEce._id,
    });

    // Public API must NOT list pending_review opportunities
    const publicBefore = await request(app).get('/api/opportunities');
    expect(publicBefore.status).toBe(200);
    expect(publicBefore.body.jobs.some((j) => String(j._id) === String(pendingJob._id))).toBe(false);

    // Student & Event Manager cannot manage opportunities
    const deniedStudent = await request(app)
      .get('/api/admin/career-opportunities/jobs')
      .set('Authorization', `Bearer ${studentCseToken}`);
    expect(deniedStudent.status).toBe(403);

    const deniedEvtMgr = await request(app)
      .patch(`/api/admin/career-opportunities/jobs/${pendingJob._id}`)
      .set('Authorization', `Bearer ${eventManagerToken}`)
      .send({ status: 'published' });
    expect(deniedEvtMgr.status).toBe(403);

    // Rejection requires a reason
    const rejectNoReason = await request(app)
      .patch(`/api/admin/career-opportunities/jobs/${pendingJob._id}`)
      .set('Authorization', `Bearer ${placementToken}`)
      .send({ status: 'rejected' });
    expect(rejectNoReason.status).toBe(400);

    // Placement Admin configures eligibility, verifies organization, approves, then publishes
    const approveRes = await request(app)
      .patch(`/api/admin/career-opportunities/jobs/${pendingJob._id}`)
      .set('Authorization', `Bearer ${placementToken}`)
      .send({
        status: 'approved',
        eligibility: { departments: ['CSE'], minCgpa: 7.5, maxBacklogs: 0 },
        verification: { level: 'verified_organization', officialSourceUrl: 'https://nordic.example/careers' },
        reason: 'Verified against placement MOU',
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.job.status).toBe('approved');
    expect(approveRes.body.job.company.verified).toBe(true);

    const publishRes = await request(app)
      .patch(`/api/admin/career-opportunities/jobs/${pendingJob._id}`)
      .set('Authorization', `Bearer ${placementToken}`)
      .send({ status: 'published', reason: 'Opened for 2027 batch' });
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.job.publicationHistory).toHaveLength(2);

    // Now visible publicly
    const publicAfter = await request(app).get('/api/opportunities');
    expect(publicAfter.body.jobs.some((j) => String(j._id) === String(pendingJob._id))).toBe(true);

    // Archive hides from public listing cleanly and preserves audit trail
    const archiveRes = await request(app)
      .patch(`/api/admin/career-opportunities/jobs/${pendingJob._id}`)
      .set('Authorization', `Bearer ${placementToken}`)
      .send({ status: 'archived', reason: 'Drive completed' });
    expect(archiveRes.status).toBe(200);

    const historyRes = await request(app)
      .get(`/api/admin/career-opportunities/jobs/${pendingJob._id}/history`)
      .set('Authorization', `Bearer ${placementToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.job.publicationHistory).toHaveLength(3);
  });

  test('3. Event Manager governs submissions, enforces capacity floor, oversees attendance, and sends event announcements', async () => {
    const evt = await Event.create({
      title: 'Annual Robotics Expo',
      description: 'Campus robotics showcase and demos.',
      eventType: 'tech_event',
      startDate: new Date(Date.now() + 5 * 86400000),
      endDate: new Date(Date.now() + 6 * 86400000),
      startTime: '10:00',
      endTime: '17:00',
      venue: 'Main Auditorium',
      hostName: 'Robotics Society',
      hostedBy: studentEce._id,
      status: 'pending_approval',
      capacity: 100,
      registrationCount: 2,
    });

    await EventRegistration.create([
      { eventId: evt._id, userId: studentCse._id, status: 'registered', checkedIn: true, checkedInAt: new Date() },
      { eventId: evt._id, userId: studentEce._id, status: 'approved', checkedIn: false },
    ]);

    // Unauthorized Content Moderator receives 403 on event governance
    const modDenied = await request(app)
      .get('/api/admin/governance/events')
      .set('Authorization', `Bearer ${contentModToken}`);
    expect(modDenied.status).toBe(403);

    // Capacity cannot be lowered below confirmed registrations (2)
    const badCap = await request(app)
      .patch(`/api/admin/governance/events/${evt._id}`)
      .set('Authorization', `Bearer ${eventManagerToken}`)
      .send({ capacity: 1 });
    expect(badCap.status).toBe(400);

    // Event Manager approves & updates capacity
    const approveEvt = await request(app)
      .patch(`/api/admin/governance/events/${evt._id}`)
      .set('Authorization', `Bearer ${eventManagerToken}`)
      .send({ status: 'approved', capacity: 150, waitlistEnabled: true });
    expect(approveEvt.status).toBe(200);
    expect(approveEvt.body.event.status).toBe('approved');
    expect(approveEvt.body.event.capacity).toBe(150);

    // Inspect attendance & registration roster
    const rosterRes = await request(app)
      .get(`/api/admin/governance/events/${evt._id}/registrations`)
      .set('Authorization', `Bearer ${eventManagerToken}`);
    expect(rosterRes.status).toBe(200);
    expect(rosterRes.body.summary.total).toBe(2);
    expect(rosterRes.body.summary.attended).toBe(1);

    // Send official event announcement
    const annRes = await request(app)
      .post(`/api/admin/governance/events/${evt._id}/announcements`)
      .set('Authorization', `Bearer ${eventManagerToken}`)
      .send({ title: 'Hall Gate Info', message: 'Use Gate 2 for hardware setup.' });
    expect(annRes.status).toBe(201);
    expect(annRes.body.recipientCount).toBe(2);

    const attendeeNotif = await Notification.findOne({ userId: studentCse._id, type: 'event_announcement' });
    expect(attendeeNotif).toBeTruthy();
  });

  test('4. Announcements target audiences without PII leaks, respect preferences, prevent duplicates, and execute scheduled dispatches', async () => {
    // Preview exposes aggregate count only, no emails or user objects
    const previewRes = await request(app)
      .post('/api/admin/governance/announcements/preview')
      .set('Authorization', `Bearer ${placementToken}`)
      .send({ targetAudience: { departments: ['CSE'], eligibleGroup: 'verified_students' } });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.matchingRecipientsCount).toBe(2); // studentCse + studentOptedOut (placementAdmin has verified=false)
    expect(previewRes.body.users).toBeUndefined();

    // Broadcast requires confirmation
    const unconfirmed = await request(app)
      .post('/api/admin/governance/announcements')
      .set('Authorization', `Bearer ${placementToken}`)
      .send({
        title: 'Unconfirmed Broadcast',
        message: 'Should fail without confirmation',
        category: 'placement',
        mode: 'send_now',
        confirmed: false,
      });
    expect(unconfirmed.status).toBe(400);

    // Targeted placement announcement respects studentOptedOut's phase8.placement_announcements: false preference
    const sendRes = await request(app)
      .post('/api/admin/governance/announcements')
      .set('Authorization', `Bearer ${placementToken}`)
      .send({
        title: 'CSE Placement Briefing',
        message: 'Mandatory briefing for CSE 2027 batch.',
        category: 'placement',
        priority: 'important',
        timezone: 'Asia/Kolkata',
        targetAudience: { departments: ['CSE'], eligibleGroup: 'verified_students' },
        mode: 'send_now',
        confirmed: true,
      });
    expect(sendRes.status).toBe(201);
    const ann = sendRes.body.announcement;
    expect(ann.recipientCount).toBe(2);
    expect(ann.deliveredCount).toBe(1);
    expect(ann.skippedPreferenceCount).toBe(1);
    expect(ann.failedCount).toBe(0);

    // Verify notification exists ONLY for studentCse (not optedOut, not ECE)
    const cseNotifs = await Notification.find({ userId: studentCse._id, dedupKey: `announcement_${ann._id}` });
    const optOutNotifs = await Notification.find({ userId: studentOptedOut._id, dedupKey: `announcement_${ann._id}` });
    const eceNotifs = await Notification.find({ userId: studentEce._id, dedupKey: `announcement_${ann._id}` });
    expect(cseNotifs).toHaveLength(1);
    expect(optOutNotifs).toHaveLength(0);
    expect(eceNotifs).toHaveLength(0);

    // Retrying must NEVER duplicate notification for studentCse
    const retryRes = await request(app)
      .post(`/api/admin/governance/announcements/${ann._id}/retry`)
      .set('Authorization', `Bearer ${placementToken}`);
    expect(retryRes.status).toBe(200);
    const cseNotifsAfterRetry = await Notification.find({ userId: studentCse._id, dedupKey: `announcement_${ann._id}` });
    expect(cseNotifsAfterRetry).toHaveLength(1);

    // Past schedule rejected by API, valid future schedule allowed, and due scheduled doc dispatched once by cron worker
    const pastSchedule = await request(app)
      .post('/api/admin/governance/announcements')
      .set('Authorization', `Bearer ${placementToken}`)
      .send({
        title: 'Past Date',
        message: 'Invalid past schedule',
        mode: 'schedule',
        scheduledFor: '2020-01-01T00:00:00.000Z',
      });
    expect(pastSchedule.status).toBe(400);

    const dueScheduled = await PlatformAnnouncement.create({
      title: 'ECE Workshop Reminder',
      message: 'Automated scheduled dispatch test.',
      category: 'event',
      priority: 'info',
      timezone: 'UTC',
      targetAudience: { departments: ['ECE'], eligibleGroup: 'verified_students' },
      status: 'scheduled',
      scheduledFor: new Date(Date.now() - 5000),
      createdBy: eventManager._id,
    });

    const processed = await processScheduledAnnouncements();
    expect(processed).toHaveLength(1);
    expect(processed[0].status).toBe('sent');
    expect(processed[0].deliveredCount).toBe(1);

    // Second cron pass does nothing and never duplicates
    const secondPass = await processScheduledAnnouncements();
    expect(secondPass).toHaveLength(0);

    const auditCount = await GovernanceAuditLog.countDocuments({
      category: { $in: ['placement', 'event', 'announcement'] },
    });
    expect(auditCount).toBeGreaterThanOrEqual(4);
  });
});
