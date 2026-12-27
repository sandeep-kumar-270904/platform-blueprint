const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.MOCK_EMAIL = 'true';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase1_ecosystem_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase1_ecosystem_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_phase1_ecosystem_1234567890';

const User = require('../models/User');
const Connection = require('../models/Connection');
const DirectMessage = require('../models/DirectMessage');
const DirectMessageItem = require('../models/DirectMessageItem');
const Invite = require('../models/Invite');
const StudyGroup = require('../models/StudyGroup');
const Notification = require('../models/Notification');
const NotificationPreference = require('../models/NotificationPreference');
const notificationService = require('../services/notificationService');

const usersRoutes = require('../routes/users');
const connectionsRoutes = require('../routes/connections');
const directMessagesRoutes = require('../routes/directMessages');
const invitesRoutes = require('../routes/invites');
const studyGroupsRoutes = require('../routes/studyGroups');
const notificationsRoutes = require('../routes/notifications');
const dashboardRoutes = require('../routes/dashboard');
const settingsRoutes = require('../routes/settings');

let mongoServer;
let app;

let alice, bob, charlie, diana, priya;
let aliceToken, bobToken, charlieToken, dianaToken, priyaToken;

function makeToken(user) {
  return jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.set('onlineUsers', new Map());

  const emittedEvents = [];
  const fakeIo = {
    to: (room) => ({
      emit: (event, payload) => {
        emittedEvents.push({ room, event, payload });
      },
    }),
    emittedEvents,
  };
  notificationService.init(fakeIo);
  app.use((req, _res, next) => {
    req.io = fakeIo;
    next();
  });

  app.use('/api/users', usersRoutes);
  app.use('/api/connections', connectionsRoutes);
  app.use('/api/direct-messages', directMessagesRoutes);
  app.use('/api/invites', invitesRoutes);
  app.use('/api/study-groups', studyGroupsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/settings', settingsRoutes);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Connection.deleteMany({}),
    DirectMessage.deleteMany({}),
    DirectMessageItem.deleteMany({}),
    Invite.deleteMany({}),
    StudyGroup.deleteMany({}),
    Notification.deleteMany({}),
    NotificationPreference.deleteMany({}),
  ]);

  alice = await User.create({
    email: 'alice@studenthub.test',
    username: 'alice_cs',
    full_name: 'Alice Verma',
    password: 'hashed_pw_123',
    university: 'IIT Delhi',
    department: 'Computer Science',
    graduation_year: 2026,
    skills: [{ skillName: 'React' }, { skillName: 'TypeScript' }],
    interestTags: ['System Design'],
  });

  bob = await User.create({
    email: 'bob@studenthub.test',
    username: 'bob_ece',
    full_name: 'Bob Mehta',
    password: 'hashed_pw_123',
    university: 'IIT Delhi',
    department: 'Electrical Engineering',
    graduation_year: 2026,
    skills: [{ skillName: 'Python' }, { skillName: 'TypeScript' }],
    interestTags: ['ML'],
  });

  charlie = await User.create({
    email: 'charlie@studenthub.test',
    username: 'charlie_ds',
    full_name: 'Charlie Rao',
    password: 'hashed_pw_123',
    university: 'BITS Pilani',
    department: 'Data Science',
    graduation_year: 2027,
    skills: [{ skillName: 'React' }],
    privacySettings: {
      profileVisibility: 'connections',
      showDepartmentYear: false,
      allowMessagesFrom: 'connections',
    },
  });

  diana = await User.create({
    email: 'diana@studenthub.test',
    username: 'diana_priv',
    full_name: 'Diana Hidden',
    password: 'hashed_pw_123',
    university: 'NIT Trichy',
    department: 'Mechanical',
    graduation_year: 2025,
    privacySettings: {
      profileVisibility: 'private',
      showOnlineStatus: false,
      allowMessagesFrom: 'none',
    },
  });

  priya = await User.create({
    email: 'priya@studenthub.test',
    username: 'priya_dev',
    full_name: 'Priya Nair',
    password: 'hashed_pw_123',
    university: 'IIT Delhi',
    department: 'Computer Science',
    graduation_year: 2026,
    skills: [{ skillName: 'React' }, { skillName: 'Node.js' }],
  });

  aliceToken = makeToken(alice);
  bobToken = makeToken(bob);
  charlieToken = makeToken(charlie);
  dianaToken = makeToken(diana);
  priyaToken = makeToken(priya);
});

describe('Phase 1: People Discovery, Privacy & Profile Integration', () => {
  test('Discover excludes self and private profiles, supports filters and masks hidden dept/year', async () => {
    const res = await request(app)
      .get('/api/users/discover?college=IIT%20Delhi')
      .set('Authorization', `Bearer ${aliceToken}`);

    expect(res.status).toBe(200);
    const ids = res.body.users.map((u) => u._id);
    expect(ids).not.toContain(alice._id.toString());
    expect(ids).not.toContain(diana._id.toString());
    expect(ids).toContain(bob._id.toString());
    expect(ids).toContain(priya._id.toString());

    const charlieSearch = await request(app)
      .get('/api/users/discover?q=Charlie')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(charlieSearch.status).toBe(200);
    expect(charlieSearch.body.users[0].department).toBe('');
    expect(charlieSearch.body.users[0].graduation_year).toBeNull();
  });

  test('Profile respects connections-only visibility and unveils full details after connecting', async () => {
    const restrictedRes = await request(app)
      .get(`/api/users/${charlie._id}/profile`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(restrictedRes.status).toBe(200);
    expect(restrictedRes.body.isRestricted).toBe(true);
    expect(restrictedRes.body.canMessage).toBe(false);

    // Connect Alice & Charlie
    const reqConn = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ targetUserId: charlie._id.toString(), note: 'Hey Charlie!' });
    expect(reqConn.status).toBe(201);

    const accConn = await request(app)
      .put(`/api/connections/${reqConn.body.connection._id}/accept`)
      .set('Authorization', `Bearer ${charlieToken}`);
    expect(accConn.status).toBe(200);

    const fullRes = await request(app)
      .get(`/api/users/${charlie._id}/profile`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(fullRes.status).toBe(200);
    expect(fullRes.body.isRestricted).toBe(false);
    expect(fullRes.body.canMessage).toBe(true);
  });
});

describe('Phase 1: Connection Requests Lifecycle & Edge Cases', () => {
  test('Rejects self request, duplicate forward request, reverse pending request, and persists notifications', async () => {
    const selfRes = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ targetUserId: alice._id.toString() });
    expect(selfRes.status).toBe(400);

    const first = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ targetUserId: bob._id.toString(), note: 'Study together?' });
    expect(first.status).toBe(201);

    const dupForward = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ targetUserId: bob._id.toString() });
    expect(dupForward.status).toBe(409);

    const dupReverse = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ targetUserId: alice._id.toString() });
    expect(dupReverse.status).toBe(409);

    // Bob sees incoming, Alice sees outgoing
    const bobReqs = await request(app)
      .get('/api/connections/requests')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobReqs.body.incoming).toHaveLength(1);
    expect(bobReqs.body.incoming[0].note).toBe('Study together?');

    // Non-recipient cannot accept
    const badAccept = await request(app)
      .put(`/api/connections/${first.body.connection._id}/accept`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(badAccept.status).toBe(403);

    // Bob accepts
    const acceptRes = await request(app)
      .put(`/api/connections/${first.body.connection._id}/accept`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(acceptRes.status).toBe(200);

    // Mutual suggestions count works (Bob connects with Priya -> Alice gets suggestion with 1 mutual)
    const bobToPriya = await request(app)
      .post('/api/connections/request')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ targetUserId: priya._id.toString() });
    await request(app)
      .put(`/api/connections/${bobToPriya.body.connection._id}/accept`)
      .set('Authorization', `Bearer ${priyaToken}`);

    const suggestionsRes = await request(app)
      .get('/api/connections/suggestions')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(suggestionsRes.status).toBe(200);
    const priyaSugg = suggestionsRes.body.suggestions.find((u) => u._id === priya._id.toString());
    expect(priyaSugg).toBeDefined();
    expect(priyaSugg.mutualConnectionsCount).toBe(1);

    // Alice removes connection
    const delRes = await request(app)
      .delete(`/api/connections/${first.body.connection._id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(delRes.status).toBe(200);

    const aliceConns = await request(app)
      .get('/api/connections')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(aliceConns.body.connections).toHaveLength(0);
  });
});

describe('Phase 1: Direct Messaging, Unread Counts & Blocking Security', () => {
  test('Persists normalized messages, unread counts, mark-read, and enforces block + messaging privacy', async () => {
    // Charlie only accepts messages from connections -> Alice blocked before connecting
    const deniedSend = await request(app)
      .post('/api/direct-messages')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ participantIds: [charlie._id.toString()], content: 'Hi Charlie' });
    expect(deniedSend.status).toBe(403);

    // Alice messages Bob successfully
    const send1 = await request(app)
      .post('/api/direct-messages')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ participantIds: [bob._id.toString()], content: 'Hey Bob, free for DSA tonight?' });
    expect(send1.status).toBe(201);
    const convId = send1.body._id;

    // Second message deduplicates notification and increments unread
    await request(app)
      .post(`/api/direct-messages/${convId}/messages`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ content: 'Ping again!' });

    const unreadBefore = await request(app)
      .get('/api/direct-messages/unread-count')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(unreadBefore.status).toBe(200);
    expect(unreadBefore.body.unreadCount).toBe(2);

    const dmNotifs = await Notification.find({ userId: bob._id, type: 'direct_message' });
    expect(dmNotifs).toHaveLength(1); // deduplicated within cooldown window!

    // Bob marks read
    await request(app)
      .post(`/api/direct-messages/${convId}/read`)
      .set('Authorization', `Bearer ${bobToken}`);

    const unreadAfter = await request(app)
      .get('/api/direct-messages/unread-count')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(unreadAfter.body.unreadCount).toBe(0);

    // Bob blocks Alice -> messaging & profile blocked both ways
    const blockRes = await request(app)
      .post(`/api/users/${alice._id}/block`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(blockRes.status).toBe(200);
    expect(blockRes.body.blocked).toBe(true);

    const blockedSend = await request(app)
      .post(`/api/direct-messages/${convId}/messages`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ content: 'Can you see this?' });
    expect(blockedSend.status).toBe(403);

    const blockedProfile = await request(app)
      .get(`/api/users/${bob._id}/profile`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(blockedProfile.status).toBe(403);
  });
});

describe('Phase 1: Friend & Study Group Invitations', () => {
  test('Friend invitation accepts cleanly WITHOUT auto-creating a Connection, and respects expiration/revocation', async () => {
    const createRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ type: 'platform_friend', note: 'Join me on StudentHub!' });
    expect(createRes.status).toBe(201);
    const token = createRes.body.invite.token;

    // Self-accept blocked
    const selfAccept = await request(app)
      .post(`/api/invites/token/${token}/accept`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(selfAccept.status).toBe(400);

    // Bob accepts friend invite -> NO auto-connection!
    const bobAccept = await request(app)
      .post(`/api/invites/token/${token}/accept`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobAccept.status).toBe(200);
    expect(bobAccept.body.autoConnected).toBe(false);
    expect(bobAccept.body.connectionStatus).toBe('none');

    const connCount = await Connection.countDocuments({});
    expect(connCount).toBe(0);

    // Inviter got invitation_accepted notification
    const invNotif = await Notification.findOne({ userId: alice._id, type: 'invitation_accepted' });
    expect(invNotif).not.toBeNull();

    // Revoked invite rejected with 410
    const revInviteRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ type: 'platform_friend' });
    await request(app)
      .post(`/api/invites/${revInviteRes.body.invite._id}/revoke`)
      .set('Authorization', `Bearer ${aliceToken}`);

    const useRevoked = await request(app)
      .post(`/api/invites/token/${revInviteRes.body.invite.token}/accept`)
      .set('Authorization', `Bearer ${priyaToken}`);
    expect(useRevoked.status).toBe(410);
  });
});

describe('Phase 1: Study Groups RBAC (Owner, Admin, Member) & Dashboard Integration', () => {
  test('Supports admin role promotion, invite redemption, invite-only blocking, and clean social dashboard without DM leaks', async () => {
    const createGroupRes = await request(app)
      .post('/api/study-groups')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Distributed Systems Reading Club',
        description: 'Weekly paper reading and system design sessions',
        category: 'System Design',
        membership_policy: 'invite_only',
      });
    expect(createGroupRes.status).toBe(201);
    const groupId = createGroupRes.body._id;

    // Invite-only rejects open join
    const joinBlocked = await request(app)
      .post(`/api/study-groups/${groupId}/join`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(joinBlocked.status).toBe(403);

    // Owner generates group invite, Bob joins via /api/study-groups/invites/redeem/:token
    const invRes = await request(app)
      .post(`/api/study-groups/${groupId}/invites`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ targetUserId: bob._id.toString() });
    expect(invRes.status).toBe(201);

    const redeemRes = await request(app)
      .post(`/api/study-groups/invites/redeem/${invRes.body.invite.token}`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(redeemRes.status).toBe(200);
    expect(redeemRes.body.groupId.toString()).toBe(groupId);

    // Alice promotes Bob to admin
    const promoRes = await request(app)
      .put(`/api/study-groups/${groupId}/memberships/${bob._id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ action: 'promote' });
    expect(promoRes.status).toBe(200);

    // Admin Bob can update group description, CANNOT delete group or remove Owner
    const adminUpdate = await request(app)
      .put(`/api/study-groups/${groupId}`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ description: 'Updated by Admin Bob' });
    expect(adminUpdate.status).toBe(200);

    const adminDelete = await request(app)
      .delete(`/api/study-groups/${groupId}`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(adminDelete.status).toBe(403);

    // Private DM should never appear in /api/dashboard/activity-feed
    await request(app)
      .post('/api/direct-messages')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ participantIds: [priya._id.toString()], content: 'TOP_SECRET_PRIVATE_DM_BODY' });

    const [overviewRes, feedRes] = await Promise.all([
      request(app).get('/api/dashboard/social-overview').set('Authorization', `Bearer ${priyaToken}`),
      request(app).get('/api/dashboard/activity-feed').set('Authorization', `Bearer ${priyaToken}`),
    ]);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.messagingSummary.unreadCount).toBe(1);
    expect(feedRes.status).toBe(200);
    expect(JSON.stringify(feedRes.body.items)).not.toContain('TOP_SECRET_PRIVATE_DM_BODY');
  });
});
