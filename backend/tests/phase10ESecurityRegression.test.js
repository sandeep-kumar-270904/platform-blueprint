const express = require('express');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const SkillOffer = require('../models/SkillOffer');
const UploadedDocument = require('../models/UploadedDocument');
const ClassRoster = require('../models/ClassRoster');
const authMiddleware = require('../middleware/auth');
const sanitizeMiddleware = require('../middleware/sanitize');
const skillSwapRoutes = require('../routes/skillSwapRoutes');
const classesRoutes = require('../routes/classes');
const uploadsRoutes = require('../routes/uploads');
const roommatesRoutes = require('../routes/roommates');
const { getJwtSecret } = require('../config/secrets');
const { PRIVATE_UPLOAD_DIR, ensureDir } = require('../utils/uploadSecurity');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 10E Security Hardening & Vulnerability Prevention Regressions', () => {
  test('authMiddleware rejects alg=none / unsigned JWTs and enforces HS256 strictly', async () => {
    const u = await User.create({
      email: 'sec.jwt@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Sec JWT User',
      role: 'student',
    });

    // Craft unsigned JWT ("alg": "none")
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ id: u._id.toString(), role: 'admin' })).toString('base64url');
    const noneToken = `${header}.${payload}.`;

    const app = express();
    app.get('/private', authMiddleware, (req, res) => res.json({ user: req.user }));

    const resNoAuth = await request(app).get('/private');
    expect(resNoAuth.statusCode).toBe(401);

    const resAlgNone = await request(app).get('/private').set('Authorization', `Bearer ${noneToken}`);
    expect(resAlgNone.statusCode).toBe(401);

    const validTok = jwt.sign({ id: u._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
    const resOk = await request(app).get('/private').set('Authorization', `Bearer ${validTok}`);
    expect(resOk.statusCode).toBe(200);
    expect(resOk.body.user.role).toBe('student');
  });

  test('SkillSwap and ClassRoster block mass-assignment ownership spoofing and cross-user tampering', async () => {
    const owner = await User.create({
      email: 'sec.owner@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Skill Owner',
      role: 'student',
    });
    const attacker = await User.create({
      email: 'sec.attacker@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Attacker',
      role: 'student',
    });

    const ownerTok = jwt.sign({ id: owner._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
    const attackerTok = jwt.sign({ id: attacker._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

    const app = express();
    app.use(express.json());
    app.use(sanitizeMiddleware);
    app.use('/api/skill-swap', skillSwapRoutes);
    app.use('/api/classes', classesRoutes);

    // Attempt to spoof user ownership during createOffer
    const createRes = await request(app)
      .post('/api/skill-swap/offers')
      .set('Authorization', `Bearer ${ownerTok}`)
      .send({
        skillName: 'TypeScript',
        category: 'Coding',
        description: 'Peer mentoring',
        user: attacker._id.toString(),
        status: 'paused',
      });
    expect(createRes.statusCode).toBe(201);
    expect(String(createRes.body.data.user)).toBe(owner._id.toString());
    expect(createRes.body.data.status).toBe('active');

    const offerId = createRes.body.data._id;

    // Cross-user update blocked 403
    const hijackRes = await request(app)
      .patch(`/api/skill-swap/offers/${offerId}`)
      .set('Authorization', `Bearer ${attackerTok}`)
      .send({ skillName: 'Hacked', user: attacker._id.toString() });
    expect(hijackRes.statusCode).toBe(403);

    // Owner update cannot reassign ownership via mass assignment
    const ownerUpd = await request(app)
      .patch(`/api/skill-swap/offers/${offerId}`)
      .set('Authorization', `Bearer ${ownerTok}`)
      .send({ skillName: 'Advanced TypeScript', user: attacker._id.toString() });
    expect(ownerUpd.statusCode).toBe(200);
    expect(String(ownerUpd.body.data.user)).toBe(owner._id.toString());

    // ClassRoster ignores forged studentIds / teacherId on creation
    const clsRes = await request(app)
      .post('/api/classes')
      .set('Authorization', `Bearer ${ownerTok}`)
      .send({
        name: 'Systems Security 101',
        teacherId: attacker._id.toString(),
        studentIds: [attacker._id.toString()],
      });
    expect(clsRes.statusCode).toBe(201);
    expect(String(clsRes.body.teacherId)).toBe(owner._id.toString());
    expect(clsRes.body.studentIds).toEqual([]);
  });

  test('Private evidence file retrieval enforces owner/admin access and rejects unauthorized downloads', async () => {
    const owner = await User.create({
      email: 'sec.fileowner@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'File Owner',
      role: 'student',
    });
    const outsider = await User.create({
      email: 'sec.outsider@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Outsider',
      role: 'student',
    });

    const evidenceDir = path.join(PRIVATE_UPLOAD_DIR, 'evidence');
    ensureDir(evidenceDir);
    const filename = `sec_test_${Date.now()}.txt`;
    const filePath = path.join(evidenceDir, filename);
    fs.writeFileSync(filePath, 'private verification proof');

    const doc = await UploadedDocument.create({
      ownerId: owner._id,
      storageKey: `evidence/${filename}`,
      originalName: 'verification.txt',
      mimeType: 'text/plain',
      size: 24,
      visibility: 'private',
      category: 'evidence',
    });

    const app = express();
    app.use('/api/uploads', uploadsRoutes);

    const ownerTok = jwt.sign({ id: owner._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
    const outsiderTok = jwt.sign({ id: outsider._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

    try {
      const unauth = await request(app).get(`/api/uploads/private/${doc._id}`);
      expect(unauth.statusCode).toBe(401);

      const forbidden = await request(app)
        .get(`/api/uploads/private/${doc._id}`)
        .set('Authorization', `Bearer ${outsiderTok}`);
      expect(forbidden.statusCode).toBe(403);

      const allowed = await request(app)
        .get(`/api/uploads/private/${doc._id}`)
        .set('Authorization', `Bearer ${ownerTok}`);
      expect(allowed.statusCode).toBe(200);
      expect(allowed.headers['x-content-type-options']).toBe('nosniff');
      expect(allowed.headers['cache-control']).toContain('no-store');
    } finally {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  });

  test('Malicious ReDoS regex query parameters fail safely without throwing 500 or catastrophic backtracking', async () => {
    const u = await User.create({
      email: 'sec.redos@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'ReDoS Check',
      role: 'student',
    });
    const tok = jwt.sign({ id: u._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

    const app = express();
    app.use('/api/skill-swap', skillSwapRoutes);
    app.use('/api/roommates', roommatesRoutes);

    const evilPattern = '(a+)+$[[[***';
    const res1 = await request(app)
      .get(`/api/skill-swap/offers?search=${encodeURIComponent(evilPattern)}`)
      .set('Authorization', `Bearer ${tok}`);
    expect(res1.statusCode).toBe(200);

    const res2 = await request(app)
      .get(`/api/roommates/matches?search=${encodeURIComponent(evilPattern)}`)
      .set('Authorization', `Bearer ${tok}`);
    expect([200, 404]).toContain(res2.statusCode);
  });
});
