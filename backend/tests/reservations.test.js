const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_qa_reservations_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_qa_reservations_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_qa_reservations_1234567890';

const User = require('../models/User');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const eventsRoutes = require('../routes/events');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let admin;
let tokens = [];

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/events', eventsRoutes);

  admin = await User.create({
    email: 'race.admin@studenthub.test',
    password: 'Password!123',
    full_name: 'Race Admin',
    role: 'admin',
  });

  const users = await Promise.all(
    [1, 2, 3, 4, 5].map((n) =>
      User.create({
        email: `race.user${n}@studenthub.test`,
        password: 'Password!123',
        full_name: `Race User ${n}`,
        role: 'student',
      })
    )
  );
  tokens = users.map((u) => jwt.sign({ id: u._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' }));
}, 20000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Concurrency & Atomic Reservation Integrity', () => {
  test('5 simultaneous registrations against capacity=2 admit exactly 2 registered and waitlist 3 without overbooking', async () => {
    const tomorrow = new Date(Date.now() + 86400000);
    const ev = await Event.create({
      title: 'Concurrent Seat Test Event',
      description: 'Concurrency check',
      eventType: 'workshop',
      startDate: tomorrow,
      endDate: tomorrow,
      startTime: '10:00',
      endTime: '11:00',
      venue: 'Auditorium',
      hostName: 'Host',
      hostedBy: admin._id,
      status: 'approved',
      lifecycleStatus: 'upcoming',
      capacity: 2,
      registrationCount: 0,
    });

    const responses = await Promise.all(
      tokens.map((tok) =>
        request(app)
          .post(`/api/events/${ev._id}/register`)
          .set('Authorization', `Bearer ${tok}`)
          .send({})
      )
    );

    const registeredCount = responses.filter((r) => r.status === 200 && r.body.status === 'registered').length;
    const waitlistedCount = responses.filter((r) => r.status === 200 && r.body.status === 'waitlisted').length;
    expect(registeredCount).toBe(2);
    expect(waitlistedCount).toBe(3);

    const freshEvent = await Event.findById(ev._id).lean();
    expect(freshEvent.registrationCount).toBe(2);

    const dbRegs = await EventRegistration.countDocuments({ eventId: ev._id, status: 'registered' });
    expect(dbRegs).toBe(2);
  });
});
