const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.MOCK_EMAIL = 'true';
process.env.FRONTEND_URL = 'http://localhost:8080';
process.env.JWT_SECRET = 'test_jwt_secret_for_email_service_verification_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_email_service_12345';
process.env.SESSION_SECRET = 'test_session_secret_for_email_service_12345';

const User = require('../models/User');
const NotificationPreference = require('../models/NotificationPreference');
const StudyGroup = require('../models/StudyGroup');
const emailService = require('../services/emailService');
const authRoutes = require('../routes/auth');
const invitesRoutes = require('../routes/invites');
const adminRoutes = require('../routes/admin');

let mongoServer;
let app;

const makeToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/invites', invitesRoutes);
  app.use('/api/admin', adminRoutes);
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 30000);

beforeEach(async () => {
  emailService.mockEmailOutbox = [];
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

describe('Email Service: Welcome, Verification, Invites, Transport & XSS Safety', () => {
  test('POST /api/auth/register sends StudentHub welcome+verify email, verify-email sends verified welcome, and resend-verification works', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      email: 'welcome.student@university.edu',
      password: 'Password123!',
      username: 'welcome_student',
      full_name: 'Nidhi <script>alert(1)</script> Sharma',
      consent: true,
    });

    expect(regRes.status).toBe(201);
    await new Promise((r) => setTimeout(r, 60));

    expect(emailService.mockEmailOutbox.length).toBeGreaterThanOrEqual(1);
    const welcomeMail = emailService.mockEmailOutbox.find((m) => m.to === 'welcome.student@university.edu');
    expect(welcomeMail).toBeDefined();
    expect(welcomeMail.subject).toMatch(/Welcome to StudentHub/i);
    // XSS escaped properly
    expect(welcomeMail.htmlContent).not.toContain('<script>alert(1)</script>');
    expect(welcomeMail.htmlContent).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    // Footer plain link object bug fixed
    expect(welcomeMail.htmlContent).not.toContain('[object Object]');
    expect(welcomeMail.htmlContent).toContain('http://localhost:8080/verify-email?token=');

    const savedUser = await User.findOne({ email: 'welcome.student@university.edu' });
    expect(savedUser.isEmailVerified).toBe(false);
    expect(savedUser.emailVerificationToken).toBeTruthy();

    // Resend verification email
    const token = makeToken(savedUser);
    emailService.mockEmailOutbox = [];
    const resendRes = await request(app)
      .post('/api/auth/resend-verification')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(resendRes.status).toBe(200);
    expect(emailService.mockEmailOutbox.length).toBe(1);
    expect(emailService.mockEmailOutbox[0].subject).toMatch(/Confirm your StudentHub email/i);

    const refreshedUser = await User.findById(savedUser._id);
    emailService.mockEmailOutbox = [];
    const verifyRes = await request(app).post('/api/auth/verify-email').send({
      token: refreshedUser.emailVerificationToken,
    });
    expect(verifyRes.status).toBe(200);

    await new Promise((r) => setTimeout(r, 60));
    const verifiedMail = emailService.mockEmailOutbox.find((m) => m.to === 'welcome.student@university.edu');
    expect(verifiedMail).toBeDefined();
    expect(verifiedMail.subject).toMatch(/Email Verified/i);
  });

  test('sendInvitationEmail escapes user input and respects target user opt-out preferences', async () => {
    const [inviter, optedOutUser] = await Promise.all([
      User.create({
        username: 'inviter_user',
        email: 'inviter@university.edu',
        password: 'Password123!',
        role: 'student',
        full_name: 'Rohan Mehta',
      }),
      User.create({
        username: 'quiet_user',
        email: 'quiet@university.edu',
        password: 'Password123!',
        role: 'student',
        full_name: 'Quiet Peer',
      }),
    ]);

    const group = await StudyGroup.create({
      name: 'Algorithms Circle',
      description: 'Daily DSA practice',
      owner_id: inviter._id,
      category: 'Algorithms',
      memberships: [{ user: inviter._id, role: 'owner', status: 'active' }],
    });

    // External email invite triggers invitation email cleanly
    const emailInv = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${makeToken(inviter)}`)
      .send({
        type: 'study_group',
        studyGroupId: group._id.toString(),
        inviteeEmail: 'newpeer@college.edu',
        note: 'Join us <img src=x onerror=alert(1)>',
      });

    expect(emailInv.status).toBe(201);
    await new Promise((r) => setTimeout(r, 50));
    const invMail = emailService.mockEmailOutbox.find((m) => m.to === 'newpeer@college.edu');
    expect(invMail).toBeDefined();
    expect(invMail.htmlContent).toContain('/invite/');
    expect(invMail.htmlContent).not.toContain('<img src=x onerror=alert(1)>');

    // Opted-out user does NOT receive unsolicited invite email
    await NotificationPreference.create({
      user_id: optedOutUser._id,
      toggles: { phase1: { group_invites: false } },
    });
    emailService.mockEmailOutbox = [];
    const targetInv = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${makeToken(inviter)}`)
      .send({
        type: 'study_group',
        studyGroupId: group._id.toString(),
        targetUserId: optedOutUser._id.toString(),
      });
    expect(targetInv.status).toBe(201);
    await new Promise((r) => setTimeout(r, 40));
    expect(emailService.mockEmailOutbox.find((m) => m.to === 'quiet@university.edu')).toBeUndefined();
  });

  test('emailService blocks unsafe javascript: URLs and admin email-status/test enforces RBAC', async () => {
    await emailService.sendApplicationSubmittedEmail(
      'applicant@university.edu',
      'Frontend Intern',
      'javascript:alert(1)'
    );
    const appMail = emailService.mockEmailOutbox.find((m) => m.to === 'applicant@university.edu');
    expect(appMail).toBeDefined();
    expect(appMail.htmlContent).not.toContain('javascript:');

    const [student, admin] = await Promise.all([
      User.create({
        username: 'reg_student',
        email: 'reg@university.edu',
        password: 'Password123!',
        role: 'student',
      }),
      User.create({
        username: 'admin_user',
        email: 'admin@university.edu',
        password: 'Password123!',
        role: 'admin',
        full_name: 'Platform Admin',
      }),
    ]);

    const denied = await request(app)
      .get('/api/admin/email-status')
      .set('Authorization', `Bearer ${makeToken(student)}`);
    expect(denied.status).toBe(403);

    const statusRes = await request(app)
      .get('/api/admin/email-status')
      .set('Authorization', `Bearer ${makeToken(admin)}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.transportMode).toBe('mock');

    emailService.mockEmailOutbox = [];
    const testRes = await request(app)
      .post('/api/admin/email-test')
      .set('Authorization', `Bearer ${makeToken(admin)}`)
      .send({ recipientEmail: 'smoke@university.edu' });
    expect(testRes.status).toBe(200);
    expect(emailService.mockEmailOutbox.find((m) => m.to === 'smoke@university.edu')).toBeDefined();
  });

  test('emailService prioritizes Gmail API OAuth2 over Resend fallback and builds raw MIME via sendViaGmailApi', async () => {
    const prevMock = process.env.MOCK_EMAIL;
    const prevUser = process.env.EMAIL_USER;
    const prevClient = process.env.EMAIL_CLIENT_ID;
    const prevSecret = process.env.EMAIL_CLIENT_SECRET;
    const prevRefresh = process.env.EMAIL_REFRESH_TOKEN;
    const prevResend = process.env.RESEND_API_KEY;
    const sendSpy = jest.spyOn(emailService, 'sendViaGmailApi').mockResolvedValue({ data: { id: 'msg_123' } });

    try {
      process.env.MOCK_EMAIL = 'false';
      process.env.EMAIL_USER = 'studenthub.official.support@gmail.com';
      process.env.EMAIL_CLIENT_ID = 'test_client_id';
      process.env.EMAIL_CLIENT_SECRET = 'test_client_secret';
      process.env.EMAIL_REFRESH_TOKEN = 'test_refresh_token';
      process.env.RESEND_API_KEY = 're_ignored_when_gmail_configured';

      expect(emailService.getEmailTransportMode()).toBe('gmail_api');
      await emailService.sendGenericNotificationEmail('peer@college.edu', {
        title: 'Gmail API Test',
        message: 'Delivered via Google Gmail API',
        actionUrl: '/pilot',
      });

      expect(sendSpy).toHaveBeenCalledTimes(1);
      expect(sendSpy.mock.calls[0][0]).toMatchObject({
        to: 'peer@college.edu',
        subject: 'Gmail API Test',
      });
    } finally {
      sendSpy.mockRestore();
      if (prevMock !== undefined) process.env.MOCK_EMAIL = prevMock;
      else delete process.env.MOCK_EMAIL;
      if (prevUser !== undefined) process.env.EMAIL_USER = prevUser;
      else delete process.env.EMAIL_USER;
      if (prevClient !== undefined) process.env.EMAIL_CLIENT_ID = prevClient;
      else delete process.env.EMAIL_CLIENT_ID;
      if (prevSecret !== undefined) process.env.EMAIL_CLIENT_SECRET = prevSecret;
      else delete process.env.EMAIL_CLIENT_SECRET;
      if (prevRefresh !== undefined) process.env.EMAIL_REFRESH_TOKEN = prevRefresh;
      else delete process.env.EMAIL_REFRESH_TOKEN;
      if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend;
      else delete process.env.RESEND_API_KEY;
    }
  });
});
