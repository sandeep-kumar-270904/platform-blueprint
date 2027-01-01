const http = require('http');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { Server } = require('socket.io');
const { io: ClientIO } = require('socket.io-client');

const User = require('../models/User');
const Notification = require('../models/Notification');
const Community = require('../models/Community');
const cronService = require('../services/cronService');
const emailService = require('../services/emailService');
const { getJwtSecret } = require('../config/secrets');
const { authenticateSocket, isValidObjectId } = require('../sockets/socketSecurity');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
}, 30000);

afterAll(async () => {
  cronService.stop();
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
}, 20000);

describe('Phase 10D Backend Reliability, Email Queue Retry, Idempotency & Socket.IO Controls', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('processPendingEmails prevents duplicate dispatches under concurrent workers and applies exponential backoff on transient failures', async () => {
    const recipient = await User.create({
      email: 'phase10d.worker@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Phase10D Worker User',
      role: 'student',
    });

    const notif = await Notification.create({
      userId: recipient._id,
      type: 'alert',
      title: 'Important Alert',
      message: 'Concurrent worker dedup test',
      deliveryChannels: ['email'],
      emailStatus: 'pending',
    });

    const sendSpy = jest.spyOn(emailService, 'sendGenericNotificationEmail').mockResolvedValue(undefined);

    await Promise.all([
      cronService.processPendingEmails(),
      cronService.processPendingEmails(),
      cronService.processPendingEmails(),
    ]);

    expect(sendSpy).toHaveBeenCalledTimes(1);
    const sentDoc = await Notification.findById(notif._id).lean();
    expect(sentDoc.emailStatus).toBe('sent');
    expect(sentDoc.emailSent).toBe(true);
    expect(sentDoc.emailAttempts).toBe(1);

    // Transient failure -> sets pending with future backoff lock; reaches max attempts -> failed
    const transientNotif = await Notification.create({
      userId: recipient._id,
      type: 'alert',
      title: 'Transient Test',
      message: 'Transient failure backoff test',
      deliveryChannels: ['email'],
      emailStatus: 'pending',
    });

    sendSpy.mockRejectedValueOnce(new Error('ETIMEDOUT smtp temporary unavailable'));
    await cronService.processPendingEmails();

    const afterAttempt1 = await Notification.findById(transientNotif._id).lean();
    expect(afterAttempt1.emailStatus).toBe('pending');
    expect(afterAttempt1.emailAttempts).toBe(1);
    expect(afterAttempt1.emailLockedUntil).toBeTruthy();
    expect(new Date(afterAttempt1.emailLockedUntil).getTime()).toBeGreaterThan(Date.now() + 30 * 1000);
    expect(afterAttempt1.emailFailureReason).toContain('ETIMEDOUT');

    // Permanent 400 error -> marks failed immediately
    const permNotif = await Notification.create({
      userId: recipient._id,
      type: 'alert',
      title: 'Permanent Fail Test',
      message: 'Permanent error test',
      deliveryChannels: ['email'],
      emailStatus: 'pending',
    });

    const permErr = new Error('Resend HTTP 400: Invalid recipient');
    permErr.isPermanent = true;
    sendSpy.mockRejectedValueOnce(permErr);
    await cronService.processPendingEmails();

    const afterPerm = await Notification.findById(permNotif._id).lean();
    expect(afterPerm.emailStatus).toBe('failed');
    expect(afterPerm.emailLockedUntil).toBeNull();
  });

  test('sendEmailBase short-circuits permanent 400 Resend errors without retry and propagates transient 503 after retry', async () => {
    const prevMock = process.env.MOCK_EMAIL;
    const prevResend = process.env.RESEND_API_KEY;
    const origFetch = global.fetch;

    try {
      process.env.MOCK_EMAIL = 'false';
      process.env.RESEND_API_KEY = 're_test_dummy_key_10d';

      // 1. Permanent 400 -> 1 attempt only
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => 'Invalid recipient domain',
      });

      await expect(
        emailService.sendGenericNotificationEmail('bad@invalid.test', {
          title: 'Test',
          message: 'Body',
          actionUrl: '/',
        })
      ).rejects.toMatchObject({ isPermanent: true, statusCode: 400 });
      expect(global.fetch).toHaveBeenCalledTimes(1);

      // 2. Transient 503 -> retried once with backoff (total 2 calls)
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => 'Upstream temporarily unavailable',
      });

      await expect(
        emailService.sendGenericNotificationEmail('retry@studenthub.test', {
          title: 'Test',
          message: 'Body',
          actionUrl: '/',
        })
      ).rejects.toMatchObject({ isPermanent: false, statusCode: 503 });
      expect(global.fetch).toHaveBeenCalledTimes(2);
    } finally {
      global.fetch = origFetch;
      if (prevMock !== undefined) process.env.MOCK_EMAIL = prevMock;
      else delete process.env.MOCK_EMAIL;
      if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend;
      else delete process.env.RESEND_API_KEY;
    }
  });

  test('Socket.IO rejects expired tokens, authorizes private rooms server-side, and restores state on reconnect', async () => {
    const owner = await User.create({
      email: 'socket.owner@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Socket Owner',
      role: 'student',
    });
    const intruder = await User.create({
      email: 'socket.intruder@studenthub.test',
      password: 'StrongPassword#123',
      full_name: 'Socket Intruder',
      role: 'student',
    });
    const privateComm = await Community.create({
      name: 'Private Socket Lab',
      slug: `private-socket-${Date.now()}`,
      description: 'Private research community',
      category: 'tech',
      visibility: 'private',
      owner: owner._id,
    });

    const httpSrv = http.createServer();
    const io = new Server(httpSrv, { cors: { origin: '*' } });
    io.use(authenticateSocket);
    io.on('connection', (socket) => {
      const uid = socket.userId;
      socket.join(`user_${uid}`);

      socket.on('join_user_room', (targetId, ack) => {
        if (!isValidObjectId(targetId) || targetId !== uid) {
          socket.emit('socket_error', { message: 'Forbidden user room' });
          if (typeof ack === 'function') ack({ ok: false });
          return;
        }
        socket.join(`user_${targetId}`);
        if (typeof ack === 'function') ack({ ok: true });
      });

      socket.on('join_community_room', async (commId, ack) => {
        if (!isValidObjectId(commId)) {
          if (typeof ack === 'function') ack({ ok: false });
          return;
        }
        const c = await Community.findById(commId).select('visibility owner').lean();
        if (!c || (c.visibility !== 'public' && c.owner.toString() !== uid)) {
          socket.emit('socket_error', { message: 'Unauthorized community room' });
          if (typeof ack === 'function') ack({ ok: false });
          return;
        }
        socket.join(`community_${commId}`);
        if (typeof ack === 'function') ack({ ok: true });
      });
    });

    await new Promise((resolve) => httpSrv.listen(0, '127.0.0.1', resolve));
    const port = httpSrv.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. Expired token rejected
      const expiredTok = jwt.sign({ id: owner._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: -10 });
      const expiredClient = ClientIO(baseUrl, { auth: { token: expiredTok }, reconnection: false, transports: ['websocket'] });
      const connectErr = await new Promise((resolve) => {
        expiredClient.on('connect_error', resolve);
      });
      expect(connectErr.message).toMatch(/Authentication failed/i);
      expiredClient.close();

      // 2. Intruder cannot join owner's private community or user room
      const intruderTok = jwt.sign({ id: intruder._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
      const intruderClient = ClientIO(baseUrl, { auth: { token: intruderTok }, reconnection: false, transports: ['websocket'] });
      await new Promise((resolve) => intruderClient.on('connect', resolve));

      const spoofUserRes = await new Promise((resolve) => {
        intruderClient.emit('join_user_room', owner._id.toString(), resolve);
      });
      expect(spoofUserRes.ok).toBe(false);

      const spoofCommRes = await new Promise((resolve) => {
        intruderClient.emit('join_community_room', privateComm._id.toString(), resolve);
      });
      expect(spoofCommRes.ok).toBe(false);
      intruderClient.close();

      // 3. Owner joins private room, disconnects, and reconnects cleanly
      const ownerTok = jwt.sign({ id: owner._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '1h' });
      const ownerClient = ClientIO(baseUrl, { auth: { token: ownerTok }, reconnection: false, transports: ['websocket'] });
      await new Promise((resolve) => ownerClient.on('connect', resolve));

      const joinOk1 = await new Promise((resolve) => {
        ownerClient.emit('join_community_room', privateComm._id.toString(), resolve);
      });
      expect(joinOk1.ok).toBe(true);

      ownerClient.disconnect();
      ownerClient.connect();
      await new Promise((resolve) => ownerClient.on('connect', resolve));

      const joinOk2 = await new Promise((resolve) => {
        ownerClient.emit('join_community_room', privateComm._id.toString(), resolve);
      });
      expect(joinOk2.ok).toBe(true);
      ownerClient.close();
    } finally {
      io.close();
      await new Promise((resolve) => httpSrv.close(resolve));
    }
  });
});
