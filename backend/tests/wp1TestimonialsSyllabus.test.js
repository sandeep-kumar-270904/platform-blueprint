const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.MOCK_EMAIL = 'true';
process.env.JWT_SECRET = 'test_jwt_secret_for_wp1_verification_only_12345';

const User = require('../models/User');
const Resume = require('../models/Resume');
const Testimonial = require('../models/Testimonial');
const Syllabus = require('../models/Syllabus');
const SyllabusProgress = require('../models/SyllabusProgress');

const testimonialsRoutes = require('../routes/testimonials');
const syllabusRoutes = require('../routes/syllabus');
const usersRoutes = require('../routes/users');
const settingsRoutes = require('../routes/settings');

let mongoServer;
let app;

function makeToken(user) {
  return jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '1h'
  });
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/testimonials', testimonialsRoutes);
  app.use('/api/syllabus', syllabusRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/settings', settingsRoutes);
}, 25000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('WP-1: Testimonials Workflow, Syllabus Auth & Export Unification', () => {
  test('Full testimonial request -> public single-use submit -> owner approve flow with authorization checks', async () => {
    const owner = await User.create({
      email: 'owner.testimonial@test.edu',
      username: 'owner_test',
      password: 'hashed_secret_password',
      refreshToken: 'secret_refresh_tok',
      role: 'student'
    });
    const otherUser = await User.create({
      email: 'other.testimonial@test.edu',
      username: 'other_test',
      password: 'hashed_secret_password',
      role: 'student'
    });
    const ownerResume = await Resume.create({
      user_id: owner._id,
      title: 'SWE Resume'
    });

    const ownerToken = makeToken(owner);
    const otherToken = makeToken(otherUser);

    // Unauthenticated rejection
    const unauthRes = await request(app).get('/api/testimonials/my');
    expect(unauthRes.status).toBe(401);

    // Foreign resume rejection
    const foreignReq = await request(app)
      .post('/api/testimonials/request')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({
        resumeId: ownerResume._id.toString(),
        clientEmail: 'client@example.com',
        projectContext: 'Unauthorized attempt'
      });
    expect(foreignReq.status).toBe(403);

    // Owner creates request
    const createRes = await request(app)
      .post('/api/testimonials/request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        resumeId: ownerResume._id.toString(),
        clientEmail: 'client@acme.example',
        projectContext: 'Capstone Platform Redesign'
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.token).toBeUndefined();
    expect(createRes.body.status).toBe('pending');
    const emailService = require('../services/emailService');
    const sentMail = (emailService.mockEmailOutbox || []).find((m) => m.to === 'client@acme.example');
    expect(sentMail).toBeTruthy();
    expect(sentMail.subject).toBe('Testimonial request on StudentHub');

    const stored = await Testimonial.findById(createRes.body._id).lean();
    expect(stored).toBeTruthy();
    expect(typeof stored.token).toBe('string');

    // Public GET check
    const pubGet = await request(app).get(`/api/testimonials/public/${stored.token}`);
    expect(pubGet.status).toBe(200);
    expect(pubGet.body.projectContext).toBe('Capstone Platform Redesign');

    // Public POST submit
    const pubSubmit = await request(app)
      .post(`/api/testimonials/public/${stored.token}`)
      .send({ clientName: 'Acme Engineering Lead', quote: 'Delivered cleanly ahead of schedule.' });
    expect(pubSubmit.status).toBe(200);
    expect(pubSubmit.body.testimonial.status).toBe('submitted');

    // Replay blocked (single-use token)
    const replaySubmit = await request(app)
      .post(`/api/testimonials/public/${stored.token}`)
      .send({ clientName: 'Spoofer', quote: 'Overwrite attempt' });
    expect(replaySubmit.status).toBe(409);

    // Foreign user cannot approve
    const foreignReview = await request(app)
      .put(`/api/testimonials/${stored._id}/review`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ action: 'approve' });
    expect(foreignReview.status).toBe(403);

    // Owner approves
    const approveRes = await request(app)
      .put(`/api/testimonials/${stored._id}/review`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ action: 'approve' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.status).toBe('approved');
    expect(approveRes.body.token).toBeUndefined();

    // Owner list omits raw token and includes approved quote
    const listRes = await request(app)
      .get('/api/testimonials/my')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.length).toBe(1);
    expect(listRes.body[0].quote).toBe('Delivered cleanly ahead of schedule.');
    expect(listRes.body[0].token).toBeUndefined();
  });

  test('Syllabus POST enforces admin RBAC and GET /progress works for authenticated students', async () => {
    const student = await User.create({
      email: 'student.syllabus@test.edu',
      username: 'stu_syllabus',
      password: 'hashed_secret_password',
      role: 'student'
    });
    const admin = await User.create({
      email: 'admin.syllabus@test.edu',
      username: 'adm_syllabus',
      password: 'hashed_secret_password',
      role: 'admin'
    });

    const studentToken = makeToken(student);
    const adminToken = makeToken(admin);

    const noAuth = await request(app).post('/api/syllabus').send({ name: 'Unauth Syllabus' });
    expect(noAuth.status).toBe(401);

    const studentAttempt = await request(app)
      .post('/api/syllabus')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ name: 'Student Syllabus' });
    expect(studentAttempt.status).toBe(403);

    const adminCreate = await request(app)
      .post('/api/syllabus')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'GATE CS Core',
        topics: [{ name: 'Algorithms', weightPercentage: 100, subtopics: ['DP', 'Graphs'] }]
      });
    expect(adminCreate.status).toBe(201);

    await SyllabusProgress.create({
      userId: student._id,
      subjectId: adminCreate.body._id,
      topicCoverage: [{ topicName: 'Algorithms', questionsAttempted: 10, correctCount: 8 }]
    });

    const progressRes = await request(app)
      .get('/api/syllabus/progress')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(progressRes.status).toBe(200);
    expect(progressRes.body.length).toBe(1);
    expect(progressRes.body[0].topicCoverageWithRate[0].correctRate).toBe(80);
  });

  test('Canonical /api/users/me/export strips auth secrets and deprecated /api/settings/request-data-export emits Deprecation header', async () => {
    const user = await User.create({
      email: 'export.user@test.edu',
      username: 'export_user',
      password: 'super_secret_hash_value',
      refreshToken: 'super_secret_refresh',
      resetPasswordToken: 'reset_secret',
      emailVerificationToken: 'verify_secret',
      role: 'student'
    });
    const token = makeToken(user);

    const canonicalRes = await request(app)
      .get('/api/users/me/export')
      .set('Authorization', `Bearer ${token}`);
    expect(canonicalRes.status).toBe(200);
    const parsed = JSON.parse(canonicalRes.text);
    expect(parsed.userData.email).toBe('export.user@test.edu');
    expect(parsed.userData.password).toBeUndefined();
    expect(parsed.userData.refreshToken).toBeUndefined();
    expect(parsed.userData.resetPasswordToken).toBeUndefined();
    expect(parsed.userData.emailVerificationToken).toBeUndefined();

    const legacyRes = await request(app)
      .post('/api/settings/request-data-export')
      .set('Authorization', `Bearer ${token}`);
    expect(legacyRes.status).toBe(200);
    expect(legacyRes.headers.deprecation).toBe('true');
    expect(legacyRes.headers.link).toContain('/api/users/me/export');
  });
});
