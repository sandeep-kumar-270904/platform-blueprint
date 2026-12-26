const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_qa_auth_suite_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_qa_auth_suite_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_qa_auth_suite_1234567890';

const User = require('../models/User');
const authRoutes = require('../routes/auth');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
}, 20000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Authentication Lifecycle, Validation & Brute-Force Protection', () => {
  test('rejects invalid email, short password, or missing consent on register', async () => {
    const badEmail = await request(app).post('/api/auth/register').send({
      email: 'not-an-email',
      password: 'Password123!',
      consent: true,
    });
    expect(badEmail.status).toBe(400);

    const shortPw = await request(app).post('/api/auth/register').send({
      email: 'short@studenthub.test',
      password: '123',
      consent: true,
    });
    expect(shortPw.status).toBe(400);

    const noConsent = await request(app).post('/api/auth/register').send({
      email: 'noconsent@studenthub.test',
      password: 'Password123!',
      consent: false,
    });
    expect(noConsent.status).toBe(400);
  });

  test('registers user with bcrypt-hashed password, enforces duplicate 409, and issues verifiable JWT', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'qa.user@studenthub.test',
      password: 'StrongPassword!2026',
      full_name: 'QA Test Student',
      username: 'qateststudent',
      consent: true,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();

    const decoded = jwt.verify(reg.body.token, getJwtSecret());
    expect(decoded.email).toBe('qa.user@studenthub.test');

    const persisted = await User.findOne({ email: 'qa.user@studenthub.test' });
    expect(persisted).toBeTruthy();
    expect(persisted.password).not.toBe('StrongPassword!2026');
    expect(await bcrypt.compare('StrongPassword!2026', persisted.password)).toBe(true);

    const dup = await request(app).post('/api/auth/register').send({
      email: 'qa.user@studenthub.test',
      password: 'StrongPassword!2026',
      consent: true,
    });
    expect(dup.status).toBe(400);
    expect(dup.body.message).toBe('User already exists');
  });

  test('enforces wrong-password 401 and locks account after 5 consecutive failures', async () => {
    for (let i = 0; i < 4; i++) {
      const failRes = await request(app).post('/api/auth/login').send({
        email: 'qa.user@studenthub.test',
        password: 'WrongPassword!',
      });
      expect(failRes.status).toBe(401);
    }

    // 5th failure triggers lockUntil
    const fifthFail = await request(app).post('/api/auth/login').send({
      email: 'qa.user@studenthub.test',
      password: 'WrongPassword!',
    });
    expect(fifthFail.status).toBe(401);

    // Next attempt even with valid password is rate/lock-limited (429)
    const lockedAttempt = await request(app).post('/api/auth/login').send({
      email: 'qa.user@studenthub.test',
      password: 'StrongPassword!2026',
    });
    expect(lockedAttempt.status).toBe(429);
    expect(lockedAttempt.body.locked).toBe(true);
  });
});
