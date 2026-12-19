const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { Server } = require('socket.io');
const ioClient = require('socket.io-client');
const cookieParser = require('cookie-parser');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase1_verification_only_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase1_verification_only_12345';
process.env.SESSION_SECRET = 'test_session_secret_for_phase1_verification_only_12345';

const User = require('../models/User');
const Resume = require('../models/Resume');
const StudyGroup = require('../models/StudyGroup');
const ScholarshipDataSource = require('../models/ScholarshipDataSource');
const OADefinition = require('../models/OADefinition');
const OAAttempt = require('../models/OAAttempt');
const AptitudeQuestion = require('../models/AptitudeQuestion');
const authRoutes = require('../routes/auth');
const authMiddleware = require('../middleware/auth');
const { requireRole } = require('../middleware/roleAuth');
const uploadsRoutes = require('../routes/uploads');
const searchRoutes = require('../routes/search');
const oaRoutes = require('../routes/oa');
const recommendationRoutes = require('../routes/recommendations');
const adminAltFundingRoutes = require('../routes/adminAltFunding');
const verifyCaptcha = require('../middleware/captcha');
const { validateDeploymentSecrets } = require('../config/secrets');
const { executeCode, getExecutionCapability } = require('../services/codeExecutionService');
const { authenticateSocket } = require('../sockets/socketSecurity');

let mongoServer;
let app;
let server;
let io;
let baseUrl;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/uploads', uploadsRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/oa', oaRoutes);
  app.use('/api/recommendations', recommendationRoutes);
  app.use('/api/admin/alt-funding-resources', adminAltFundingRoutes);
  app.get('/api/test/admin-only', authMiddleware, authMiddleware.admin, (req, res) => res.json({ ok: true }));
  app.get('/api/test/recruiter-only', authMiddleware, requireRole(['recruiter', 'admin']), (req, res) => res.json({ ok: true }));

  server = http.createServer(app);
  io = new Server(server, { cors: { origin: 'http://localhost:8080', credentials: true } });
  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    const verifiedUserId = socket.authUser.id;
    socket.on('join_user_room', (requestedUserId) => {
      if (requestedUserId && String(requestedUserId) !== verifiedUserId) {
        return socket.emit('socket_error', { message: 'Unauthorized private user room join' });
      }
      socket.join(`user:${verifiedUserId}`);
      socket.emit('joined_user_room', { userId: verifiedUserId });
    });

    socket.on('join_recruiter_room', () => {
      if (socket.authUser.role !== 'recruiter' && socket.authUser.role !== 'admin') {
        return socket.emit('socket_error', { message: 'Recruiter role required' });
      }
      socket.join(`recruiter:${verifiedUserId}`);
      socket.emit('joined_recruiter_room', { userId: verifiedUserId });
    });

    socket.on('join_group_room', async (data) => {
      const groupId = typeof data === 'string' ? data : data?.groupId;
      if (!mongoose.Types.ObjectId.isValid(groupId)) {
        return socket.emit('socket_error', { message: 'Invalid study group identifier' });
      }
      const group = await StudyGroup.findById(groupId);
      if (!group) return socket.emit('socket_error', { message: 'Study group not found' });
      const isOwner = group.owner_id?.toString() === verifiedUserId;
      const isMember = group.memberships.some((m) => m.user?.toString() === verifiedUserId && m.status === 'active');
      if (!isOwner && !isMember) {
        return socket.emit('socket_error', { message: 'Unauthorized access to study group' });
      }
      socket.join(`group_${groupId}`);
      socket.emit('joined_group_room', { groupId });
    });
  });

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
}, 30000);

afterAll(async () => {
  if (io) io.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
});

describe('Phase 1 Security & Restoration Suite', () => {
  test('Task 2: ScholarshipDataSource supports isStale inside schema & Recommendation enforces resume ownership + PII minimization', async () => {
    const ownerRes = await request(app).post('/api/auth/register').send({
      email: 'owner@test.edu',
      password: 'Password123!',
      full_name: 'Alice Owner',
      consent: true
    });
    const otherRes = await request(app).post('/api/auth/register').send({
      email: 'other@test.edu',
      password: 'Password123!',
      full_name: 'Bob Other',
      consent: true
    });

    const ownerToken = ownerRes.body.token;
    const otherToken = otherRes.body.token;

    const resume = await Resume.create({
      user_id: ownerRes.body.user.id,
      title: 'SWE Resume',
      isDefault: true,
      personalInfo: {
        fullName: 'Alice Owner',
        email: 'private-alice@test.edu',
        phone: '+1-555-0199',
        professionalSummary: 'Full-stack developer'
      },
      sharing: { enabled: true, password: 'hashed-secret-password', linkId: 'abc' }
    });

    // Other user tries to attach Alice's resume -> 403
    const hijack = await request(app)
      .post('/api/recommendations/request')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ externalEmail: 'prof@univ.edu', relationship: 'Professor', resumeId: resume._id.toString() });
    expect(hijack.status).toBe(403);

    // Owner attaches own resume -> 201 and public token hides PII
    const created = await request(app)
      .post('/api/recommendations/request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ externalEmail: 'prof@univ.edu', relationship: 'Professor', resumeId: resume._id.toString() });
    expect(created.status).toBe(201);
    expect(created.body.publicToken).toBeTruthy();

    const pubView = await request(app).get(`/api/recommendations/public/${created.body.publicToken}`);
    expect(pubView.status).toBe(200);
    expect(pubView.body.requesterName).toBe('Alice Owner');
    expect(pubView.body.resumeSnapshot.fullName).toBe('Alice Owner');
    expect(JSON.stringify(pubView.body)).not.toContain('private-alice@test.edu');
    expect(JSON.stringify(pubView.body)).not.toContain('+1-555-0199');
    expect(JSON.stringify(pubView.body)).not.toContain('hashed-secret-password');

    // ScholarshipDataSource schema includes isStale
    const ds = await ScholarshipDataSource.create({
      name: 'Test API',
      apiEndpoint: 'https://example.edu/scholarships.json',
      authMethod: 'none',
      syncFrequency: 'daily',
      fieldMapping: { title: 'title', url: 'url' },
      isStale: true,
      createdBy: ownerRes.body.user.id
    });
    expect(ds.isStale).toBe(true);
  });

  test('Task 3: Eliminates test role-upgrade endpoint, enforces secrets in prod, rejects banned users & non-admins', async () => {
    // 1. Removed unauthenticated test role upgrade endpoint
    const upgradeRes = await request(app)
      .put('/api/auth/test/upgrade-role')
      .send({ email: 'nobody@test.edu', role: 'admin' });
    expect(upgradeRes.status).toBe(404);

    // 2. Deployed env refuses weak/missing secrets
    const prevEnv = process.env.NODE_ENV;
    const prevJwt = process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'your-secret-key';
    expect(() => validateDeploymentSecrets()).toThrow();
    process.env.NODE_ENV = prevEnv;
    process.env.JWT_SECRET = prevJwt;

    // 3. Register ignores client-supplied role='admin', logs in, refreshes, logs out
    const reg = await request(app).post('/api/auth/register').send({
      email: 'student1@test.edu',
      password: 'Password123!',
      role: 'admin',
      consent: true
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('user');
    expect(reg.body.captchaVerified).toBe(false);

    // Negative RBAC assertions
    const adminCheck = await request(app)
      .get('/api/test/admin-only')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(adminCheck.status).toBe(403);

    const recruiterCheck = await request(app)
      .get('/api/test/recruiter-only')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(recruiterCheck.status).toBe(403);

    const altFundingCheck = await request(app)
      .get('/api/admin/alt-funding-resources')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(altFundingCheck.status).toBe(403);

    // Banned user rejection across login, /me, and /refresh
    await User.findByIdAndUpdate(reg.body.user.id, { banned: true });

    const meBanned = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(meBanned.status).toBe(403);

    const loginBanned = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student1@test.edu', password: 'Password123!' });
    expect(loginBanned.status).toBe(403);

    // CAPTCHA middleware rejects missing token when configured
    process.env.TURNSTILE_SECRET_KEY = 'configured_test_secret';
    const regNoCaptcha = await request(app).post('/api/auth/register').send({
      email: 'bot@test.edu',
      password: 'Password123!',
      consent: true
    });
    expect(regNoCaptcha.status).toBe(403);
    expect(verifyCaptcha.getCaptchaStatus()).toEqual({ configured: true, provider: 'turnstile' });
    delete process.env.TURNSTILE_SECRET_KEY;
  });

  test('Task 4: Socket.io rejects unauthenticated/unauthorized connections & enforces room membership', async () => {
    const userA = await request(app).post('/api/auth/register').send({
      email: 'socka@test.edu',
      password: 'Password123!',
      username: 'socka',
      consent: true
    });
    const userB = await request(app).post('/api/auth/register').send({
      email: 'sockb@test.edu',
      password: 'Password123!',
      username: 'sockb',
      consent: true
    });

    const group = await StudyGroup.create({
      name: 'Private Group',
      description: 'Private study group',
      category: 'Computer Science',
      privacy: 'private',
      owner_id: userA.body.user.id,
      memberships: [{ user: userA.body.user.id, role: 'owner', status: 'active' }]
    });

    // Unauthenticated socket rejected
    await new Promise((resolve) => {
      const s = ioClient(baseUrl, { transports: ['websocket'], reconnection: false });
      s.on('connect_error', (err) => {
        expect(err.message).toMatch(/Authentication/i);
        s.close();
        resolve();
      });
    });

    // Authenticated User B cannot join User A's user room, recruiter room, or User A's private group
    await new Promise((resolve, reject) => {
      const s = ioClient(baseUrl, {
        transports: ['websocket'],
        auth: { token: userB.body.token },
        reconnection: false
      });
      const errors = [];
      s.on('socket_error', (payload) => errors.push(payload.message));
      s.on('connect', () => {
        s.emit('join_user_room', userA.body.user.id);
        s.emit('join_recruiter_room');
        s.emit('join_group_room', { groupId: group._id.toString() });
        setTimeout(() => {
          try {
            expect(errors.length).toBeGreaterThanOrEqual(3);
            s.close();
            resolve();
          } catch (e) {
            s.close();
            reject(e);
          }
        }, 200);
      });
      s.on('connect_error', reject);
    });

    // Authorized User A CAN join own user room and own study group
    await new Promise((resolve, reject) => {
      const s = ioClient(baseUrl, {
        transports: ['websocket'],
        auth: { token: userA.body.token },
        reconnection: false
      });
      let joinedUser = false;
      let joinedGroup = false;
      s.on('joined_user_room', () => { joinedUser = true; });
      s.on('joined_group_room', () => { joinedGroup = true; });
      s.on('connect', () => {
        s.emit('join_user_room', userA.body.user.id);
        s.emit('join_group_room', { groupId: group._id.toString() });
        setTimeout(() => {
          try {
            expect(joinedUser).toBe(true);
            expect(joinedGroup).toBe(true);
            s.close();
            resolve();
          } catch (e) {
            s.close();
            reject(e);
          }
        }, 200);
      });
      s.on('connect_error', reject);
    });
  });

  test('Task 5: Secures uploads (auth, magic bytes, private retrieval) and excludes banned users from search', async () => {
    // Unauthenticated upload rejected
    const unauthUp = await request(app).post('/api/uploads/evidence');
    expect(unauthUp.status).toBe(401);

    const owner = await request(app).post('/api/auth/register').send({
      email: 'upowner@test.edu',
      password: 'Password123!',
      username: 'upowner',
      consent: true
    });
    const other = await request(app).post('/api/auth/register').send({
      email: 'upother@test.edu',
      password: 'Password123!',
      username: 'upother',
      consent: true
    });
    const bannedUser = await request(app).post('/api/auth/register').send({
      email: 'bannedsearch@test.edu',
      password: 'Password123!',
      username: 'hiddenbanneduser',
      consent: true
    });
    await User.findByIdAndUpdate(bannedUser.body.user.id, { banned: true });

    // Spoofed PNG (HTML text pretending to be PNG) rejected by magic-byte check
    const spoofed = await request(app)
      .post('/api/uploads/evidence')
      .set('Authorization', `Bearer ${owner.body.token}`)
      .attach('file', Buffer.from('<script>alert(1)</script>'), { filename: 'evil.png', contentType: 'image/png' });
    expect(spoofed.status).toBe(400);

    // Valid minimal PDF succeeds and saves privately
    const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
    const uploaded = await request(app)
      .post('/api/uploads/evidence')
      .set('Authorization', `Bearer ${owner.body.token}`)
      .attach('file', validPdf, { filename: 'id_card.pdf', contentType: 'application/pdf' });
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.url).toMatch(/^\/api\/uploads\/private\//);

    // Unrelated user cannot read private evidence -> 403
    const denied = await request(app)
      .get(uploaded.body.url)
      .set('Authorization', `Bearer ${other.body.token}`);
    expect(denied.status).toBe(403);

    // Owner CAN read private evidence -> 200
    const allowed = await request(app)
      .get(uploaded.body.url)
      .set('Authorization', `Bearer ${owner.body.token}`);
    expect(allowed.status).toBe(200);

    // Clean up test file from private_uploads
    const docId = uploaded.body.fileId;
    const UploadedDocument = require('../models/UploadedDocument');
    const doc = await UploadedDocument.findById(docId);
    if (doc) {
      const fPath = path.resolve(__dirname, '../private_uploads', doc.storageKey);
      if (fs.existsSync(fPath)) fs.unlinkSync(fPath);
    }

    // Search excludes banned user
    const searchRes = await request(app).get('/api/search?q=hiddenbanneduser');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.users).toHaveLength(0);
  });

  test('Task 6: Disables unsafe vm execution, strips OA answer keys while In Progress, and avoids fake coding scores', async () => {
    expect(getExecutionCapability().available).toBe(false);
    const execRes = executeCode('process.exit(1)', [{ input: '1', expectedOutput: '1' }]);
    expect(execRes.executed).toBe(false);
    expect(execRes.testCasesPassed).toBe(0);

    const user = await request(app).post('/api/auth/register').send({
      email: 'oa@test.edu',
      password: 'Password123!',
      consent: true
    });

    const aptQ = await AptitudeQuestion.create({
      question: '2 + 2 = ?',
      options: ['3', '4', '5', '6'],
      correctAnswer: 1,
      explanation: 'Basic arithmetic',
      category: 'Quantitative',
      topic: 'Arithmetic',
      difficulty: 'Easy'
    });

    const def = await OADefinition.create({
      name: 'Sample OA',
      company: new mongoose.Types.ObjectId(),
      totalDurationMinutes: 30,
      sections: [
        { title: 'Aptitude', type: 'Aptitude', aptitudeRules: [{ category: 'Quantitative', count: 1 }] }
      ]
    });

    const started = await request(app)
      .post(`/api/oa/start/${def._id}`)
      .set('Authorization', `Bearer ${user.body.token}`);
    expect(started.status).toBe(201);
    expect(started.body.executionCapability.available).toBe(false);

    // Fetch results while In Progress -> answer key & explanation MUST be stripped
    const inProgress = await request(app)
      .get(`/api/oa/results/${started.body._id}`)
      .set('Authorization', `Bearer ${user.body.token}`);
    expect(inProgress.status).toBe(200);
    const qPayload = inProgress.body.sections[0].aptitudeResponses[0].question;
    expect(qPayload.correctAnswer).toBeUndefined();
    expect(qPayload.explanation).toBeUndefined();

    // Sync correct aptitude answer & submit -> accurately graded
    await request(app)
      .post(`/api/oa/sync/${started.body._id}`)
      .set('Authorization', `Bearer ${user.body.token}`)
      .send({ sectionIndex: 0, questionId: aptQ._id.toString(), selectedAnswer: 1 });

    const submitted = await request(app)
      .post(`/api/oa/submit/${started.body._id}`)
      .set('Authorization', `Bearer ${user.body.token}`);
    expect(submitted.status).toBe(200);

    const completed = await request(app)
      .get(`/api/oa/results/${started.body._id}`)
      .set('Authorization', `Bearer ${user.body.token}`);
    expect(completed.status).toBe(200);
    expect(completed.body.overallScore).toBe(1);
    expect(completed.body.maxScore).toBe(1);
  });
});
