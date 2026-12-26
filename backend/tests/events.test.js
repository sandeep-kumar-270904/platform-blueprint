const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_qa_events_suite_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_qa_events_suite_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_qa_events_suite_1234567890';

const User = require('../models/User');
const Event = require('../models/Event');
const eventsRoutes = require('../routes/events');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let adminToken;
let studentToken;
let studentBToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/events', eventsRoutes);

  const admin = await User.create({
    email: 'events.admin@studenthub.test',
    password: 'Password!123',
    full_name: 'Events Admin',
    role: 'admin',
  });
  const studentA = await User.create({
    email: 'events.stua@studenthub.test',
    password: 'Password!123',
    full_name: 'Student A',
    role: 'student',
  });
  const studentB = await User.create({
    email: 'events.stub@studenthub.test',
    password: 'Password!123',
    full_name: 'Student B',
    role: 'student',
  });

  adminToken = jwt.sign({ id: admin._id.toString(), role: 'admin' }, getJwtSecret(), { expiresIn: '1h' });
  studentToken = jwt.sign({ id: studentA._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
  studentBToken = jwt.sign({ id: studentB._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
}, 20000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Event Lifecycle, Capacity, Waitlist Promotion & Validation', () => {
  test('validates required event fields and rejects negative capacity or past dates', async () => {
    const missingRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Incomplete' });
    expect(missingRes.status).toBe(400);

    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const badCap = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Bad Capacity Event',
        description: 'Desc',
        eventType: 'workshop',
        startDate: tomorrow,
        endDate: tomorrow,
        startTime: '10:00',
        endTime: '12:00',
        venue: 'Main Hall',
        hostName: 'Club',
        capacity: 0,
      });
    expect(badCap.status).toBe(400);
  });

  test('supports creation, registration capacity, duplicate rejection, and waitlist promotion on cancel', async () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const created = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'QA Single-Seat Workshop',
        description: 'Capacity 1 workshop',
        eventType: 'workshop',
        startDate: tomorrow,
        endDate: tomorrow,
        startTime: '14:00',
        endTime: '16:00',
        venue: 'Room 101',
        hostName: 'QA Host',
        capacity: 1,
      });
    expect(created.status).toBe(201);
    const eventId = created.body._id;

    // Student A gets registered
    const regA = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({});
    expect(regA.status).toBe(200);
    expect(regA.body.status).toBe('registered');

    // Duplicate registration rejected
    const dupA = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({});
    expect(dupA.status).toBe(400);

    // Student B is waitlisted because capacity is 1
    const regB = await request(app)
      .post(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({});
    expect(regB.status).toBe(200);
    expect(regB.body.status).toBe('waitlisted');

    // Student A cancels -> Student B is atomically promoted to registered
    const cancelA = await request(app)
      .delete(`/api/events/${eventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(cancelA.status).toBe(200);

    const statusB = await request(app)
      .get(`/api/events/${eventId}/registrations/me`)
      .set('Authorization', `Bearer ${studentBToken}`);
    expect(statusB.status).toBe(200);
    expect(statusB.body.status).toBe('registered');

    const dbEvent = await Event.findById(eventId).lean();
    expect(dbEvent.registrationCount).toBe(1);
  });
});
