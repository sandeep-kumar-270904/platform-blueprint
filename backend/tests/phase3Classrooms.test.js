const express = require('express');
const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { Server } = require('socket.io');
const cookieParser = require('cookie-parser');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase3_classrooms_verification_12345';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase3_classrooms_12345';
process.env.SESSION_SECRET = 'test_session_secret_for_phase3_classrooms_12345';

const User = require('../models/User');
const VirtualClassroom = require('../models/VirtualClassroom');
const ClassroomParticipant = require('../models/ClassroomParticipant');
const ClassroomMessage = require('../models/ClassroomMessage');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const StudyGroup = require('../models/StudyGroup');
const Invite = require('../models/Invite');
const Notification = require('../models/Notification');
const classroomsRoutes = require('../routes/classrooms');
const invitesRoutes = require('../routes/invites');
const dashboardRoutes = require('../routes/dashboard');
const settingsRoutes = require('../routes/settings');

let mongoServer;
let app;
let server;
let io;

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
  app.set('onlineUsers', new Map());

  app.use((req, _res, next) => {
    req.io = io;
    next();
  });

  app.use('/api/classrooms', classroomsRoutes);
  app.use('/api/invites', invitesRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/settings', settingsRoutes);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  server.close();
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

describe('Phase 3: Virtual Classrooms, Study Rooms, Collaboration & Privacy', () => {
  const seedUsers = async () => {
    const [host, student1, student2, outsider] = await Promise.all([
      User.create({
        username: 'host_prof',
        email: 'hostprof@university.edu',
        password: 'Password123!',
        role: 'student',
        is_verified_host: true,
        full_name: 'Prof. Host'
      }),
      User.create({
        username: 'alice_peer',
        email: 'alice@university.edu',
        password: 'Password123!',
        role: 'student',
        full_name: 'Alice Peer'
      }),
      User.create({
        username: 'bob_peer',
        email: 'bob@university.edu',
        password: 'Password123!',
        role: 'student',
        full_name: 'Bob Peer'
      }),
      User.create({
        username: 'eve_outsider',
        email: 'eve@university.edu',
        password: 'Password123!',
        role: 'student',
        full_name: 'Eve Outsider'
      })
    ]);
    return { host, student1, student2, outsider };
  };

  test('any student can open a Study Room (silent/group), join by code, invite, and control shared timer', async () => {
    const { student1, student2, outsider } = await seedUsers();
    const s1Token = makeToken(student1);
    const s2Token = makeToken(student2);

    // Unverified student creates an instant silent study room (allowed)
    const createRoom = await request(app)
      .post('/api/classrooms')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        title: 'Midnight OS Revision Sprint',
        subject: 'Operating Systems',
        sessionCategory: 'study_room',
        studyRoomType: 'silent',
        isInstant: true,
        visibility: 'invite-only',
        max_participants: 6,
        timerMinutes: 25
      });

    expect(createRoom.status).toBe(201);
    expect(createRoom.body.sessionCategory).toBe('study_room');
    expect(createRoom.body.studyRoomType).toBe('silent');
    expect(createRoom.body.status).toBe('live');
    expect(createRoom.body.room_settings.allow_mic).toBe(false);
    expect(createRoom.body.sharedTimer.durationSeconds).toBe(1500);

    const roomId = createRoom.body._id;
    const joinCode = createRoom.body.join_code;

    // Private study room is hidden from outsider discovery
    const outsiderList = await request(app)
      .get('/api/classrooms?tab=study_rooms')
      .set('Authorization', `Bearer ${makeToken(outsider)}`);
    expect(outsiderList.status).toBe(200);
    expect((outsiderList.body.classrooms || []).some((c) => c._id === roomId)).toBe(false);

    // Student 2 joins via code
    const codeJoin = await request(app)
      .post('/api/classrooms/join-by-code')
      .set('Authorization', `Bearer ${s2Token}`)
      .send({ join_code: joinCode });
    expect(codeJoin.status).toBe(200);
    expect(codeJoin.body.status).toBe('registered');
    expect(codeJoin.body.classroom._id).toBe(roomId);

    // Host starts the Pomodoro timer; outsider cannot mutate timer
    const outsiderTimer = await request(app)
      .post(`/api/classrooms/${roomId}/timer`)
      .set('Authorization', `Bearer ${makeToken(outsider)}`)
      .send({ action: 'start' });
    expect(outsiderTimer.status).toBe(403);

    const startTimer = await request(app)
      .post(`/api/classrooms/${roomId}/timer`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ action: 'start' });
    expect(startTimer.status).toBe(200);
    expect(startTimer.body.sharedTimer.isRunning).toBe(true);

    const resetTimer = await request(app)
      .post(`/api/classrooms/${roomId}/timer`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ action: 'reset', durationMinutes: 45 });
    expect(resetTimer.status).toBe(200);
    expect(resetTimer.body.sharedTimer.durationSeconds).toBe(2700);
    expect(resetTimer.body.sharedTimer.isRunning).toBe(false);
  });

  test('enforces waiting room admission, rejection, participant removal blocking, and notifications', async () => {
    const { host, student1, student2 } = await seedUsers();
    const hostToken = makeToken(host);
    const s1Token = makeToken(student1);
    const s2Token = makeToken(student2);

    const createRes = await request(app)
      .post('/api/classrooms')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        title: 'Algorithms Office Hours',
        subject: 'DSA',
        scheduled_at: new Date(Date.now() + 3600000).toISOString(),
        waitingRoomEnabled: true,
        visibility: 'public'
      });
    expect(createRes.status).toBe(201);
    const cid = createRes.body._id;

    // Student1 & Student2 enter waiting room
    const j1 = await request(app).post(`/api/classrooms/${cid}/join`).set('Authorization', `Bearer ${s1Token}`).send({});
    const j2 = await request(app).post(`/api/classrooms/${cid}/join`).set('Authorization', `Bearer ${s2Token}`).send({});
    expect(j1.status).toBe(200);
    expect(j1.body.status).toBe('waiting_admission');
    expect(j2.body.status).toBe('waiting_admission');

    // Host receives waiting room notifications
    const hostNotifs = await Notification.find({ userId: host._id, type: 'classroom_admission_request' }).lean();
    expect(hostNotifs.length).toBe(2);

    // Host admits Student1 and rejects Student2
    const admitRes = await request(app)
      .post(`/api/classrooms/${cid}/admission/${student1._id}`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ decision: 'admit' });
    expect(admitRes.status).toBe(200);
    expect(admitRes.body.status).toBe('registered');

    const rejectRes = await request(app)
      .post(`/api/classrooms/${cid}/admission/${student2._id}`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ decision: 'reject' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.status).toBe('rejected');

    // Non-host cannot mute/remove participants
    const illegalManage = await request(app)
      .post(`/api/classrooms/${cid}/participants/${student1._id}/manage`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ action: 'mute' });
    expect(illegalManage.status).toBe(403);

    // Host mutes then removes Student1; removed student cannot rejoin
    const muteRes = await request(app)
      .post(`/api/classrooms/${cid}/participants/${student1._id}/manage`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ action: 'mute' });
    expect(muteRes.status).toBe(200);
    expect(muteRes.body.participant.is_muted_by_host).toBe(true);

    const removeRes = await request(app)
      .post(`/api/classrooms/${cid}/participants/${student1._id}/manage`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ action: 'remove' });
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.participant.status).toBe('removed');

    const rejoinBlocked = await request(app)
      .post(`/api/classrooms/${cid}/join`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({});
    expect(rejoinBlocked.status).toBe(403);

    const getBlocked = await request(app)
      .get(`/api/classrooms/${cid}`)
      .set('Authorization', `Bearer ${s1Token}`);
    expect(getBlocked.status).toBe(403);
  });

  test('supports collaborative notes, whiteboard strokes with host-only clear, invitations, end session & recap', async () => {
    const { host, student1 } = await seedUsers();
    const hostToken = makeToken(host);
    const s1Token = makeToken(student1);

    const createRes = await request(app)
      .post('/api/classrooms')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        title: 'Distributed Systems Design Lab',
        subject: 'Systems',
        isInstant: true,
        visibility: 'invite-only'
      });
    expect(createRes.status).toBe(201);
    const cid = createRes.body._id;

    // Host invites Student1 via unified invites pipeline
    const invCreate = await request(app)
      .post(`/api/classrooms/${cid}/invites`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ targetUserId: student1._id.toString() });
    expect(invCreate.status).toBe(201);
    const token = invCreate.body.invite.token;

    // Invite preview & acceptance enrolls Student1
    const previewRes = await request(app).get(`/api/invites/token/${token}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.invite.type).toBe('classroom');
    expect(previewRes.body.classroom._id).toBe(cid);

    const acceptRes = await request(app)
      .post(`/api/invites/token/${token}/accept`)
      .set('Authorization', `Bearer ${s1Token}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.redirectTo).toBe(`/classroom/${cid}`);

    // Shared Notes update & read
    const notesPut = await request(app)
      .put(`/api/classrooms/${cid}/notes`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ sharedNotes: '# Raft Consensus\nLeader election and log replication.' });
    expect(notesPut.status).toBe(200);
    expect(notesPut.body.sharedNotes).toContain('Raft Consensus');

    // Whiteboard stroke + permission check on clear
    const strokeRes = await request(app)
      .post(`/api/classrooms/${cid}/whiteboard/stroke`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        stroke: {
          id: 'stroke_1',
          tool: 'pen',
          color: '#2563eb',
          width: 3,
          points: [{ x: 10, y: 10 }, { x: 80, y: 80 }]
        }
      });
    expect(strokeRes.status).toBe(201);
    expect(strokeRes.body.version).toBe(1);

    const memberClear = await request(app)
      .delete(`/api/classrooms/${cid}/whiteboard`)
      .set('Authorization', `Bearer ${s1Token}`);
    expect(memberClear.status).toBe(403);

    // Chat message persisted to DB
    await ClassroomMessage.create({
      classroom_id: cid,
      user_id: student1._id,
      sender_name: 'Alice Peer',
      content: 'Great explanation of Raft!'
    });

    // Host ends session cleanly -> recap preserves notes, chat & whiteboard count
    const endRes = await request(app)
      .post(`/api/classrooms/${cid}/end`)
      .set('Authorization', `Bearer ${hostToken}`)
      .send({});
    expect(endRes.status).toBe(200);
    expect(endRes.body.classroom.status).toBe('completed');

    const recapRes = await request(app)
      .get(`/api/classrooms/${cid}/recap`)
      .set('Authorization', `Bearer ${s1Token}`);
    expect(recapRes.status).toBe(200);
    expect(recapRes.body.classroom.sharedNotes).toContain('Raft Consensus');
    expect(recapRes.body.whiteboardStrokeCount).toBe(1);
    expect(recapRes.body.messages.length).toBe(1);
  });

  test('dashboard social-overview exposes learningLive scoped to member visibility and notification phase3 toggles save cleanly', async () => {
    const { host, student1, outsider } = await seedUsers();
    const s1Token = makeToken(student1);

    const comm = await Community.create({
      name: 'Systems Builders',
      slug: 'systems-builders',
      description: 'Systems Engineering Community',
      category: 'Engineering',
      visibility: 'private',
      owner: host._id
    });
    await CommunityMembership.create({ community: comm._id, user: student1._id, role: 'member', status: 'active' });

    const group = await StudyGroup.create({
      name: 'Kernel Study Pod',
      description: 'Weekly kernel and OS study sessions',
      owner_id: student1._id,
      category: 'Systems',
      memberships: [{ user: student1._id, role: 'owner', status: 'active' }]
    });

    const [pubRoom, privCommClass, privGroupRoom] = await Promise.all([
      VirtualClassroom.create({
        host_id: host._id,
        title: 'Public Study Lounge',
        scheduled_at: new Date(Date.now() + 3600000),
        sessionCategory: 'study_room',
        studyRoomType: 'group',
        visibility: 'public',
        join_code: 'PUB12345',
        status: 'live'
      }),
      VirtualClassroom.create({
        host_id: host._id,
        title: 'Private Community Architecture Review',
        scheduled_at: new Date(Date.now() + 7200000),
        sessionCategory: 'community_session',
        communityId: comm._id,
        visibility: 'invite-only',
        join_code: 'COM12345',
        status: 'scheduled'
      }),
      VirtualClassroom.create({
        host_id: student1._id,
        title: 'Secret Kernel Pod Prep',
        scheduled_at: new Date(),
        sessionCategory: 'study_room',
        studyRoomType: 'exam_prep',
        studyGroupId: group._id,
        visibility: 'invite-only',
        join_code: 'GRP12345',
        status: 'live'
      })
    ]);

    const s1Dash = await request(app)
      .get('/api/dashboard/social-overview')
      .set('Authorization', `Bearer ${s1Token}`);
    expect(s1Dash.status).toBe(200);
    expect(s1Dash.body.learningLive).toBeDefined();
    expect(s1Dash.body.learningLive.liveNow.some((c) => c._id === pubRoom._id.toString())).toBe(true);
    expect(s1Dash.body.learningLive.upcomingClasses.some((c) => c._id === privCommClass._id.toString())).toBe(true);
    expect(s1Dash.body.learningLive.myStudyRooms.some((c) => c._id === privGroupRoom._id.toString())).toBe(true);

    // Outsider cannot see private community class or secret study room
    const outsiderDash = await request(app)
      .get('/api/dashboard/social-overview')
      .set('Authorization', `Bearer ${makeToken(outsider)}`);
    expect(outsiderDash.status).toBe(200);
    expect(outsiderDash.body.learningLive.upcomingClasses.some((c) => c._id === privCommClass._id.toString())).toBe(false);
    expect(outsiderDash.body.learningLive.myStudyRooms.some((c) => c._id === privGroupRoom._id.toString())).toBe(false);

    // Phase 3 notification preferences persist safely without resetting Phase 1/2
    const prefUpdate = await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ toggles: { phase3: { study_room_invites: false } } });
    expect(prefUpdate.status).toBe(200);
    expect(prefUpdate.body.toggles.phase3.study_room_invites).toBe(false);
    expect(prefUpdate.body.toggles.phase3.classroom_invites).toBe(true);
  });
});
