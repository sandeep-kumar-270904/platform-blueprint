const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_route_ordering_regression_987654';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_route_ordering_987654';
process.env.SESSION_SECRET = 'test_session_secret_for_route_ordering_987654';

const User = require('../models/User');
const QuestionBank = require('../models/QuestionBank');
const hostelsRoutes = require('../routes/hostels');
const mentorsRoutes = require('../routes/mentors');
const quizzesRoutes = require('../routes/quizzes');
const scholarshipsRoutes = require('../routes/scholarships');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let token;
let user;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/hostels', hostelsRoutes);
  app.use('/api/mentors', mentorsRoutes);
  app.use('/api/quizzes', quizzesRoutes);
  app.use('/api/scholarships', scholarshipsRoutes);

  user = await User.create({
    email: 'route.order.tester@studenthub.test',
    password: 'StrongPassword!123',
    full_name: 'Route Order Tester',
    role: 'student',
  });

  token = jwt.sign({ id: user._id.toString(), role: user.role }, getJwtSecret(), { expiresIn: '1h' });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Route Ordering Regression (Static routes registered before /:id)', () => {
  test('GET /api/hostels/saved reaches the saved hostels handler instead of /:id', async () => {
    const res = await request(app)
      .get('/api/hostels/saved')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  test('GET /api/mentors/analytics reaches analytics handler (returns 404 mentor profile not found, not /:id CastError)', async () => {
    const res = await request(app)
      .get('/api/mentors/analytics')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Mentor profile not found');
  });

  test('GET /api/quizzes/leaderboards, /recommendations, and /check-skill match static routes before /:id', async () => {
    const lb = await request(app).get('/api/quizzes/leaderboards');
    expect(lb.status).toBe(200);
    expect(Array.isArray(lb.body)).toBe(true);

    const recs = await request(app)
      .get('/api/quizzes/recommendations')
      .set('Authorization', `Bearer ${token}`);
    expect(recs.status).toBe(200);
    expect(Array.isArray(recs.body)).toBe(true);

    const skill = await request(app)
      .get('/api/quizzes/check-skill?skill=React')
      .set('Authorization', `Bearer ${token}`);
    expect(skill.status).toBe(200);
    expect(skill.body).toEqual({ exists: false });
  });

  test('POST /api/quizzes/adaptive/start reaches adaptive session handler instead of /:id/start', async () => {
    const bank = await QuestionBank.create({
      title: 'Adaptive Routing Bank',
      category: 'Computer Science',
      ownerId: user._id,
      questions: [
        {
          questionText: 'What does HTTP stand for?',
          options: ['Hypertext Transfer Protocol', 'High Transfer Text Protocol'],
          correctOptionIndex: 0,
          explanation: 'Standard web protocol.',
          authorDifficulty: 'easy',
        },
      ],
    });

    const res = await request(app)
      .post('/api/quizzes/adaptive/start')
      .set('Authorization', `Bearer ${token}`)
      .send({ bankId: bank._id.toString() });

    expect(res.status).toBe(201);
    expect(res.body.attempt).toBeDefined();
    expect(res.body.attempt.mode).toBe('adaptive_practice');
    expect(res.body.quiz?.title).toContain('Adaptive Practice:');
  });

  test('GET /api/scholarships/my-dashboard and /reminder-preferences match before /:id', async () => {
    const dash = await request(app)
      .get('/api/scholarships/my-dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(dash.status).toBe(200);
    expect(dash.body).toBeDefined();

    const prefs = await request(app)
      .get('/api/scholarships/reminder-preferences')
      .set('Authorization', `Bearer ${token}`);
    expect(prefs.status).toBe(200);
    expect(prefs.body).toBeDefined();
  });
});
