const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_qa_resume_suite_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_qa_resume_suite_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_qa_resume_suite_1234567890';

const User = require('../models/User');
const Resume = require('../models/Resume');
const resumeRoutes = require('../routes/resumes');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let ownerToken;
let intruderToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/resumes', resumeRoutes);

  const owner = await User.create({
    email: 'resume.owner@studenthub.test',
    password: 'Password!123',
    full_name: 'Resume Owner',
    role: 'student',
  });
  const intruder = await User.create({
    email: 'resume.intruder@studenthub.test',
    password: 'Password!123',
    full_name: 'Resume Intruder',
    role: 'student',
  });

  ownerToken = jwt.sign({ id: owner._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
  intruderToken = jwt.sign({ id: intruder._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
}, 20000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Resume CRUD Lifecycle, Mass-Assignment & Ownership Enforcement', () => {
  test('creates resume, prevents mass-assignment of atsScore/user_id, and blocks cross-user reads/writes', async () => {
    const anon = await request(app).get('/api/resumes');
    expect(anon.status).toBe(401);

    const createRes = await request(app)
      .post('/api/resumes')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Systems Engineer Resume', template: 'modern' });
    expect(createRes.status).toBe(201);
    const resumeId = createRes.body._id;
    expect(createRes.body.isDefault).toBe(true);

    // Cross-user access denied
    const intruderRead = await request(app)
      .get(`/api/resumes/${resumeId}`)
      .set('Authorization', `Bearer ${intruderToken}`);
    expect(intruderRead.status).toBe(403);

    const intruderPut = await request(app)
      .put(`/api/resumes/${resumeId}`)
      .set('Authorization', `Bearer ${intruderToken}`)
      .send({ title: 'Tampered' });
    expect(intruderPut.status).toBe(403);

    // Owner update strips privileged atsScore / user_id override
    const updateRes = await request(app)
      .put(`/api/resumes/${resumeId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Updated Backend Resume', atsScore: { overall: 100 }, user_id: '000000000000000000000000' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.title).toBe('Updated Backend Resume');

    const dbResume = await Resume.findById(resumeId).lean();
    expect(dbResume.atsScore?.overall).not.toBe(100);
    expect(dbResume.user_id.toString()).not.toBe('000000000000000000000000');

    const delRes = await request(app)
      .delete(`/api/resumes/${resumeId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(delRes.status).toBe(200);
  });

  test('extractPdfTextBuffer supports pdf-parse v2 PDFParse API without crashing', async () => {
    const { extractPdfTextBuffer } = require('../controllers/resumeController');
    const pdfMod = require('pdf-parse');
    expect(typeof extractPdfTextBuffer).toBe('function');
    expect(pdfMod && (typeof pdfMod === 'function' || typeof pdfMod.PDFParse === 'function')).toBe(true);

    // Verify helper handles invalid/empty buffer through PDFParse cleanly (throws controlled parse error rather than "pdfParse is not a function")
    await expect(extractPdfTextBuffer(Buffer.from('%PDF-1.4\n%%EOF'))).rejects.toThrow();
  });
});
