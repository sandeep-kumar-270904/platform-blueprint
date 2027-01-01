const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const Notification = require('../models/Notification');
const Note = require('../models/Note');
const StudyGroup = require('../models/StudyGroup');
const DirectMessage = require('../models/DirectMessage');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const Job = require('../models/Job');
const connectDB = require('../db');
const { getJwtSecret } = require('../config/secrets');
const notificationsRoutes = require('../routes/notifications');
const eventsRoutes = require('../routes/events');
const opportunitiesRoutes = require('../routes/opportunities');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    Notification.init(),
    Note.init(),
    StudyGroup.init(),
    DirectMessage.init(),
    Event.init(),
    EventRegistration.init(),
    Job.init(),
  ]);
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 10C Database Performance, Indexes, Pagination, Concurrency & Recovery', () => {
  test('critical queries use IXSCAN rather than COLLSCAN via Phase 10C compound indexes', async () => {
    const uid = new mongoose.Types.ObjectId();

    const notifPlan = await Notification.find({ userId: uid, isRead: false })
      .sort({ createdAt: -1 })
      .limit(20)
      .explain('executionStats');
    const notifWin = JSON.stringify(notifPlan.queryPlanner?.winningPlan || {});
    expect(notifWin).toContain('IXSCAN');
    expect(notifWin).not.toContain('COLLSCAN');

    const notePlan = await Note.find({ user_id: uid })
      .sort({ created_at: -1 })
      .limit(20)
      .explain('executionStats');
    const noteWin = JSON.stringify(notePlan.queryPlanner?.winningPlan || {});
    expect(noteWin).toContain('IXSCAN');
    expect(noteWin).not.toContain('COLLSCAN');

    const dmPlan = await DirectMessage.find({ participants: uid })
      .sort({ 'lastMessage.sentAt': -1, updated_at: -1 })
      .limit(20)
      .explain('executionStats');
    const dmWin = JSON.stringify(dmPlan.queryPlanner?.winningPlan || {});
    expect(dmWin).toContain('IXSCAN');
    expect(dmWin).not.toContain('COLLSCAN');

    const sgPlan = await StudyGroup.find({
      memberships: { $elemMatch: { user: uid, status: 'active' } },
    }).explain('executionStats');
    const sgWin = JSON.stringify(sgPlan.queryPlanner?.winningPlan || {});
    expect(sgWin).toContain('IXSCAN');
  });

  test('event registration enforces atomic capacity under concurrent requests without duplicates or oversubscription', async () => {
    const host = await User.create({
      email: 'db.host@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'DB Host',
      role: 'student',
    });

    const users = await Promise.all(
      [1, 2, 3].map((i) =>
        User.create({
          email: `db.racer${i}@studenthub.test`,
          password: 'StrongPassword#123',
          full_name: `Racer ${i}`,
          role: 'student',
        })
      )
    );

    const ev = await Event.create({
      title: 'Atomic Capacity Workshop',
      description: 'Concurrency capacity test event',
      eventType: 'workshop',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 90000000),
      startTime: '10:00',
      endTime: '12:00',
      venue: 'Main Auditorium',
      hostedBy: host._id,
      hostName: 'DB Host',
      status: 'approved',
      capacity: 1,
      registrationCount: 0,
      waitlistEnabled: false,
    });

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.io = null;
      next();
    });
    app.use('/api/events', eventsRoutes);

    const tokens = users.map((u) =>
      jwt.sign({ id: u._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' })
    );

    const responses = await Promise.all(
      tokens.map((tok) =>
        request(app)
          .post(`/api/events/${ev._id}/register`)
          .set('Authorization', `Bearer ${tok}`)
          .send({})
      )
    );

    const succeeded = responses.filter((r) => r.statusCode >= 200 && r.statusCode < 300);
    const rejected = responses.filter((r) => r.statusCode === 400);
    expect(succeeded).toHaveLength(1);
    expect(rejected).toHaveLength(2);

    const refreshed = await Event.findById(ev._id).lean();
    expect(refreshed.registrationCount).toBe(1);
    const regCount = await EventRegistration.countDocuments({ eventId: ev._id, status: 'registered' });
    expect(regCount).toBe(1);
  });

  test('notifications and opportunities enforce upper pagination limits cleanly', async () => {
    const u = await User.create({
      email: 'db.pager@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'DB Pager',
      role: 'student',
    });
    const tok = jwt.sign({ id: u._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

    await Notification.insertMany(
      Array.from({ length: 105 }, (_, idx) => ({
        userId: u._id,
        type: 'alert',
        message: `Notice ${idx}`,
      }))
    );

    await Job.insertMany(
      Array.from({ length: 55 }, (_, idx) => ({
        title: `Role ${idx}`,
        company: { name: 'Acme Test' },
        description: 'Software Engineering Internship',
        jobType: 'internship',
        workMode: 'remote',
        location: 'Remote',
        status: 'published',
      }))
    );

    const app = express();
    app.use('/api/notifications', notificationsRoutes);
    app.use('/api/opportunities', opportunitiesRoutes);

    const notifRes = await request(app)
      .get('/api/notifications?limit=5000&page=1')
      .set('Authorization', `Bearer ${tok}`);
    expect(notifRes.statusCode).toBe(200);
    expect(notifRes.body.notifications.length).toBeLessThanOrEqual(100);
    expect(notifRes.body.notifications.length).toBe(100);

    const oppRes = await request(app).get('/api/opportunities?limit=5000&page=1');
    expect(oppRes.statusCode).toBe(200);
    expect(oppRes.body.opportunities.length).toBe(50);
    expect(oppRes.body.total).toBeGreaterThanOrEqual(55);
  });

  test('isolated export/restore roundtrip preserves data integrity without exposing credentials in telemetry', async () => {
    const u = await User.create({
      email: 'db.restore@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Restore Parity User',
      role: 'student',
    });
    await Note.create({
      user_id: u._id,
      title: 'Distributed Systems Snapshot Note',
      subject: 'Systems',
      fileUrl: 'https://example.com/notes/ds.pdf',
      fileName: 'ds.pdf',
    });

    const exported = await Note.find({ user_id: u._id }).lean();
    expect(exported).toHaveLength(1);

    await Note.deleteMany({ user_id: u._id });
    expect(await Note.countDocuments({ user_id: u._id })).toBe(0);

    await Note.insertMany(exported);
    const restored = await Note.find({ user_id: u._id }).lean();
    expect(restored).toHaveLength(1);
    expect(restored[0].title).toBe('Distributed Systems Snapshot Note');

    const telemetry = connectDB.getDatabaseTelemetry();
    expect(telemetry.maxPoolSize).toBe(100);
    expect(JSON.stringify(telemetry)).not.toMatch(/mongodb\+srv|password/i);
  });
});
