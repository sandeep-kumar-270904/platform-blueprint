const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.MOCK_EMAIL = 'true';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase6_integration_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase6_integration_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_phase6_integration_1234567890';
delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_API_KEY;
delete process.env.CLAUDE_API_KEY;
delete process.env.STRIPE_SECRET_KEY;
delete process.env.STRIPE_WEBHOOK_SECRET;
delete process.env.VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;
delete process.env.DAILY_API_KEY;
delete process.env.GOOGLE_CLIENT_ID;
delete process.env.GOOGLE_CLIENT_SECRET;

const User = require('../../models/User');
const Note = require('../../models/Note');
const StripeEvent = require('../../models/StripeEvent');
const MentorProfile = require('../../models/MentorProfile');
const MentorBooking = require('../../models/MentorBooking');
const PayoutTracking = require('../../models/PayoutTracking');
const Notification = require('../../models/Notification');
const ScholarshipDataSource = require('../../models/ScholarshipDataSource');
const GeminiUsage = require('../../models/GeminiUsage');

const geminiService = require('../../services/geminiService');
const claudeService = require('../../services/claudeService');
const videoService = require('../../services/videoService');
const calendarService = require('../../services/calendarService');
const notificationService = require('../../services/notificationService');
const emailService = require('../../services/emailService');
const apiSyncService = require('../../services/apiSyncService');
const { authenticateSocket } = require('../../sockets/socketSecurity');
const { getJwtSecret } = require('../../config/secrets');

const webhooksRoutes = require('../../routes/webhooks');
const subscriptionsRoutes = require('../../routes/subscriptions');
const paymentsRoutes = require('../../routes/payments');
const pushRoutes = require('../../routes/push');
const calendarRoutes = require('../../routes/calendar');
const aiRoutes = require('../../routes/ai');
const quizzesRoutes = require('../../routes/quizzes');
const collegesRoutes = require('../../routes/colleges');
const mentorRoutes = require('../../routes/mentor');
const mentorsRoutes = require('../../routes/mentors');
const authRoutes = require('../../routes/auth');
const StudentProfile = require('../../models/StudentProfile');

let mongoServer;
let app;
let studentUser;
let mentorOwnerUser;
let studentToken;
let testNote;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use('/api/webhooks', webhooksRoutes);
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/subscriptions', subscriptionsRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use('/api/push', pushRoutes);
  app.use('/api/calendar', calendarRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/quizzes', quizzesRoutes);
  app.use('/api/colleges', collegesRoutes);
  app.use('/api/mentor', mentorRoutes);
  app.use('/api/mentors', mentorsRoutes);

  studentUser = await User.create({
    email: 'phase6.student@studenthub.test',
    password: 'StrongPassword#123',
    full_name: 'Phase Six Student',
    role: 'student'
  });
  mentorOwnerUser = await User.create({
    email: 'phase6.mentor@studenthub.test',
    password: 'StrongPassword#123',
    full_name: 'Phase Six Mentor',
    role: 'student'
  });
  studentToken = jwt.sign({ id: studentUser._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });

  testNote = await Note.create({
    user_id: studentUser._id,
    title: 'Distributed Consensus Algorithms',
    subject: 'Systems',
    semester: 6,
    content_url: '/uploads/consensus.pdf',
    description: 'Paxos and Raft study summary',
    markdown_content: 'Raft elects a single leader per term.'
  });
}, 25000);

afterAll(async () => {
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.GEMINI_API_KEY;
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 6 Integrations: AI, Stripe, Email, OAuth, Push, Video, Sockets & Sync', () => {
  test('AI integrations fail closed with 503 when API keys are absent (never returning fake scores/text)', async () => {
    await expect(geminiService.scoreResume({ skills: ['Node.js'] }, studentUser._id)).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    await expect(geminiService.simulateCareerPath('{}', 'Staff Engineer', studentUser._id)).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    await expect(geminiService.generateInterviewQuestions('{}', 'Backend')).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    await expect(geminiService.evaluateInterviewAnswer('Q', 'A')).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    await expect(geminiService.generateNegotiationPoints('{}', 'SWE', 120000, null)).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    await expect(geminiService.exportLinkedInSummary('{}')).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    await expect(geminiService.translateResume({}, 'es')).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    await expect(geminiService.proposeResumeEdit({}, 'tighten bullets')).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    await expect(claudeService.generateText('Hello')).rejects.toMatchObject({
      statusCode: 503,
      unavailable: true
    });
    expect(await claudeService.generateNewsSummary('Headline', 'Body')).toBeNull();

    // Express endpoints using Gemini also fail closed 503
    const noteAiRes = await request(app)
      .post('/api/ai/generate-content')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ noteId: testNote._id.toString(), type: 'summary' });
    expect(noteAiRes.status).toBe(503);
    expect(noteAiRes.body.unavailable).toBe(true);

    const quizDraftRes = await request(app)
      .post('/api/quizzes/ai-draft-questions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ topic: 'Graphs', count: 3 });
    expect(quizDraftRes.status).toBe(503);

    const quizCheckRes = await request(app)
      .post('/api/quizzes/ai-check')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ questionText: 'What is BFS?', options: ['A', 'B'], correctOptionIndex: 0 });
    expect(quizCheckRes.status).toBe(503);

    const collegeRecRes = await request(app)
      .post('/api/colleges/recommend')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ scores: { gpa: 3.8 }, course: 'CS' });
    expect(collegeRecRes.status).toBe(503);

    await StudentProfile.create({
      userId: studentUser._id,
      branchOfInterest: 'CS',
      budgetRange: '50k',
      locationPreference: 'Any',
      priorities: ['Placements'],
      currentAcademicStanding: 'Junior'
    });
    const mentorChatRes = await request(app)
      .post('/api/mentor/chat')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ message: 'Which college fits?' });
    expect(mentorChatRes.status).toBe(503);
  });

  test('GeminiService with mocked SDK parses JSON response, tracks usage & enforces daily limit safely', async () => {
    process.env.GEMINI_API_KEY = 'test-real-looking-gemini-key';
    geminiService.syncConfig();

    const mockGenerateContent = jest.fn().mockResolvedValue({
      response: {
        text: () =>
          '```json\n{"score":88,"breakdown":{"keyword_relevance":"Excellent","formatting":"Good","quantified_impact":"Good","completeness":"Good","action_verb_strength":"Good"},"tips":[]}\n```'
      }
    });
    const spy = jest.spyOn(geminiService, 'getModel').mockReturnValue({ generateContent: mockGenerateContent });

    // Non-ObjectId user string (legacy healthMonitorJob edge case) must not throw CastError
    const noCastErrResult = await geminiService.scoreResume({ skills: ['React'] }, 'General Application');
    expect(noCastErrResult.score).toBe(88);

    // Valid user tracks daily GeminiUsage
    const trackedResult = await geminiService.scoreResume({ skills: ['React'] }, studentUser._id.toString());
    expect(trackedResult.score).toBe(88);
    const usageDoc = await GeminiUsage.findOne({ userId: studentUser._id, feature: 'ats_score' });
    expect(usageDoc.calls).toBe(1);

    // Exceeding 50/day limit fails with 429
    usageDoc.calls = 50;
    await usageDoc.save();
    await expect(geminiService.scoreResume({ skills: ['React'] }, studentUser._id.toString())).rejects.toMatchObject({
      statusCode: 429
    });

    spy.mockRestore();
    delete process.env.GEMINI_API_KEY;
    geminiService.syncConfig();
  });

  test('Payments & Subscriptions fail closed when unconfigured and disable legacy mock-success grant', async () => {
    const subRes = await request(app)
      .post('/api/subscriptions/create-checkout-session')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ tier: 'pro' });
    expect(subRes.status).toBe(503);

    const payRes = await request(app)
      .post('/api/payments/create-checkout-session')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(payRes.status).toBe(503);

    const mockSuccessRes = await request(app)
      .post('/api/payments/mock-success')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(mockSuccessRes.status).toBe(410);

    const freshUser = await User.findById(studentUser._id);
    expect(freshUser.subscriptionTier).toBe('free');
  });

  test('Stripe webhook verifies signature, updates subscription lifecycle idempotently & handles refunds/bookings', async () => {
    const webhookSecret = 'whsec_test_phase6_signing_secret_123';
    process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;
    const stripeClient = require('stripe')('sk_test_signing_only');

    const signAndSend = async (eventObj) => {
      const payload = JSON.stringify(eventObj);
      const sigHeader = stripeClient.webhooks.generateTestHeaderString({
        payload,
        secret: webhookSecret
      });
      return request(app)
        .post('/api/webhooks/stripe')
        .set('stripe-signature', sigHeader)
        .set('Content-Type', 'application/json')
        .send(payload);
    };

    // 1. Subscription checkout completed -> upgrades user to 'pro' + logs StripeEvent
    const subEvent = {
      id: 'evt_sub_complete_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_sub_1',
          client_reference_id: studentUser._id.toString(),
          metadata: { purpose: 'subscription', userId: studentUser._id.toString(), tier: 'pro' }
        }
      }
    };
    const res1 = await signAndSend(subEvent);
    expect(res1.status).toBe(200);
    expect(res1.body.received).toBe(true);
    expect(res1.body.duplicate).toBeUndefined();
    expect((await User.findById(studentUser._id)).subscriptionTier).toBe('pro');
    expect((await StripeEvent.findOne({ eventId: 'evt_sub_complete_1' })).status).toBe('processed');

    // 2. Duplicate replay returns duplicate=true and skips duplicate notification
    const notifCountBeforeReplay = await Notification.countDocuments({ userId: studentUser._id });
    const replayRes = await signAndSend(subEvent);
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.duplicate).toBe(true);
    expect(await Notification.countDocuments({ userId: studentUser._id })).toBe(notifCountBeforeReplay);

    // 3. Payment failed notification
    const failRes = await signAndSend({
      id: 'evt_inv_fail_1',
      type: 'invoice.payment_failed',
      data: { object: { metadata: { userId: studentUser._id.toString() } } }
    });
    expect(failRes.status).toBe(200);
    expect(await Notification.findOne({ userId: studentUser._id, type: 'subscription_failure' })).toBeTruthy();

    // 4. Subscription deleted downgrades back to free
    const delRes = await signAndSend({
      id: 'evt_sub_del_1',
      type: 'customer.subscription.deleted',
      data: { object: { metadata: { userId: studentUser._id.toString() } } }
    });
    expect(delRes.status).toBe(200);
    expect((await User.findById(studentUser._id)).subscriptionTier).toBe('free');

    // 5. Mentor booking payment + charge.refunded lifecycle
    const mentor = await MentorProfile.create({
      user_id: mentorOwnerUser._id,
      title: 'Principal Engineer',
      pricePerHour: 100,
      verificationStatus: 'approved',
      isActive: true
    });
    const booking = await MentorBooking.create({
      mentorId: mentor._id,
      menteeId: studentUser._id,
      scheduledAt: new Date(Date.now() + 86400000),
      status: 'requested',
      paymentStatus: 'pending',
      pricePaid: 100,
      stripeSessionId: 'cs_mentor_1'
    });

    const bookRes = await signAndSend({
      id: 'evt_mentor_paid_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_mentor_1', amount_total: 10000, payment_intent: 'pi_mentor_1', metadata: {} } }
    });
    expect(bookRes.status).toBe(200);
    const confirmedBooking = await MentorBooking.findById(booking._id);
    expect(confirmedBooking.status).toBe('confirmed');
    expect(confirmedBooking.paymentStatus).toBe('paid');
    const payout = await PayoutTracking.findOne({ bookingId: booking._id });
    expect(payout.amountEarned).toBe(90);
    expect(payout.platformFee).toBe(10);

    const refundRes = await signAndSend({
      id: 'evt_mentor_refund_1',
      type: 'charge.refunded',
      data: { object: { payment_intent: 'pi_mentor_1' } }
    });
    expect(refundRes.status).toBe(200);
    expect((await MentorBooking.findById(booking._id)).paymentStatus).toBe('refunded');

    delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  test('Push, Calendar, OAuth, Video & Notification notifyUser fail safely & enforce contracts', async () => {
    // Web Push unconfigured
    expect((await request(app).get('/api/push/vapid-public-key')).status).toBe(503);
    expect((await request(app).post('/api/push/test').set('Authorization', `Bearer ${studentToken}`)).status).toBe(503);

    // Calendar unconfigured
    expect((await request(app).get('/api/calendar/auth/google').set('Authorization', `Bearer ${studentToken}`)).status).toBe(503);
    expect(await calendarService.getBusyBlocks(studentUser._id, new Date(), new Date())).toEqual([]);

    // Daily video unconfigured
    await expect(videoService.createRoom('b1', new Date())).rejects.toMatchObject({ statusCode: 503, unavailable: true });
    await expect(videoService.createMeetingToken('r1', 'user')).rejects.toMatchObject({ statusCode: 503, unavailable: true });

    // Social OAuth unconfigured
    expect((await request(app).get('/api/auth/google')).status).toBe(503);
    expect((await request(app).get('/api/auth/github')).status).toBe(503);

    // notificationService.notifyUser alias works without TypeError (fixes quoteExpirationWorker & repairController)
    const created = await notificationService.notifyUser(studentUser._id, {
      title: 'Quote Expired',
      message: 'Your quote expired safely',
      type: 'repair_update'
    });
    expect(created).toBeTruthy();
    expect(created.message).toBe('Your quote expired safely');

    // emailService respects MOCK_EMAIL cleanly
    await expect(emailService.sendResetPasswordEmail('phase6.student@studenthub.test', 'tok123')).resolves.toBeUndefined();

    // Socket.IO auth rejects missing token and accepts valid token
    await new Promise((resolve) => {
      authenticateSocket({ handshake: { auth: {}, headers: {} } }, (err) => {
        expect(err).toBeTruthy();
        resolve();
      });
    });
    await new Promise((resolve) => {
      const sock = { handshake: { auth: { token: studentToken }, headers: {} } };
      authenticateSocket(sock, (err) => {
        expect(err).toBeUndefined();
        expect(sock.authUser.id).toBe(studentUser._id.toString());
        resolve();
      });
    });

    // apiSyncService blocks SSRF metadata / loopback endpoints
    const badSource = await ScholarshipDataSource.create({
      name: 'Unsafe SSRF Source',
      apiEndpoint: 'http://169.254.169.254/latest/meta-data',
      isActive: true,
      authMethod: 'none',
      syncFrequency: 'daily',
      fieldMapping: { title: 'title', url: 'url' },
      createdBy: studentUser._id
    });
    await apiSyncService.runApiSync(badSource._id);
    const updatedSource = await ScholarshipDataSource.findById(badSource._id);
    expect(updatedSource.lastSyncStatus).toBe('failed');
    expect(updatedSource.lastSyncErrorDetail).toMatch(/Blocked private or reserved IP address/);
  });
});
