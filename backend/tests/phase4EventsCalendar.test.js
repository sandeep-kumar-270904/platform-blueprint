const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.MOCK_EMAIL = 'true';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase4_events_calendar_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase4_events_12345';
process.env.SESSION_SECRET = 'test_session_secret_for_phase4_events_12345';

const User = require('../models/User');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const StudyGroup = require('../models/StudyGroup');
const GroupSession = require('../models/GroupSession');
const VirtualClassroom = require('../models/VirtualClassroom');
const Event = require('../models/Event');
const EventAttendance = require('../models/EventAttendance');
const EventRegistration = require('../models/EventRegistration');
const Notification = require('../models/Notification');

const eventsRoutes = require('../routes/events');
const calendarRoutes = require('../routes/calendar');
const remindersRoutes = require('../routes/reminders');
const searchRoutes = require('../routes/search');
const invitesRoutes = require('../routes/invites');
const dashboardRoutes = require('../routes/dashboard');
const settingsRoutes = require('../routes/settings');

let mongoServer;
let app;

const makeToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.set('onlineUsers', new Map());

  app.use('/api/events', eventsRoutes);
  app.use('/api/calendar', calendarRoutes);
  app.use('/api/reminders', remindersRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/invites', invitesRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/settings', settingsRoutes);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  const cols = mongoose.connection.collections;
  for (const k of Object.keys(cols)) {
    await cols[k].deleteMany({});
  }
});

describe('Phase 4: Events Lifecycle, Approval, QR Check-In, Unified Calendar & Reminders', () => {
  const seedUsers = async () => {
    const [organizer, student1, student2, outsider] = await Promise.all([
      User.create({
        username: 'evt_org',
        email: 'org@university.edu',
        password: 'Password123!',
        role: 'student',
        is_verified_host: true,
        full_name: 'Event Organizer',
      }),
      User.create({
        username: 'evt_stu1',
        email: 'stu1@university.edu',
        password: 'Password123!',
        role: 'student',
        full_name: 'Student One',
      }),
      User.create({
        username: 'evt_stu2',
        email: 'stu2@university.edu',
        password: 'Password123!',
        role: 'student',
        full_name: 'Student Two',
      }),
      User.create({
        username: 'evt_outsider',
        email: 'outsider@university.edu',
        password: 'Password123!',
        role: 'student',
        full_name: 'Eve Outsider',
      }),
    ]);
    return { organizer, student1, student2, outsider };
  };

  test('supports Draft -> Publish -> Postpone -> Cancel lifecycle, blocks mass assignment & cancelled registrations', async () => {
    const { organizer, student1, student2 } = await seedUsers();
    const orgToken = makeToken(organizer);
    const s1Token = makeToken(student1);
    const tomorrow = new Date(Date.now() + 86400000).toISOString();
    const dayAfter = new Date(Date.now() + 2 * 86400000).toISOString();

    // Unverified student cannot bypass pending_approval via mass assignment for public event
    const sneaky = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        title: 'Sneaky Unverified Public Event',
        description: 'Attempt mass assignment',
        eventType: 'workshop',
        startDate: tomorrow,
        endDate: tomorrow,
        startTime: '10:00',
        endTime: '12:00',
        venue: 'Hall A',
        hostName: 'Student One',
        status: 'approved',
        registrationCount: 50,
      });
    expect(sneaky.status).toBe(201);
    expect(sneaky.body.status).toBe('pending_approval');
    expect(sneaky.body.registrationCount).toBe(0);

    // Verified organizer creates a draft hybrid event
    const draftRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        title: 'Hybrid Cloud Bootcamp',
        description: 'Hands-on systems bootcamp',
        eventType: 'workshop',
        eventMode: 'hybrid',
        startDate: tomorrow,
        endDate: tomorrow,
        startTime: '14:00',
        endTime: '17:00',
        venue: 'Auditorium 2',
        meetingUrl: 'https://meet.studenthub.example/cloud',
        hostName: 'Cloud Club',
        draft: true,
        agenda: [{ time: '14:00', title: 'Kickoff', speakerName: 'Dr. Roy' }],
        speakers: [{ name: 'Dr. Roy', role: 'Architect' }],
      });
    expect(draftRes.status).toBe(201);
    expect(draftRes.body.lifecycleStatus).toBe('draft');
    const eventId = draftRes.body._id;

    // Draft hidden from non-host discovery & non-host GET /:id
    const outsiderGet = await request(app).get(`/api/events/${eventId}`).set('Authorization', `Bearer ${s1Token}`);
    expect(outsiderGet.status).toBe(403);

    // Publish event
    const pubRes = await request(app)
      .post(`/api/events/${eventId}/publish`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({});
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.event.status).toBe('approved');
    expect(pubRes.body.event.lifecycleStatus).toBe('upcoming');

    // Register student1
    const regRes = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({});
    expect(regRes.status).toBe(200);
    expect(regRes.body.status).toBe('registered');

    // Postpone / reschedule event -> notifies attendee & clears reminder flags
    const postRes = await request(app)
      .post(`/api/events/${eventId}/postpone`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ mode: 'rescheduled', startDate: dayAfter, endDate: dayAfter, startTime: '15:00', endTime: '18:00' });
    expect(postRes.status).toBe(200);
    expect(postRes.body.event.lifecycleStatus).toBe('rescheduled');

    // Cancel event -> marks cancelled, notifies attendee, blocks new registrations
    const cancelRes = await request(app)
      .post(`/api/events/${eventId}/cancel`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ reason: 'Speaker unavailable' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.event.lifecycleStatus).toBe('cancelled');

    const regAfterCancel = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${makeToken(student2)}`)
      .send({});
    expect(regAfterCancel.status).toBe(400);

    const notifs = await Notification.find({ userId: student1._id, type: 'event_cancelled' }).lean();
    expect(notifs.length).toBeGreaterThanOrEqual(1);
  });

  test('enforces approvalRequired, capacity, HMAC QR check-in anti-forgery, duplicate prevention & CSV export RBAC', async () => {
    const { organizer, student1, outsider } = await seedUsers();
    const orgToken = makeToken(organizer);
    const s1Token = makeToken(student1);
    const outToken = makeToken(outsider);
    const tomorrow = new Date(Date.now() + 86400000).toISOString();

    const evtRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        title: 'Selective Security Lab',
        description: 'Approval gated workshop',
        eventType: 'workshop',
        eventMode: 'in_person',
        venue: 'Cyber Lab',
        hostName: 'SecClub',
        startDate: tomorrow,
        endDate: tomorrow,
        startTime: '10:00',
        endTime: '12:00',
        capacity: 1,
        approvalRequired: true,
        registrationQuestions: [{ id: 'q1', label: 'Why attend?', required: true }],
      });
    expect(evtRes.status).toBe(201);
    const eventId = evtRes.body._id;

    // Missing required question answer is rejected
    const missingAns = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ answers: [] });
    expect(missingAns.status).toBe(400);

    // Valid registration enters pending state (pending user cannot mint QR check-in ticket yet)
    const regRes = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ answers: [{ questionId: 'q1', label: 'Why attend?', answer: 'Learn AppSec' }] });
    expect(regRes.status).toBe(200);
    expect(regRes.body.status).toBe('pending');
    const regId = regRes.body.registration._id;

    const pendingQr = await request(app).get(`/api/events/${eventId}/ticket-qr`).set('Authorization', `Bearer ${s1Token}`);
    expect(pendingQr.status).toBe(403);

    // Non-organizer cannot approve or view attendees CSV
    const badReview = await request(app)
      .post(`/api/events/${eventId}/registrations/${regId}/review`)
      .set('Authorization', `Bearer ${outToken}`)
      .send({ decision: 'approve' });
    expect(badReview.status).toBe(403);

    const badCsv = await request(app)
      .get(`/api/events/${eventId}/attendees?format=csv`)
      .set('Authorization', `Bearer ${outToken}`);
    expect(badCsv.status).toBe(403);

    // Organizer approves student1
    const approveRes = await request(app)
      .post(`/api/events/${eventId}/registrations/${regId}/review`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ decision: 'approve' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.registration.status).toBe('approved');

    // Approved student fetches signed HMAC QR ticket
    const qrRes = await request(app).get(`/api/events/${eventId}/ticket-qr`).set('Authorization', `Bearer ${s1Token}`);
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.qrToken).toMatch(/^sh_evt\./);

    // Tampered token rejected
    const tampered = await request(app)
      .post(`/api/events/${eventId}/checkin`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ token: `${qrRes.body.qrToken}000` });
    expect(tampered.status).toBe(400);

    // Valid token check-in succeeds & records EventAttendance
    const checkinRes = await request(app)
      .post(`/api/events/${eventId}/checkin`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ token: qrRes.body.qrToken });
    expect(checkinRes.status).toBe(200);
    expect(checkinRes.body.registration.checkedIn).toBe(true);
    expect(checkinRes.body.registration.status).toBe('attended');

    const attCount = await EventAttendance.countDocuments({ event_id: eventId, user_id: student1._id });
    expect(attCount).toBe(1);

    // Duplicate check-in prevented
    const dupCheckin = await request(app)
      .post(`/api/events/${eventId}/checkin`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ token: qrRes.body.qrToken });
    expect(dupCheckin.status).toBe(409);

    // Organizer CSV export succeeds
    const csvRes = await request(app)
      .get(`/api/events/${eventId}/attendees?format=csv`)
      .set('Authorization', `Bearer ${orgToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Student One');
    expect(csvRes.text).toContain('attended');
  });

  test('Unified Calendar aggregates Events, Classrooms, Study Group sessions & strictly private Personal Reminders; Search respects visibility', async () => {
    const { organizer, student1, outsider } = await seedUsers();
    const orgToken = makeToken(organizer);
    const s1Token = makeToken(student1);
    const outToken = makeToken(outsider);
    const tomorrow = new Date(Date.now() + 86400000);

    // Private Community Event
    const privComm = await Community.create({
      name: 'Robotics Guild',
      slug: 'robotics-guild',
      description: 'Private hardware community',
      category: 'Robotics',
      visibility: 'private',
      owner: organizer._id,
    });
    await CommunityMembership.create({ community: privComm._id, user: student1._id, role: 'member', status: 'active' });

    const commEvtRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${orgToken}`)
      .send({
        title: 'Secret Firmware Workshop',
        description: 'Only for robotics guild members',
        eventType: 'workshop',
        eventMode: 'online',
        visibility: 'community',
        communityId: privComm._id.toString(),
        startDate: tomorrow.toISOString(),
        endDate: tomorrow.toISOString(),
        startTime: '11:00',
        endTime: '12:30',
        hostName: 'Robotics Guild',
      });
    expect(commEvtRes.status).toBe(201);
    expect(commEvtRes.body.status).toBe('approved');
    const commEvtId = commEvtRes.body._id;

    // Study group + session + classroom
    const group = await StudyGroup.create({
      name: 'Kernel Pod',
      description: 'Kernel reading group',
      owner_id: student1._id,
      category: 'Systems',
      memberships: [{ user: student1._id, role: 'owner', status: 'active' }],
    });
    await GroupSession.create({
      group_id: group._id,
      creator_id: student1._id,
      title: 'Kernel Sync Session',
      scheduled_at: tomorrow,
      duration_minutes: 60,
    });
    await VirtualClassroom.create({
      host_id: student1._id,
      title: 'OS Study Sprint Room',
      scheduled_at: tomorrow,
      sessionCategory: 'study_room',
      studyRoomType: 'group',
      visibility: 'invite-only',
      join_code: 'RM778899',
      status: 'scheduled',
    });

    // Personal Reminder created by student1
    const remRes = await request(app)
      .post('/api/reminders')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        title: 'Submit OS Assignment',
        category: 'assignment',
        dueAt: tomorrow.toISOString(),
        reminderMinutesBefore: 30,
      });
    expect(remRes.status).toBe(201);
    const remId = remRes.body.reminder._id;

    // Outsider cannot modify or delete student1 reminder
    const badPatch = await request(app)
      .patch(`/api/reminders/${remId}`)
      .set('Authorization', `Bearer ${outToken}`)
      .send({ isCompleted: true });
    expect(badPatch.status).toBe(403);

    // Unified calendar for student1 shows all 4 source types
    const calRes = await request(app).get('/api/calendar/entries').set('Authorization', `Bearer ${s1Token}`);
    expect(calRes.status).toBe(200);
    const titles = calRes.body.entries.map((e) => e.title);
    expect(titles).toContain('Secret Firmware Workshop');
    expect(titles).toContain('Kernel Sync Session');
    expect(titles).toContain('OS Study Sprint Room');
    expect(titles).toContain('Submit OS Assignment');

    // Outsider calendar NEVER leaks private community workshop, group session, study room, or private reminder
    const outCalRes = await request(app).get('/api/calendar/entries').set('Authorization', `Bearer ${outToken}`);
    expect(outCalRes.status).toBe(200);
    const outTitles = outCalRes.body.entries.map((e) => e.title);
    expect(outTitles).not.toContain('Secret Firmware Workshop');
    expect(outTitles).not.toContain('Submit OS Assignment');

    // Search respects event visibility
    const memberSearch = await request(app).get('/api/search?q=Firmware').set('Authorization', `Bearer ${s1Token}`);
    expect(memberSearch.status).toBe(200);
    expect(memberSearch.body.events.some((e) => e._id === commEvtId)).toBe(true);

    const outSearch = await request(app).get('/api/search?q=Firmware').set('Authorization', `Bearer ${outToken}`);
    expect(outSearch.status).toBe(200);
    expect(outSearch.body.events.some((e) => e._id === commEvtId)).toBe(false);

    // ICS export includes reminder
    const icsRes = await request(app).get('/api/calendar/export.ics').set('Authorization', `Bearer ${s1Token}`);
    expect(icsRes.status).toBe(200);
    expect(icsRes.text).toContain('BEGIN:VCALENDAR');
    expect(icsRes.text).toContain('Submit OS Assignment');

    // Event invite creation & acceptance + Dashboard overview + Notification phase4 toggles
    const invCreate = await request(app)
      .post(`/api/events/${commEvtId}/invites`)
      .set('Authorization', `Bearer ${orgToken}`)
      .send({ targetUserId: outsider._id.toString() });
    expect(invCreate.status).toBe(201);

    const dashRes = await request(app).get('/api/dashboard/social-overview').set('Authorization', `Bearer ${s1Token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.eventsOverview).toBeDefined();
    expect(dashRes.body.eventsOverview.todayReminders.some((r) => r._id === remId)).toBe(true);

    const prefRes = await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ preferences: { toggles: { phase4: { event_reminders: false } } } });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.toggles.phase4.event_reminders).toBe(false);
    expect(prefRes.body.toggles.phase4.personal_reminders).toBe(true);
  });
});
