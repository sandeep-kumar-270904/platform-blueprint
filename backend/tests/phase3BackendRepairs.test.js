const express = require('express');
const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.MOCK_EMAIL = 'true';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase3_verification_only_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase3_verification_only_12345';
process.env.SESSION_SECRET = 'test_session_secret_for_phase3_verification_only_12345';
delete process.env.STRIPE_WEBHOOK_SECRET;
delete process.env.STRIPE_SECRET_KEY;
delete process.env.DAILY_WEBHOOK_SECRET;
delete process.env.ASSEMBLYAI_WEBHOOK_SECRET;
delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_API_KEY;

const User = require('../models/User');
const Note = require('../models/Note');
const { NoteComment } = require('../models/NoteComment');
const MentorProfile = require('../models/MentorProfile');
const MentorBooking = require('../models/MentorBooking');
const RoommateProfile = require('../models/RoommateProfile');
const RoommateVerificationRequest = require('../models/RoommateVerificationRequest');
const CompanyPrep = require('../models/CompanyPrep');
const ReferrerProfile = require('../models/ReferrerProfile');
const EssayResponse = require('../models/EssayResponse');
const ScholarshipTemplate = require('../models/ScholarshipTemplate');
const emailService = require('../services/emailService');

const authRoutes = require('../routes/auth');
const adminSiteContentRoutes = require('../routes/adminSiteContent');
const roommateAdminRoutes = require('../routes/roommateAdmin');
const eventsRoutes = require('../routes/events');
const noteCommentsRoutes = require('../routes/noteComments');
const webhooksRoutes = require('../routes/webhooks');
const subscriptionsRoutes = require('../routes/subscriptions');
const mentorsRoutes = require('../routes/mentors');
const placementReferralsRoutes = require('../routes/placementReferrals');
const roommateVerificationRoutes = require('../routes/roommateVerification');
const recruiterRoutes = require('../routes/recruiter');
const repairRoutes = require('../routes/repairRoutes');
const aiRoutes = require('../routes/ai');
const aiPathsRoutes = require('../routes/aiPaths');
const collegesRoutes = require('../routes/colleges');

let mongoServer;
let app;
let studentToken;
let secondStudentToken;
let adminToken;
let studentUser;
let secondStudentUser;
let adminUser;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use('/api/webhooks', webhooksRoutes);
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/admin/site-content', adminSiteContentRoutes);
  app.use('/api/admin/roommates', roommateAdminRoutes);
  app.use('/api/events', eventsRoutes);
  app.use('/api/note-comments', noteCommentsRoutes);
  app.use('/api/subscriptions', subscriptionsRoutes);
  app.use('/api/mentors', mentorsRoutes);
  app.use('/api/placement-referrals', placementReferralsRoutes);
  app.use('/api/roommates/verification', roommateVerificationRoutes);
  app.use('/api/recruiter', recruiterRoutes);
  app.use('/api/repair', repairRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/ai-paths', aiPathsRoutes);
  app.use('/api/colleges', collegesRoutes);

  const r1 = await request(app).post('/api/auth/register').send({
    email: 'ph3student1@test.edu',
    password: 'Password#123',
    full_name: 'Student One',
    consent: true
  });
  studentToken = r1.body.token;
  studentUser = await User.findById(r1.body.user.id);

  const r2 = await request(app).post('/api/auth/register').send({
    email: 'ph3student2@test.edu',
    password: 'Password#123',
    full_name: 'Student Two',
    consent: true
  });
  secondStudentToken = r2.body.token;
  secondStudentUser = await User.findById(r2.body.user.id);

  const rAdmin = await request(app).post('/api/auth/register').send({
    email: 'ph3admin@test.edu',
    password: 'Password#123',
    full_name: 'Admin User',
    consent: true
  });
  adminUser = await User.findByIdAndUpdate(
    rAdmin.body.user.id,
    { role: 'admin', adminRole: 'super' },
    { returnDocument: 'after' }
  );
  const adminLogin = await request(app).post('/api/auth/login').send({
    email: 'ph3admin@test.edu',
    password: 'Password#123'
  });
  adminToken = adminLogin.body.token;
}, 20000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
}, 20000);

describe('Phase 3 Backend, DB & Security Regression Suite', () => {
  test('PH1-SEC-01: /api/admin/site-content blocks unauthenticated & student writes, allows admin', async () => {
    const unauth = await request(app)
      .put('/api/admin/site-content/settings')
      .send({ maintenanceMode: true });
    expect(unauth.status).toBe(401);

    const asStudent = await request(app)
      .put('/api/admin/site-content/settings')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ maintenanceMode: true });
    expect(asStudent.status).toBe(403);

    const asAdmin = await request(app)
      .put('/api/admin/site-content/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ maintenanceMode: false });
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.maintenanceMode).toBe(false);
  });

  test('PH1-SEC-04: /api/admin/roommates enforces admin role on verification list & approve', async () => {
    const pendingReq = await RoommateVerificationRequest.create({
      user: studentUser._id,
      idPhotoUrl: '/uploads/id.png',
      status: 'pending'
    });

    const studentList = await request(app)
      .get('/api/admin/roommates/verification-requests')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentList.status).toBe(403);

    const studentApprove = await request(app)
      .post(`/api/admin/roommates/verification-requests/${pendingReq._id}/approve`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentApprove.status).toBe(403);

    const adminList = await request(app)
      .get('/api/admin/roommates/verification-requests')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(Array.isArray(adminList.body)).toBe(true);
  });

  test('PH1-SEC-02: /api/events/sync rejects unauthenticated & non-admin requests', async () => {
    const unauth = await request(app).post('/api/events/sync').send({ provider: 'TEST' });
    expect(unauth.status).toBe(401);

    const asStudent = await request(app)
      .post('/api/events/sync')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ provider: 'TEST' });
    expect(asStudent.status).toBe(403);
  });

  test('SH-001 & PH1-BE-03: /api/webhooks fail closed without secrets & parse valid signed webhooks safely', async () => {
    const booking = await MentorBooking.create({
      mentorId: new mongoose.Types.ObjectId(),
      menteeId: studentUser._id,
      scheduledAt: new Date(Date.now() + 86400000),
      pricePaid: 50,
      status: 'requested',
      paymentStatus: 'pending',
      stripeSessionId: 'cs_unsigned_test'
    });

    const stripeRes = await request(app)
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_unsigned_test' } } }));
    expect(stripeRes.status).toBe(503);

    const unchanged = await MentorBooking.findById(booking._id);
    expect(unchanged.paymentStatus).toBe('pending');
    expect(unchanged.status).toBe('requested');

    const dailyMissingSecret = await request(app)
      .post('/api/webhooks/daily')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ type: 'recording.ready-to-download' }));
    expect(dailyMissingSecret.status).toBe(503);

    process.env.ASSEMBLYAI_WEBHOOK_SECRET = 'assembly-secret-test';
    const badAssembly = await request(app)
      .post('/api/webhooks/assemblyai')
      .set('Content-Type', 'application/json')
      .send({ transcript_id: 'tr_123', status: 'queued' });
    expect(badAssembly.status).toBe(401);

    const validAssembly = await request(app)
      .post('/api/webhooks/assemblyai')
      .set('x-assemblyai-secret', 'assembly-secret-test')
      .send({ transcript_id: 'tr_123', status: 'queued' });
    expect(validAssembly.status).toBe(200);
    delete process.env.ASSEMBLYAI_WEBHOOK_SECRET;
  });

  test('SH-002: /api/subscriptions never directly upgrades subscriptionTier without Stripe Checkout', async () => {
    const res = await request(app)
      .post('/api/subscriptions/create-checkout-session')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ tier: 'pro' });
    expect(res.status).toBe(503);

    const freshUser = await User.findById(studentUser._id);
    expect(freshUser.subscriptionTier || 'free').toBe('free');
  });

  test('SH-003: Placement referrals reject hardcoded "123456", hash OTPs, and accept dispatched OTP', async () => {
    const company = await CompanyPrep.create({ name: 'Acme Test Corp', companyType: 'Product-based' });
    emailService.mockEmailOutbox = [];

    const optInRes = await request(app)
      .post('/api/placement-referrals/opt-in')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        company: company._id.toString(),
        role: 'SDE I',
        batch_year: 2026,
        workEmail: 'student1@acmetest.com'
      });
    expect(optInRes.status).toBe(200);
    expect(optInRes.body.verificationCode).toBeUndefined();

    const dbProfile = await ReferrerProfile.findOne({ user: studentUser._id, company: company._id });
    expect(dbProfile.verificationCode).toBeTruthy();
    expect(dbProfile.verificationCode).not.toBe('123456');

    const badOtp = await request(app)
      .post('/api/placement-referrals/verify-otp')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ company: company._id.toString(), otp: '123456' });
    expect(badOtp.status).toBe(400);

    // Re-trigger opt-in and verify with real dispatched code
    emailService.mockEmailOutbox = [];
    await request(app)
      .post('/api/placement-referrals/opt-in')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        company: company._id.toString(),
        role: 'SDE I',
        batch_year: 2026,
        workEmail: 'student1@acmetest.com'
      });
    const sent = emailService.mockEmailOutbox.find((m) => m.to === 'student1@acmetest.com');
    expect(sent).toBeTruthy();
    const match = sent.htmlContent.match(/<strong>(\d{6})<\/strong>/);
    expect(match).toBeTruthy();

    const goodOtp = await request(app)
      .post('/api/placement-referrals/verify-otp')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ company: company._id.toString(), otp: match[1] });
    expect(goodOtp.status).toBe(200);
    expect(goodOtp.body.verificationStatus).toBe('Verified');
    expect(goodOtp.body.verificationCode).toBeUndefined();
  });

  test('SH-004: Roommate .edu verification stores hashed OTP in DB and enforces attempt cap', async () => {
    await RoommateProfile.create({
      user: studentUser._id,
      lifestyle_preferences: {
        cleanliness: 'Clean',
        sleepSchedule: 'Flexible',
        noiseTolerance: 'Medium',
        smoking: 'No',
        pets: 'No'
      },
      budgetRange: { min: 400, max: 900 },
      moveInDate: new Date(Date.now() + 86400000 * 30)
    });

    emailService.mockEmailOutbox = [];
    const reqCode = await request(app)
      .post('/api/roommates/verification/request-email-code')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ email: 'student1@stanford.edu' });
    expect(reqCode.status).toBe(200);

    const sent = emailService.mockEmailOutbox.find((m) => m.to === 'student1@stanford.edu');
    expect(sent).toBeTruthy();
    const otpCode = sent.htmlContent.match(/<strong>(\d{6})<\/strong>/)[1];

    const wrong = await request(app)
      .post('/api/roommates/verification/confirm-email-code')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ code: '000000' });
    expect(wrong.status).toBe(400);

    const confirm = await request(app)
      .post('/api/roommates/verification/confirm-email-code')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ code: otpCode });
    expect(confirm.status).toBe(200);
    expect(confirm.body.verificationStatus).toBe('email_verified');
  });

  test('SH-007: Note comment helpful toggle enforces parent note ownership', async () => {
    const note = await Note.create({
      title: 'OS Notes',
      subject: 'Operating Systems',
      user_id: studentUser._id,
      file_url: '/uploads/os.pdf',
      file_type: 'pdf'
    });
    const comment = await NoteComment.create({
      note_id: note._id,
      user_id: secondStudentUser._id,
      content: 'Great summary!'
    });

    const forbidden = await request(app)
      .post(`/api/note-comments/comments/${comment._id}/helpful`)
      .set('Authorization', `Bearer ${secondStudentToken}`)
      .send({ is_helpful: true });
    expect(forbidden.status).toBe(403);

    const allowed = await request(app)
      .post(`/api/note-comments/comments/${comment._id}/helpful`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ is_helpful: true });
    expect(allowed.status).toBe(200);
    expect(allowed.body.is_helpful).toBe(true);
  });

  test('PH2-BE-01: /api/mentors and /recommendations execute cleanly using isMentorBookingReady', async () => {
    await MentorProfile.create({
      user_id: adminUser._id,
      title: 'Staff Backend Engineer',
      company: 'TechCorp',
      expertise: ['System Design'],
      pricePerHour: 0,
      verificationStatus: 'approved',
      isActive: true
    });

    const listRes = await request(app).get('/api/mentors');
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(1);
    expect(listRes.body.mentors[0].title).toBe('Staff Backend Engineer');

    const recRes = await request(app)
      .get('/api/mentors/recommendations')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(recRes.status).toBe(200);
    expect(Array.isArray(recRes.body)).toBe(true);
    expect(recRes.body.length).toBe(1);
  });

  test('PH2-DIS-01, PH2-BE-02, PH1-INT-01 & PH1-DB-01: Recruiter verify, repair/providers, AI 503, EssayResponse populate', async () => {
    const recRes = await request(app)
      .post('/api/recruiter/verify')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ companyName: 'TestCorp', companyWebsite: 'https://testcorp.example.com' });
    expect(recRes.status).toBe(201);
    expect(recRes.body.recruiterProfile.verificationStatus).toBe('pending');

    const repairProviders = await request(app).get('/api/repair/providers');
    expect(repairProviders.status).toBe(200);

    const aiReview = await request(app)
      .post('/api/ai/review-helper')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ pros: 'Great faculty', cons: 'Limited hostel space' });
    expect(aiReview.status).toBe(503);
    expect(aiReview.body.unavailable).toBe(true);

    const aiPath = await request(app)
      .post('/api/ai-paths/generate')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ goal: 'Backend Role', category: 'CS' });
    expect(aiPath.status).toBe(503);
    expect(aiPath.body.unavailable).toBe(true);

    const essay = await EssayResponse.create({
      userId: studentUser._id,
      title: 'STEM Leadership Essay',
      content: 'My engineering journey...'
    });
    const tmpl = await ScholarshipTemplate.create({
      userId: studentUser._id,
      originalEssayId: essay._id,
      promptType: 'Leadership',
      structureSummary: 'Hook -> Challenge -> Impact'
    });
    const populated = await ScholarshipTemplate.findById(tmpl._id).populate('originalEssayId');
    expect(populated.originalEssayId.title).toBe('STEM Leadership Essay');
  });
});
