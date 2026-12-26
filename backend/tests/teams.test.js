const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_qa_teams_suite_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_qa_teams_suite_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_qa_teams_suite_1234567890';

const User = require('../models/User');
const teamsRoutes = require('../routes/teams');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let ownerToken;
let otherToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/teams', teamsRoutes);

  const owner = await User.create({
    email: 'teams.owner@studenthub.test',
    password: 'Password!123',
    full_name: 'Team Owner',
    role: 'student',
  });
  const other = await User.create({
    email: 'teams.other@studenthub.test',
    password: 'Password!123',
    full_name: 'Team Applicant',
    role: 'student',
  });

  ownerToken = jwt.sign({ id: owner._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
  otherToken = jwt.sign({ id: other._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
}, 20000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Team Discovery, Ownership Authorization & Soft Delete', () => {
  test('creates team, respects pagination limit, enforces owner-only edit/delete', async () => {
    const createRes = await request(app)
      .post('/api/teams')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Hackathon AI Squad',
        description: 'Building an accessibility copilot.',
        category: 'Hackathon',
        requiredRoles: ['Frontend', 'Backend'],
        requiredSkills: ['React', 'Node.js'],
        teamSize: { max: 4 },
      });
    expect(createRes.status).toBe(201);
    const teamId = createRes.body.data._id;

    // Pagination property check
    const listRes = await request(app)
      .get('/api/teams?limit=1&page=1')
      .set('Authorization', `Bearer ${otherToken}`);
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body.data)).toBe(true);
    expect(listRes.body.data.length).toBeLessThanOrEqual(1);

    // Non-owner cannot update or delete
    const forbiddenPut = await request(app)
      .put(`/api/teams/${teamId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ title: 'Hijacked Team' });
    expect(forbiddenPut.status).toBe(403);

    const forbiddenDel = await request(app)
      .delete(`/api/teams/${teamId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(forbiddenDel.status).toBe(403);

    // Owner updates and closes team cleanly
    const ownerPut = await request(app)
      .put(`/api/teams/${teamId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Hackathon AI Squad v2' });
    expect(ownerPut.status).toBe(200);
    expect(ownerPut.body.data.title).toBe('Hackathon AI Squad v2');

    const ownerDel = await request(app)
      .delete(`/api/teams/${teamId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerDel.status).toBe(200);
  });
});
