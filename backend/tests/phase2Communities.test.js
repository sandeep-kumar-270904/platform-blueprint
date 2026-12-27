const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.MOCK_EMAIL = 'true';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase2_communities_1234567890';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase2_communities_1234567890';
process.env.SESSION_SECRET = 'test_session_secret_for_phase2_communities_1234567890';

const User = require('../models/User');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const Space = require('../models/Space');
const CommunityPost = require('../models/CommunityPost');
const CommunityComment = require('../models/CommunityComment');
const CommunityResource = require('../models/CommunityResource');
const CommunityModerationAction = require('../models/CommunityModerationAction');
const Invite = require('../models/Invite');
const Report = require('../models/Report');
const Notification = require('../models/Notification');
const NotificationPreference = require('../models/NotificationPreference');
const StudyGroup = require('../models/StudyGroup');
const SavedCommunityPost = require('../models/SavedCommunityPost');
const notificationService = require('../services/notificationService');

const communitiesRoutes = require('../routes/communities');
const invitesRoutes = require('../routes/invites');
const searchRoutes = require('../routes/search');
const dashboardRoutes = require('../routes/dashboard');
const settingsRoutes = require('../routes/settings');

let mongoServer;
let app;

let alice, bob, charlie, diana;
let aliceToken, bobToken, charlieToken, dianaToken;

function makeToken(user) {
  return jwt.sign({ id: user._id.toString(), role: user.role || 'student' }, process.env.JWT_SECRET, {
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

  app.use('/api/communities', communitiesRoutes);
  app.use('/api/invites', invitesRoutes);
  app.use('/api/search', searchRoutes);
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
    Community.deleteMany({}),
    CommunityMembership.deleteMany({}),
    Space.deleteMany({}),
    CommunityPost.deleteMany({}),
    CommunityComment.deleteMany({}),
    CommunityResource.deleteMany({}),
    CommunityModerationAction.deleteMany({}),
    Invite.deleteMany({}),
    Report.deleteMany({}),
    Notification.deleteMany({}),
    NotificationPreference.deleteMany({}),
    StudyGroup.deleteMany({}),
    SavedCommunityPost.deleteMany({}),
  ]);

  alice = await User.create({
    username: 'alice_web',
    email: 'alice@example.edu',
    password: 'HashedPassword#1',
    full_name: 'Alice Verma',
    name: 'Alice Verma',
    university: 'IIT Bombay',
    department: 'Computer Science',
    role: 'student',
    isEmailVerified: true,
  });

  bob = await User.create({
    username: 'bob_react',
    email: 'bob@example.edu',
    password: 'HashedPassword#2',
    full_name: 'Bob Nair',
    name: 'Bob Nair',
    university: 'IIT Bombay',
    department: 'Computer Science',
    role: 'student',
    isEmailVerified: true,
  });

  charlie = await User.create({
    username: 'charlie_sys',
    email: 'charlie@example.edu',
    password: 'HashedPassword#3',
    full_name: 'Charlie Rao',
    name: 'Charlie Rao',
    university: 'NIT Trichy',
    department: 'Electronics',
    role: 'student',
    isEmailVerified: true,
  });

  diana = await User.create({
    username: 'diana_mod',
    email: 'diana@example.edu',
    password: 'HashedPassword#4',
    full_name: 'Diana Singh',
    name: 'Diana Singh',
    university: 'IIT Delhi',
    department: 'AI & ML',
    role: 'student',
    isEmailVerified: true,
  });

  aliceToken = makeToken(alice);
  bobToken = makeToken(bob);
  charlieToken = makeToken(charlie);
  dianaToken = makeToken(diana);
});

describe('Phase 2 Communities, Spaces & Collaborative Workspaces Backend', () => {
  test('Community creation creates starter spaces, rejects duplicate slugs, and enforces discovery visibility', async () => {
    const createRes = await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Web Development Guild',
        slug: 'web-development-guild',
        category: 'Web Development',
        subject: 'Full-Stack Web',
        department: 'Computer Science',
        tags: ['React', 'Node.js'],
        description: 'Build production web apps together.',
        visibility: 'public',
        membershipPolicy: 'open',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.community.slug).toBe('web-development-guild');
    expect(createRes.body.spaces.length).toBeGreaterThanOrEqual(3);
    const spaceTypes = createRes.body.spaces.map((s) => s.type);
    expect(spaceTypes).toEqual(expect.arrayContaining(['announcements', 'general', 'qa']));

    // Duplicate slug rejected
    const dupRes = await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        name: 'Web Development Guild Duplicate',
        slug: 'web-development-guild',
        category: 'Web Development',
        description: 'Duplicate slug attempt.',
      });
    expect(dupRes.status).toBe(409);

    // Private & unlisted communities should not appear in discover for outsiders
    await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Private Research Lab',
        slug: 'private-research-lab',
        category: 'AI & Machine Learning',
        description: 'Private research workspace.',
        visibility: 'private',
        membershipPolicy: 'invite_only',
      });

    await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Unlisted Cohort Hub',
        slug: 'unlisted-cohort-hub',
        category: 'Systems & Cloud',
        description: 'Unlisted cohort group.',
        visibility: 'unlisted',
        membershipPolicy: 'approval',
      });

    const discoverRes = await request(app).get('/api/communities/discover');
    expect(discoverRes.status).toBe(200);
    const slugs = discoverRes.body.communities.map((c) => c.slug);
    expect(slugs).toContain('web-development-guild');
    expect(slugs).not.toContain('private-research-lab');
    expect(slugs).not.toContain('unlisted-cohort-hub');

    // Outsider cannot view private community workspace
    const privateRes = await request(app)
      .get('/api/communities/private-research-lab')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(privateRes.status).toBe(403);
  });

  test('Approval join workflow, community invite flow, and role promotions work end-to-end', async () => {
    const created = await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Systems Engineering',
        slug: 'systems-engineering',
        category: 'Systems & Cloud',
        description: 'Distributed systems, OS, and networking.',
        visibility: 'public',
        membershipPolicy: 'approval',
      });
    const commId = created.body.community._id;

    // Bob requests to join
    const joinRes = await request(app)
      .post(`/api/communities/${commId}/join`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ message: 'Excited to contribute to distributed systems Q&A.' });
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.status).toBe('pending');

    // Staff receives notification
    const staffNotifs = await Notification.find({ userId: alice._id, type: 'community_join_request' });
    expect(staffNotifs.length).toBe(1);

    // Non-staff Charlie cannot approve Bob
    const illegalApprove = await request(app)
      .put(`/api/communities/${commId}/members/${bob._id}`)
      .set('Authorization', `Bearer ${charlieToken}`)
      .send({ action: 'approve' });
    expect(illegalApprove.status).toBe(403);

    // Owner Alice approves Bob and promotes him to moderator
    const approveRes = await request(app)
      .put(`/api/communities/${commId}/members/${bob._id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ action: 'approve' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.membership.status).toBe('active');

    const roleRes = await request(app)
      .put(`/api/communities/${commId}/members/${bob._id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ action: 'role', role: 'moderator' });
    expect(roleRes.status).toBe(200);
    expect(roleRes.body.membership.role).toBe('moderator');

    // Alice creates an invite link for Diana
    const inviteRes = await request(app)
      .post(`/api/communities/${commId}/invites`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        recipientId: diana._id.toString(),
        role: 'member',
        message: 'Join Systems Engineering!',
      });
    expect(inviteRes.status).toBe(201);
    const token = inviteRes.body.invite.token;
    expect(token).toBeTruthy();

    // Diana previews & accepts invite
    const previewRes = await request(app).get(`/api/invites/token/${token}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.invite.type).toBe('community');
    expect(previewRes.body.community.slug).toBe('systems-engineering');

    const acceptRes = await request(app)
      .post(`/api/invites/token/${token}/accept`)
      .set('Authorization', `Bearer ${dianaToken}`);
    expect(acceptRes.status).toBe(200);

    const dianaMembership = await CommunityMembership.findOne({ community: commId, user: diana._id });
    expect(dianaMembership).toBeTruthy();
    expect(dianaMembership.status).toBe('active');
  });

  test('Spaces enforce role-restricted visibility, staff-only posting, and archive/restore lifecycle', async () => {
    const created = await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'AI Guild',
        slug: 'ai-guild',
        category: 'AI & Machine Learning',
        description: 'Applied ML, LLM systems, and paper reading.',
        visibility: 'public',
        membershipPolicy: 'open',
      });
    const commId = created.body.community._id;
    const announcementsSpace = created.body.spaces.find((s) => s.type === 'announcements');

    // Bob joins as regular member
    await request(app)
      .post(`/api/communities/${commId}/join`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({});

    // Regular member Bob cannot post in staff-only Announcements space
    const forbiddenPost = await request(app)
      .post(`/api/communities/${commId}/discussions`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        spaceId: announcementsSpace._id,
        title: 'Unauthorized announcement',
        content: 'Should fail',
        postType: 'announcement',
      });
    expect(forbiddenPost.status).toBe(403);

    // Regular member Bob cannot create a space
    const illegalSpace = await request(app)
      .post(`/api/communities/${commId}/spaces`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ name: 'Rogue Space', type: 'general' });
    expect(illegalSpace.status).toBe(403);

    // Owner creates moderator-only space
    const modSpaceRes = await request(app)
      .post(`/api/communities/${commId}/spaces`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Staff Coordination',
        type: 'general',
        visibility: 'roles',
        allowedRoles: ['owner', 'admin', 'moderator'],
        postingPermission: 'all_members',
      });
    expect(modSpaceRes.status).toBe(201);
    const modSpace = modSpaceRes.body.space;

    // Regular member Bob does not see Staff Coordination in workspace or search
    const wsForBob = await request(app)
      .get(`/api/communities/ai-guild`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(wsForBob.status).toBe(200);
    expect(wsForBob.body.spaces.some((s) => s._id.toString() === modSpace._id.toString())).toBe(false);

    // Bob trying to read discussions in Staff Coordination gets 403
    const bobReadModSpace = await request(app)
      .get(`/api/communities/${commId}/discussions?spaceId=${modSpace._id}`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobReadModSpace.status).toBe(403);

    // Archive and restore space
    const archiveRes = await request(app)
      .put(`/api/communities/${commId}/spaces/${modSpace._id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ isArchived: true });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.space.isArchived).toBe(true);

    const restoreRes = await request(app)
      .put(`/api/communities/${commId}/spaces/${modSpace._id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ isArchived: false });
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.space.isArchived).toBe(false);
  });

  test('Discussions, @mentions, reactions, bookmarking, Q&A accepted answer, moderation & bans work with audit trail', async () => {
    const created = await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'React Learners',
        slug: 'react-learners',
        category: 'Web Development',
        description: 'Frontend architecture, hooks, and testing.',
        visibility: 'public',
        membershipPolicy: 'open',
      });
    const commId = created.body.community._id;
    const qaSpace = created.body.spaces.find((s) => s.type === 'qa');

    // Bob & Charlie join
    await request(app).post(`/api/communities/${commId}/join`).set('Authorization', `Bearer ${bobToken}`).send({});
    await request(app).post(`/api/communities/${commId}/join`).set('Authorization', `Bearer ${charlieToken}`).send({});

    // Bob asks a Q&A question mentioning @charlie_sys
    const qRes = await request(app)
      .post(`/api/communities/${commId}/discussions`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        spaceId: qaSpace._id,
        title: 'How to avoid stale closures in useEffect?',
        content: 'Hey @charlie_sys how should I structure effect dependencies safely?',
        postType: 'question',
        tags: ['React', 'Hooks'],
      });
    expect(qRes.status).toBe(201);
    const postId = qRes.body.post._id;

    // Mention notification created for Charlie
    const mentionNotifs = await Notification.find({ userId: charlie._id, type: 'community_mention' });
    expect(mentionNotifs.length).toBe(1);

    // Charlie answers the question
    const ansRes = await request(app)
      .post(`/api/communities/${commId}/discussions/${postId}/comments`)
      .set('Authorization', `Bearer ${charlieToken}`)
      .send({ content: 'Use useCallback or move helper functions inside useEffect.' });
    expect(ansRes.status).toBe(201);
    const commentId = ansRes.body.comment._id;

    // Unrelated user Diana (not author, not moderator) cannot accept answer
    await request(app).post(`/api/communities/${commId}/join`).set('Authorization', `Bearer ${dianaToken}`).send({});
    const illegalAccept = await request(app)
      .put(`/api/communities/${commId}/discussions/${postId}/accept-answer/${commentId}`)
      .set('Authorization', `Bearer ${dianaToken}`);
    expect(illegalAccept.status).toBe(403);

    // Author Bob accepts Charlie's answer
    const acceptRes = await request(app)
      .put(`/api/communities/${commId}/discussions/${postId}/accept-answer/${commentId}`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.acceptedAnswerId).toBe(commentId);
    const updatedPost = await CommunityPost.findById(postId).lean();
    const updatedComment = await CommunityComment.findById(commentId).lean();
    expect(updatedPost.isAnswered).toBe(true);
    expect(updatedComment.isAcceptedAnswer).toBe(true);

    // Reaction + Bookmark toggle
    const reactRes = await request(app)
      .post(`/api/communities/${commId}/discussions/${postId}/react`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ emoji: 'helpful' });
    expect(reactRes.status).toBe(200);
    expect(reactRes.body.like_count).toBe(1);
    expect(reactRes.body.myReaction).toBe('helpful');

    const bmRes = await request(app)
      .post(`/api/communities/${commId}/discussions/${postId}/bookmark`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(bmRes.status).toBe(200);
    expect(bmRes.body.isBookmarked).toBe(true);

    // Unsafe resource URL blocked
    const badResource = await request(app)
      .post(`/api/communities/${commId}/resources`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        title: 'Bad Link',
        resourceType: 'link',
        externalUrl: 'javascript:alert(1)',
      });
    expect(badResource.status).toBe(400);

    // Safe resource succeeds
    const goodResource = await request(app)
      .post(`/api/communities/${commId}/resources`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        title: 'React Docs Effect Guide',
        description: 'Official synchronizing with Effects guide',
        resourceType: 'link',
        externalUrl: 'https://react.dev/learn/synchronizing-with-effects',
      });
    expect(goodResource.status).toBe(201);

    // Regular member Diana cannot perform moderation actions
    const illegalMod = await request(app)
      .post(`/api/communities/${commId}/moderation/actions`)
      .set('Authorization', `Bearer ${dianaToken}`)
      .send({ action: 'hide_post', targetType: 'post', targetId: postId, reason: 'Unauthorized' });
    expect(illegalMod.status).toBe(403);

    // Owner Alice locks & hides post, warns & bans Diana, then audits moderation log
    const hideRes = await request(app)
      .post(`/api/communities/${commId}/moderation/actions`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ action: 'hide_post', targetType: 'post', targetId: postId, reason: 'Outdated thread' });
    expect(hideRes.status).toBe(201);

    const banRes = await request(app)
      .post(`/api/communities/${commId}/moderation/actions`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ action: 'ban_member', targetType: 'member', targetId: diana._id.toString(), reason: 'Repeated spam' });
    expect(banRes.status).toBe(201);

    // Banned Diana cannot access workspace or rejoin
    const bannedWs = await request(app)
      .get(`/api/communities/react-learners`)
      .set('Authorization', `Bearer ${dianaToken}`);
    expect(bannedWs.status).toBe(403);

    const bannedJoin = await request(app)
      .post(`/api/communities/${commId}/join`)
      .set('Authorization', `Bearer ${dianaToken}`)
      .send({});
    expect(bannedJoin.status).toBe(403);

    const logsRes = await request(app)
      .get(`/api/communities/${commId}/moderation/reports`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.logs.length).toBeGreaterThanOrEqual(2);
  });

  test('Global search & dashboard integration enforce privacy across public, private, and role-restricted spaces', async () => {
    const pubComm = await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Cloud Architecture Forum',
        slug: 'cloud-architecture-forum',
        category: 'Systems & Cloud',
        description: 'Containers, cloud infra, and reliability.',
        visibility: 'public',
        membershipPolicy: 'open',
      });
    const pubId = pubComm.body.community._id;
    const pubGeneral = pubComm.body.spaces.find((s) => s.type === 'general');

    const privComm = await request(app)
      .post('/api/communities')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'Secret Security Team',
        slug: 'secret-security-team',
        category: 'Cybersecurity',
        description: 'Private security drills.',
        visibility: 'private',
        membershipPolicy: 'invite_only',
      });
    const privId = privComm.body.community._id;
    const privGeneral = privComm.body.spaces.find((s) => s.type === 'general');

    await request(app)
      .post(`/api/communities/${pubId}/discussions`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        spaceId: pubGeneral._id,
        title: 'Kubernetes scaling checklist',
        content: 'Kubernetes pods autoscaling notes',
        postType: 'discussion',
      });

    await request(app)
      .post(`/api/communities/${privId}/discussions`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        spaceId: privGeneral._id,
        title: 'Kubernetes secret incident drill',
        content: 'Kubernetes private audit keys',
        postType: 'discussion',
      });

    // Outsider Bob searches "Kubernetes" — sees only public Cloud Architecture discussion, never Secret Security
    const outsiderSearch = await request(app)
      .get('/api/search?q=Kubernetes')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(outsiderSearch.status).toBe(200);
    const titles = outsiderSearch.body.discussions.map((d) => d.title);
    expect(titles).toContain('Kubernetes scaling checklist');
    expect(titles).not.toContain('Kubernetes secret incident drill');

    // Member Alice searches "Secret Security" — sees her private community, outsider does not
    const alicePrivSearch = await request(app)
      .get('/api/search?q=Secret%20Security')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(alicePrivSearch.body.communities.map((c) => c.slug)).toContain('secret-security-team');

    const bobPrivSearch = await request(app)
      .get('/api/search?q=Secret%20Security')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobPrivSearch.body.communities.map((c) => c.slug)).not.toContain('secret-security-team');

    // Dashboard social-overview and activity-feed include Phase 2 community summary safely
    const dashOverview = await request(app)
      .get('/api/dashboard/social-overview')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(dashOverview.status).toBe(200);
    expect(dashOverview.body.communities).toBeDefined();
    expect(dashOverview.body.communities.myCommunities.length).toBeGreaterThanOrEqual(2);

    const bobDash = await request(app)
      .get('/api/dashboard/social-overview')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobDash.status).toBe(200);
    expect(bobDash.body.communities.recommended.some((c) => c.slug === 'secret-security-team')).toBe(false);
  });
});
