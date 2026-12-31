const express = require('express');
const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { Server } = require('socket.io');
const ioClient = require('socket.io-client');
const cookieParser = require('cookie-parser');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_classrooms_verification_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_classrooms_12345';
process.env.SESSION_SECRET = 'test_session_secret_for_classrooms_12345';

const User = require('../models/User');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const ClassroomPoll = require('../models/ClassroomPoll');
const Report = require('../models/Report');
const classroomsRoutes = require('../routes/classrooms');
const { authenticateSocket, isValidObjectId, isNonEmptyString } = require('../sockets/socketSecurity');

let mongoServer;
let app;
let server;
let io;
let baseUrl;

const makeToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());

  server = http.createServer(app);
  io = new Server(server, { cors: { origin: 'http://localhost:8080', credentials: true } });

  app.use((req, _res, next) => {
    req.io = io;
    next();
  });
  app.use('/api/classrooms', classroomsRoutes);

  io.use(authenticateSocket);
  io.on('connection', (socket) => {
    const verifiedUserId = socket.authUser.id;

    socket.on('join_classroom', async (payload = {}) => {
      const classroomId = typeof payload === 'string' ? payload : payload?.classroomId;
      if (!isValidObjectId(classroomId)) return socket.emit('socket_error', { message: 'Invalid classroom identifier' });
      const classroom = await VirtualClassroom.findById(classroomId).select('host_id co_hosts room_settings');
      if (!classroom) return socket.emit('socket_error', { message: 'Classroom not found' });

      const isHost = classroom.host_id?.toString() === verifiedUserId;
      const isParticipant = isHost || Boolean(await ClassroomParticipant.findOne({
        classroom_id: classroomId,
        user_id: verifiedUserId,
        status: { $in: ['registered', 'attending'] }
      }));

      if (!isParticipant) return socket.emit('socket_error', { message: 'Unauthorized access to classroom room' });
      if (classroom.room_settings?.is_locked && !isHost) {
        return socket.emit('socket_error', { message: 'Classroom is locked by the host' });
      }

      socket.join(`classroom_${classroomId}`);
      socket.emit('joined_classroom', { classroomId });
    });

    socket.on('send_chat_message', async (payload = {}) => {
      const roomId = payload?.roomId;
      const text = payload?.message?.text;
      if (!isValidObjectId(roomId) || !socket.rooms.has(`classroom_${roomId}`)) {
        return socket.emit('socket_error', { message: 'Join the classroom before sending chat messages' });
      }
      if (!isNonEmptyString(text, 2000)) return;
      const classroom = await VirtualClassroom.findById(roomId).select('host_id room_settings');
      const isHost = classroom?.host_id?.toString() === verifiedUserId;
      if (!isHost && classroom?.room_settings?.chat_mode === 'disabled') {
        return socket.emit('socket_error', { message: 'Chat is disabled for participants' });
      }
      io.to(`classroom_${roomId}`).emit('chat_message_received', {
        id: 'msg_1',
        senderId: verifiedUserId,
        sender: socket.authUser.full_name || socket.authUser.username || 'Member',
        text: text.trim(),
        isPrivate: false
      });
    });
  });

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await io.close();
  await server.close();
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    VirtualClassroom.deleteMany({}),
    ClassroomParticipant.deleteMany({}),
    ClassroomPoll.deleteMany({}),
    Report.deleteMany({})
  ]);
});

describe('Virtual Classrooms - Free & Security Hardening', () => {
  async function createFixtures() {
    const host = await User.create({
      username: 'verifiedhost',
      full_name: 'Verified Host',
      email: 'host@test.edu',
      password: 'Password123!',
      role: 'student',
      is_verified_host: true,
      can_host_classrooms: true
    });
    const student = await User.create({
      username: 'studentone',
      full_name: 'Student One',
      email: 'student1@test.edu',
      password: 'Password123!',
      role: 'student',
      is_verified_host: false
    });
    const studentTwo = await User.create({
      username: 'studenttwo',
      full_name: 'Student Two',
      email: 'student2@test.edu',
      password: 'Password123!',
      role: 'student',
      is_verified_host: false
    });
    return {
      host,
      hostToken: makeToken(host),
      student,
      studentToken: makeToken(student),
      studentTwo,
      studentTwoToken: makeToken(studentTwo)
    };
  }

  test('forces free classrooms even if paid fields or mass-assignment fields are sent, and blocks unverified hosts', async () => {
    const { hostToken, studentToken } = await createFixtures();

    const unverifiedRes = await request(app)
      .post('/api/classrooms')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ title: 'Unauthorized Class', scheduled_at: new Date(Date.now() + 3600000).toISOString() });
    expect(unverifiedRes.status).toBe(403);

    const createRes = await request(app)
      .post('/api/classrooms')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        title: 'Free DSA Bootcamp',
        subject: 'Technology',
        scheduled_at: new Date(Date.now() + 3600000).toISOString(),
        is_paid: true,
        price: 199,
        participant_count: 45,
        is_featured: true,
        max_participants: 2
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.is_paid).toBe(false);
    expect(createRes.body.price).toBe(0);
    expect(createRes.body.participant_count).toBe(0);
    expect(createRes.body.is_featured).toBe(false);

    // Mock transactions endpoint should no longer exist
    const txRes = await request(app)
      .post(`/api/classrooms/${createRes.body._id}/transactions`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ amount: 199 });
    expect(txRes.status).toBe(404);
  });

  test('enforces invite-only privacy, join codes, capacity waitlisting, and lock controls', async () => {
    const { hostToken, studentToken, studentTwoToken } = await createFixtures();

    const privRes = await request(app)
      .post('/api/classrooms')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        title: 'Private Interview Prep',
        visibility: 'invite-only',
        max_participants: 1,
        scheduled_at: new Date(Date.now() + 3600000).toISOString()
      });
    expect(privRes.status).toBe(201);
    const privClass = privRes.body;

    // Public catalog hides invite-only classes from unauthenticated users
    const pubList = await request(app).get('/api/classrooms');
    expect(pubList.status).toBe(200);
    expect(pubList.body.some((c) => c._id === privClass._id)).toBe(false);

    // Direct GET rejected without access or join code
    const unauthGet = await request(app).get(`/api/classrooms/${privClass._id}`);
    expect(unauthGet.status).toBe(403);

    // Join rejected without invite code
    const badJoin = await request(app)
      .post(`/api/classrooms/${privClass._id}/join`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ join_code: 'WRONGCODE' });
    expect(badJoin.status).toBe(403);

    // Join succeeds for free with valid invite code
    const goodJoin = await request(app)
      .post(`/api/classrooms/${privClass._id}/join`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ join_code: privClass.join_code });
    expect(goodJoin.status).toBe(200);
    expect(goodJoin.body.status).toBe('registered');

    // Second student gets waitlisted when capacity (1) is full
    const waitJoin = await request(app)
      .post(`/api/classrooms/${privClass._id}/join`)
      .set('Authorization', `Bearer ${studentTwoToken}`)
      .send({ join_code: privClass.join_code });
    expect(waitJoin.status).toBe(200);
    expect(waitJoin.body.status).toBe('waitlisted');

    // Leaving promotes waitlisted student automatically
    const leaveRes = await request(app)
      .post(`/api/classrooms/${privClass._id}/leave`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(leaveRes.status).toBe(200);

    const promoted = await ClassroomParticipant.findOne({ classroom_id: privClass._id, status: 'registered' });
    expect(promoted).not.toBeNull();
  });

  test('rejects non-host mutations, unsafe URLs, and invalid ObjectIds', async () => {
    const { hostToken, studentToken } = await createFixtures();

    const clsRes = await request(app)
      .post('/api/classrooms')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        title: 'Algorithms Review',
        scheduled_at: new Date(Date.now() + 3600000).toISOString()
      });
    const clsId = clsRes.body._id;

    // Invalid ID -> 400
    const badIdRes = await request(app).get('/api/classrooms/not-an-id');
    expect(badIdRes.status).toBe(400);

    // Non-host edit, settings, poll creation, recording -> 403
    expect((await request(app).put(`/api/classrooms/${clsId}`).set('Authorization', `Bearer ${studentToken}`).send({ title: 'Hijacked' })).status).toBe(403);
    expect((await request(app).post(`/api/classrooms/${clsId}/settings`).set('Authorization', `Bearer ${studentToken}`).send({ settings: { is_locked: true } })).status).toBe(403);
    expect((await request(app).post(`/api/classrooms/${clsId}/polls`).set('Authorization', `Bearer ${studentToken}`).send({ question: 'Q?', options: ['A', 'B'] })).status).toBe(403);
    expect((await request(app).get(`/api/classrooms/${clsId}/export-roster`).set('Authorization', `Bearer ${studentToken}`)).status).toBe(403);

    // Unsafe javascript: recording or resource URL -> 400
    const xssRec = await request(app)
      .patch(`/api/classrooms/${clsId}/recording`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ recording_url: 'javascript:alert(1)' });
    expect(xssRec.status).toBe(400);

    const xssRes = await request(app)
      .post(`/api/classrooms/${clsId}/resources`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ title: 'Bad Link', url: 'javascript:alert(document.cookie)', type: 'link' });
    expect(xssRes.status).toBe(400);
  });

  test('supports live polls, Q&A, chat persistence, feedback, recap, real host analytics, and certificate', async () => {
    const { hostToken, studentToken } = await createFixtures();

    const clsRes = await request(app)
      .post('/api/classrooms')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        title: 'System Design Live',
        subject: 'Technology',
        duration_minutes: 90,
        scheduled_at: new Date(Date.now() + 3600000).toISOString()
      });
    const clsId = clsRes.body._id;

    await request(app).post(`/api/classrooms/${clsId}/join`).set('Authorization', `Bearer ${studentToken}`).send({});
    await request(app).post(`/api/classrooms/${clsId}/attend`).set('Authorization', `Bearer ${studentToken}`);

    // Chat message works cleanly with sender_name populated
    const msgRes = await request(app)
      .post(`/api/classrooms/${clsId}/messages`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ content: 'Hello host!' });
    expect(msgRes.status).toBe(201);
    expect(msgRes.body.sender_name).toBe('Student One');

    // Poll create -> vote -> close
    const pollCreate = await request(app)
      .post(`/api/classrooms/${clsId}/polls`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ question: 'Favorite cache?', options: ['Redis', 'Memcached'] });
    expect(pollCreate.status).toBe(201);

    const pollVote = await request(app)
      .post(`/api/classrooms/${clsId}/polls/${pollCreate.body._id}/vote`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ option_index: 0 });
    expect(pollVote.status).toBe(200);

    // Feedback & real analytics
    const fbRes = await request(app)
      .post(`/api/classrooms/${clsId}/feedback`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ rating: 5, comment: 'Great session!' });
    expect(fbRes.status).toBe(200);

    const analyticsRes = await request(app)
      .get('/api/classrooms/host/analytics')
      .set('Authorization', `Bearer ${hostToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.totalSessions).toBe(1);
    expect(analyticsRes.body.totalAttendees).toBe(1);
    expect(analyticsRes.body.avgRating).toBe('5.0');
    expect(analyticsRes.body.totalEarnings).toBe(0);
    expect(analyticsRes.body.classMetrics).toHaveLength(1);
    expect(analyticsRes.body.classMetrics[0].completionRate).toBe(100);

    // Recap & Certificate
    const recapRes = await request(app)
      .get(`/api/classrooms/${clsId}/recap`)
      .set('Authorization', `Bearer ${hostToken}`);
    expect(recapRes.status).toBe(200);
    expect(recapRes.body.analytics.uniqueAttendees).toBe(1);
    expect(recapRes.body.analytics.totalChatMessages).toBe(1);

    const certRes = await request(app)
      .get(`/api/classrooms/${clsId}/certificate`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(certRes.status).toBe(200);
    expect(certRes.body.course_title).toBe('System Design Live');

    // Public preview route works and omits join_code for public class
    const previewRes = await request(app).get(`/api/classrooms/public/${clsId}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.title).toBe('System Design Live');
    expect(previewRes.body.is_paid).toBe(false);

    // AI Summary and Live AI Assistant endpoints work cleanly grounded on real session data
    const aiSummaryRes = await request(app)
      .post(`/api/classrooms/${clsId}/ai-summary`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({});
    expect(aiSummaryRes.status).toBe(200);
    expect(aiSummaryRes.body.ai_summary).toContain('System Design Live');

    const aiAssistantRes = await request(app)
      .post(`/api/classrooms/${clsId}/ai-assistant`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ question: 'What topic was covered?' });
    expect(aiAssistantRes.status).toBe(200);
    expect(aiAssistantRes.body.answer).toContain('System Design Live');
  }, 15000);

  test('enforces Socket.io lock, room membership, and verified sender identity', async () => {
    const { hostToken, studentToken, student, studentTwoToken } = await createFixtures();

    const cls = await VirtualClassroom.create({
      host_id: (await User.findOne({ email: 'host@test.edu' }))._id,
      title: 'Socket Room',
      scheduled_at: new Date(),
      join_code: 'LOCKED1',
      room_settings: { is_locked: true, chat_mode: 'everyone' }
    });
    await ClassroomParticipant.create({ classroom_id: cls._id, user_id: student._id, status: 'registered' });

    const clientStudent = ioClient(baseUrl, { auth: { token: studentToken }, transports: ['websocket'] });
    await new Promise((res) => clientStudent.on('connect', res));

    const errPromise = new Promise((res) => clientStudent.once('socket_error', res));
    clientStudent.emit('join_classroom', cls._id.toString());
    const lockedErr = await errPromise;
    expect(lockedErr.message).toMatch(/locked/i);

    // Non-member socket cannot join even if unlocked
    cls.room_settings.is_locked = false;
    await cls.save();
    const outsider = ioClient(baseUrl, { auth: { token: studentTwoToken }, transports: ['websocket'] });
    await new Promise((res) => outsider.on('connect', res));
    const outsiderErrPromise = new Promise((res) => outsider.once('socket_error', res));
    outsider.emit('join_classroom', cls._id.toString());
    expect((await outsiderErrPromise).message).toMatch(/Unauthorized/i);

    // Registered student can join & server overrides spoofed senderId
    const joinedPromise = new Promise((res) => clientStudent.once('joined_classroom', res));
    clientStudent.emit('join_classroom', cls._id.toString());
    await joinedPromise;

    const msgPromise = new Promise((res) => clientStudent.once('chat_message_received', res));
    clientStudent.emit('send_chat_message', {
      roomId: cls._id.toString(),
      message: { text: 'Real message', senderId: 'spoofed_user_id' }
    });
    const received = await msgPromise;
    expect(received.senderId).toBe(student._id.toString());
    expect(received.senderId).not.toBe('spoofed_user_id');

    clientStudent.close();
    outsider.close();
    await hostToken;
  });
});
