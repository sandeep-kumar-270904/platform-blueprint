const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_qa_load_reliability_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_qa_load_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_qa_load_1234567890';

const { execFileSync } = require('child_process');
const path = require('path');
const User = require('../../models/User');
const QAQuestion = require('../../models/QAQuestion');
const Event = require('../../models/Event');
const EventRegistration = require('../../models/EventRegistration');
const Notification = require('../../models/Notification');
const qaRoutes = require('../../routes/qa');
const eventsRoutes = require('../../routes/events');
const creatorsRoutes = require('../../routes/creators');
const webhooksRoutes = require('../../routes/webhooks');
const sanitizeMiddleware = require('../../middleware/sanitize');
const emailService = require('../../services/emailService');
const { getJwtSecret } = require('../../config/secrets');

let mongoServer;
let app;
let studentToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = express();
  app.use('/api/webhooks', webhooksRoutes);
  app.use(express.json({ limit: '10mb' }));
  app.use(cookieParser());
  app.use('/api/qa', qaRoutes);
  app.use('/api/events', eventsRoutes);
  app.use('/api/creators', creatorsRoutes);

  // Express JSON parse error handler matching backend/server.js behavior
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ message: 'Malformed JSON payload' });
    }
    res.status(500).json({ message: 'Internal Server Error' });
  });

  const user = await User.create({
    email: 'qa.load@studenthub.test',
    password: 'StrongPassword!123',
    full_name: 'QA Load Student',
    role: 'student',
  });
  studentToken = jwt.sign({ id: user._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

  // Seed 25 Q&A items for realistic search/filter/load checks
  await QAQuestion.insertMany(
    Array.from({ length: 25 }).map((_, idx) => ({
      user_id: user._id,
      title: `QA Benchmark Question ${idx + 1}`,
      body: `Detailed placement query #${idx + 1} regarding trees and graphs.`,
      category: idx % 2 === 0 ? 'DSA' : 'General',
      upvotes: idx,
    }))
  );
}, 25000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 7 QA: Fuzzing, Boundary Inputs, Failure Injection & Burst Load', () => {
  test('Fuzz & Negative Inputs: rejects malformed JSON, invalid ObjectIds, and extreme search regex safely', async () => {
    // 1) Malformed JSON recovers with 400 rather than unhandled crash
    const badJsonRes = await request(app)
      .post('/api/qa/questions')
      .set('Authorization', `Bearer ${studentToken}`)
      .set('Content-Type', 'application/json')
      .send('{"title": "broken"');
    expect(badJsonRes.status).toBe(400);

    // 2) Invalid ObjectId returns clean 404 on QA detail
    const badIdRes = await request(app).get('/api/qa/questions/not-an-object-id');
    expect(badIdRes.status).toBe(404);

    // 3) ReDoS-like & NoSQL-operator fuzz inputs never crash or throw 500
    const fuzzQueries = [
      '(a+)+$',
      '[[[[[[(((',
      encodeURIComponent(JSON.stringify({ $ne: null })),
      'A'.repeat(200),
    ];
    for (const q of fuzzQueries) {
      const res = await request(app).get(`/api/qa/questions?search=${q}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    }
  });

  test('Property-based Input Sanitization: real sanitizeMiddleware strips script tags & inline handlers across nested inputs', () => {
    const script = `
      const sanitize = require('./middleware/sanitize');
      const req = {
        body: {
          title: 'XSS Probe <script>window.__hacked=1</script> Title',
          nested: { bio: '<p>Safe</p><img src=x onerror="alert(1)">' }
        },
        query: { q: '<svg onload=alert(1)>test' },
        params: { id: '<b>abc</b>' }
      };
      sanitize(req, {}, () => {
        console.log(JSON.stringify({ body: req.body, query: req.query, params: req.params }));
      });
    `;
    const out = execFileSync(process.execPath, ['-e', script], {
      cwd: path.resolve(__dirname, '..', '..'),
      encoding: 'utf8',
    });
    const parsed = JSON.parse(out.trim().split('\n').pop());
    expect(parsed.body.title).not.toContain('<script');
    expect(parsed.body.nested.bio).not.toContain('onerror');
    expect(parsed.query.q).not.toContain('onload');
    expect(parsed.body.nested.bio).toContain('<p>Safe</p>');
  });

  test('Failure Injection: emailService handles missing credentials/provider outage gracefully without unhandled rejections', async () => {
    const prevMock = process.env.MOCK_EMAIL;
    const prevUser = process.env.EMAIL_USER;
    delete process.env.MOCK_EMAIL;
    delete process.env.EMAIL_USER;

    await expect(
      emailService.sendEmail('qa.outage@studenthub.test', 'Test Alert', '<p>Reset token-123</p>')
    ).resolves.toBeUndefined();

    process.env.MOCK_EMAIL = prevMock;
    if (prevUser) process.env.EMAIL_USER = prevUser;
  });

  test('Synthetic Concurrent Burst Load: 60 parallel read requests complete with 0% error rate & bounded latency', async () => {
    const t0 = Date.now();
    const responses = await Promise.all([
      ...Array.from({ length: 20 }).map(() => request(app).get('/api/qa/questions?category=DSA')),
      ...Array.from({ length: 20 }).map(() => request(app).get('/api/events')),
      ...Array.from({ length: 20 }).map(() => request(app).get('/api/creators/content')),
    ]);
    const elapsedMs = Date.now() - t0;

    const failed = responses.filter((r) => r.status >= 400);
    expect(failed.length).toBe(0);
    expect(responses.length).toBe(60);
    expect(elapsedMs).toBeLessThan(10000);
  });

  test('Direct sanitizeMiddleware executes cleanly in Jest VM and neutralizes nested XSS vectors', () => {
    const req = {
      body: { title: 'Hello <script>alert(1)</script>World', nested: { bio: '<p>Safe</p><img src=x onerror="alert(1)">' } },
      query: { q: '<svg onload=alert(1)>probe' },
      params: { id: '<b>abc</b>' },
    };
    sanitizeMiddleware(req, {}, () => {});
    expect(req.body.title).not.toContain('<script');
    expect(req.body.nested.bio).not.toContain('onerror');
    expect(req.query.q).not.toContain('onload');
    expect(req.body.nested.bio).toContain('<p>Safe</p>');
  });

  test('State Boundary & Concurrency: rejects double-cancellation of event registration & deduplicates concurrent Stripe webhooks', async () => {
    const targetUser = await User.findOne({ email: 'qa.load@studenthub.test' });
    const eventDoc = await Event.create({
      title: 'Boundary Race Workshop',
      description: 'Event state guard check',
      eventType: 'workshop',
      status: 'approved',
      startDate: new Date(Date.now() + 86400000),
      endDate: new Date(Date.now() + 90000000),
      startTime: '10:00',
      endTime: '12:00',
      hostedBy: targetUser._id,
      hostName: 'QA Load Student',
      capacity: 5,
      registrationCount: 0,
    });

    const reg1 = await request(app)
      .post(`/api/events/${eventDoc._id}/register`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(reg1.status).toBe(200);

    // First cancel succeeds
    const cancel1 = await request(app)
      .delete(`/api/events/${eventDoc._id}/register`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(cancel1.status).toBe(200);

    // Second cancel of already-cancelled registration rejects 404 without negative registrationCount
    const cancel2 = await request(app)
      .delete(`/api/events/${eventDoc._id}/register`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(cancel2.status).toBe(404);
    const reloadedEvent = await Event.findById(eventDoc._id);
    expect(reloadedEvent.registrationCount).toBe(0);
    expect(await EventRegistration.countDocuments({ eventId: eventDoc._id })).toBe(0);

    // Concurrent identical-event Stripe webhooks acquire processing lock atomically (zero duplicate notifications)
    const secret = 'whsec_qa_concurrent_phase7_secret';
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    const stripeSdk = require('stripe')('sk_test_signing');
    const payload = JSON.stringify({
      id: 'evt_concurrent_phase7_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_concurrent_1',
          client_reference_id: targetUser._id.toString(),
          metadata: { purpose: 'subscription', userId: targetUser._id.toString(), tier: 'plus' },
        },
      },
    });
    const sig = stripeSdk.webhooks.generateTestHeaderString({ payload, secret });

    const beforeNotifs = await Notification.countDocuments({ userId: targetUser._id });
    const [w1, w2] = await Promise.all([
      request(app).post('/api/webhooks/stripe').set('stripe-signature', sig).set('Content-Type', 'application/json').send(payload),
      request(app).post('/api/webhooks/stripe').set('stripe-signature', sig).set('Content-Type', 'application/json').send(payload),
    ]);
    delete process.env.STRIPE_WEBHOOK_SECRET;

    expect(w1.status).toBe(200);
    expect(w2.status).toBe(200);
    const duplicateResponses = [w1.body.duplicate, w2.body.duplicate].filter(Boolean);
    expect(duplicateResponses.length).toBe(1);
    expect((await User.findById(targetUser._id)).subscriptionTier).toBe('plus');
    expect(await Notification.countDocuments({ userId: targetUser._id })).toBe(beforeNotifs + 1);
  });
});
