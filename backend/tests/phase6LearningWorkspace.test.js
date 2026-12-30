const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase6_learning_workspace_987654321';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase6_learning_workspace_987654321';
process.env.SESSION_SECRET = 'test_session_secret_for_phase6_learning_workspace_987654321';

const User = require('../models/User');
const StudyGroup = require('../models/StudyGroup');
const LearningResource = require('../models/LearningResource');
const PersonalReminder = require('../models/PersonalReminder');
const Notification = require('../models/Notification');

const subjectsRoutes = require('../routes/subjects');
const workspaceNotesRoutes = require('../routes/workspaceNotes');
const workspaceResourcesRoutes = require('../routes/workspaceResources');
const studyPlannerRoutes = require('../routes/studyPlanner');
const academicTasksRoutes = require('../routes/academicTasks');
const { router: learningWorkspaceRoutes } = require('../routes/learningWorkspace');
const studyGroupsRoutes = require('../routes/studyGroups');
const calendarRoutes = require('../routes/calendar');
const dashboardRoutes = require('../routes/dashboard');
const searchRoutes = require('../routes/search');
const settingsRoutes = require('../routes/settings');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let studentA;
let studentB;
let outsiderStudent;
let tokenA;
let tokenB;
let tokenOutsider;
let sharedGroup;
let catalogVideo;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/subjects', subjectsRoutes);
  app.use('/api/workspace-notes', workspaceNotesRoutes);
  app.use('/api/workspace-resources', workspaceResourcesRoutes);
  app.use('/api/study-planner', studyPlannerRoutes);
  app.use('/api/academic-tasks', academicTasksRoutes);
  app.use('/api/learning-workspace', learningWorkspaceRoutes);
  app.use('/api/study-groups', studyGroupsRoutes);
  app.use('/api/calendar', calendarRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/settings', settingsRoutes);

  [studentA, studentB, outsiderStudent] = await User.create([
    {
      username: 'phase6_alice',
      full_name: 'Alice Scholar',
      email: 'alice6@university.edu',
      password: 'Password123!',
      role: 'student',
      isVerified: true,
    },
    {
      username: 'phase6_bob',
      full_name: 'Bob Partner',
      email: 'bob6@university.edu',
      password: 'Password123!',
      role: 'student',
      isVerified: true,
    },
    {
      username: 'phase6_eve',
      full_name: 'Eve Outsider',
      email: 'eve6@university.edu',
      password: 'Password123!',
      role: 'student',
      isVerified: true,
    },
  ]);

  tokenA = jwt.sign({ id: studentA._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '2h' });
  tokenB = jwt.sign({ id: studentB._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '2h' });
  tokenOutsider = jwt.sign({ id: outsiderStudent._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '2h' });

  sharedGroup = await StudyGroup.create({
    name: 'Distributed Systems Cohort',
    category: 'Systems',
    description: 'Weekly consensus & replication study group',
    privacy: 'private',
    owner_id: studentA._id,
    memberships: [
      { user: studentA._id, role: 'owner', status: 'active' },
      { user: studentB._id, role: 'member', status: 'active' },
    ],
  });

  catalogVideo = await LearningResource.create({
    title: 'Raft Consensus Deep Dive',
    type: 'video',
    youtubeUrl: 'https://www.youtube.com/watch?v=YbZ3zDzDnrw',
    youtubeId: 'YbZ3zDzDnrw',
    technology: 'Distributed Systems',
    topic: 'Consensus',
    difficulty: 'Intermediate',
    submitter: studentA._id,
    status: 'ACTIVE',
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Phase 6 Learning Workspace & Academic Productivity APIs', () => {
  let subjectId;
  let topicId;
  let noteId;
  let resourceId;
  let goalId;
  let studyTaskId;
  let academicTaskId;

  test('Subjects CRUD, topic checklist status cycling, and calculated vs user-entered progress', async () => {
    const createRes = await request(app)
      .post('/api/subjects')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Distributed Systems',
        code: 'CS410',
        semester: 'Sem 7',
        courseType: 'academic',
        topics: [
          { title: 'Logical Clocks', status: 'pending' },
          { title: 'Raft Consensus', status: 'completed' },
        ],
      });

    expect(createRes.status).toBe(201);
    subjectId = createRes.body.subject._id;
    topicId = createRes.body.subject.topics[0]._id;
    expect(createRes.body.subject.progressSummary.calculatedPercent).toBe(50);
    expect(createRes.body.subject.progressSummary.progressSource).toBe('calculated');

    // Toggle topic 0 to completed -> calculated 100%
    const toggleRes = await request(app)
      .patch(`/api/subjects/${subjectId}/topics/${topicId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'completed' });

    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.subject.progressSummary.calculatedPercent).toBe(100);

    // Set manual progress override -> marked user_entered cleanly
    const overrideRes = await request(app)
      .put(`/api/subjects/${subjectId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ manualProgressOverride: 80 });

    expect(overrideRes.status).toBe(200);
    expect(overrideRes.body.subject.progressSummary.manualProgressOverride).toBe(80);
    expect(overrideRes.body.subject.progressSummary.progressSource).toBe('user_entered');

    // Other user cannot inspect private subject
    const forbiddenRes = await request(app)
      .get(`/api/subjects/${subjectId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenRes.status).toBe(403);
  });

  test('Personal Notes library: XSS sanitization, autosave revision conflict guard, and privacy isolation', async () => {
    const createNote = await request(app)
      .post('/api/workspace-notes')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Raft Safety Proof Notes',
        content: '<h2>Leader Election</h2><p>Term invariants</p><script>alert("xss")</script><a href="javascript:evil()">bad</a>',
        folder: 'CS410',
        tags: ['raft', 'consensus'],
        subjectId,
      });

    expect(createNote.status).toBe(201);
    noteId = createNote.body.note._id;
    expect(createNote.body.note.content).not.toContain('<script>');
    expect(createNote.body.note.content).not.toContain('javascript:');
    expect(createNote.body.note.revision).toBe(1);

    // Private note blocked from non-owner
    const blocked = await request(app)
      .get(`/api/workspace-notes/${noteId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(blocked.status).toBe(403);

    // Update with matching expectedRevision=1 -> revision becomes 2
    const save2 = await request(app)
      .put(`/api/workspace-notes/${noteId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        content: '<h2>Leader Election</h2><p>Updated proof terms</p>',
        expectedRevision: 1,
      });
    expect(save2.status).toBe(200);
    expect(save2.body.note.revision).toBe(2);

    // Stale expectedRevision=1 triggers 409 Conflict
    const stale = await request(app)
      .put(`/api/workspace-notes/${noteId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        content: '<p>Stale client</p>',
        expectedRevision: 1,
      });
    expect(stale.status).toBe(409);
  });

  test('Explicit Study Group note sharing grants member read access, notifies peers, and blocks non-members', async () => {
    const shareRes = await request(app)
      .post(`/api/workspace-notes/${noteId}/share`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ studyGroupId: sharedGroup._id.toString() });

    expect(shareRes.status).toBe(200);
    expect(shareRes.body.note.sharedWithGroups).toHaveLength(1);

    // Active member B can read shared note & view in study group shared-notes endpoint
    const memberRead = await request(app)
      .get(`/api/workspace-notes/${noteId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(memberRead.status).toBe(200);

    const groupNotesRes = await request(app)
      .get(`/api/study-groups/${sharedGroup._id}/shared-notes`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(groupNotesRes.status).toBe(200);
    expect(groupNotesRes.body.notes.some((n) => n._id === noteId)).toBe(true);

    // Outsider still blocked (403)
    const outsiderRead = await request(app)
      .get(`/api/workspace-notes/${noteId}`)
      .set('Authorization', `Bearer ${tokenOutsider}`);
    expect(outsiderRead.status).toBe(403);

    const outsiderGroup = await request(app)
      .get(`/api/study-groups/${sharedGroup._id}/shared-notes`)
      .set('Authorization', `Bearer ${tokenOutsider}`);
    expect(outsiderGroup.status).toBe(403);

    // Notification sent to group member Bob
    const bobNotifs = await Notification.find({ userId: studentB._id, type: 'note_shared_with_group' }).lean();
    expect(bobNotifs.length).toBeGreaterThanOrEqual(1);
  });

  test('Workspace Resources integrates YouTube LearningResource catalog + personal URL validation + view counter', async () => {
    const catRes = await request(app)
      .get('/api/workspace-resources/catalog?search=Raft')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(catRes.status).toBe(200);
    expect(catRes.body.youtubeResources.some((v) => v._id === catalogVideo._id.toString())).toBe(true);

    const saveCat = await request(app)
      .post('/api/workspace-resources')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ learningResourceId: catalogVideo._id.toString(), subjectId });
    expect(saveCat.status).toBe(201);
    resourceId = saveCat.body.resource._id;

    // Unsafe javascript: protocol rejected
    const unsafeRes = await request(app)
      .post('/api/workspace-resources')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Bad Link', url: 'javascript:alert(1)' });
    expect(unsafeRes.status).toBe(400);

    // Record view
    const viewRes = await request(app)
      .post(`/api/workspace-resources/${resourceId}/view`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.body.resource.viewCount).toBe(1);
  });

  test('Study Planner goals/tasks & Academic Tasks sync into PersonalReminder and unified Calendar', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const goalRes = await request(app)
      .post('/api/study-planner/goals')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Master Raft Paper',
        planPeriod: 'weekly',
        subjectId,
        targetDate: tomorrow,
      });
    expect(goalRes.status).toBe(201);
    goalId = goalRes.body.goal._id;

    const addTaskRes = await request(app)
      .post(`/api/study-planner/goals/${goalId}/tasks`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Read Section 5 Safety Proofs', scheduledDate: tomorrow, estimatedMinutes: 45 });
    expect(addTaskRes.status).toBe(201);
    studyTaskId = addTaskRes.body.task._id;

    // Duplicate task on same date blocked with 409
    const dupTaskRes = await request(app)
      .post(`/api/study-planner/goals/${goalId}/tasks`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Read Section 5 Safety Proofs', scheduledDate: tomorrow });
    expect(dupTaskRes.status).toBe(409);

    // Create Academic Task
    const acadRes = await request(app)
      .post('/api/academic-tasks')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'CS410 Raft Implementation Lab',
        taskType: 'lab',
        priority: 'high',
        subjectId,
        dueAt: tomorrow,
      });
    expect(acadRes.status).toBe(201);
    expect(acadRes.body.task.sourceLabel).toBe('student_entered');
    academicTaskId = acadRes.body.task._id;

    // Unified calendar contains synced reminders for both tasks
    const reminders = await PersonalReminder.find({ userId: studentA._id }).lean();
    expect(reminders.some((r) => r.linkedEntity?.kind === 'study_task')).toBe(true);
    expect(reminders.some((r) => r.linkedEntity?.kind === 'academic_task')).toBe(true);

    const calRes = await request(app)
      .get('/api/calendar/entries')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(calRes.status).toBe(200);
    expect(calRes.body.entries.some((e) => e.title.includes('CS410 Raft Implementation Lab'))).toBe(true);

    // Log a user-entered study session & verify analytics
    const sessRes = await request(app)
      .post('/api/study-planner/sessions')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Evening Consensus Review', subjectId, durationMinutes: 50, recordSource: 'user_entered' });
    expect(sessRes.status).toBe(201);
  });

  test('Learning Overview, Progress Analytics, Command Center Dashboard, Privacy-Safe Search & Phase 6 Notification Settings', async () => {
    const overviewRes = await request(app)
      .get('/api/learning-workspace/overview')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.subjects.length).toBeGreaterThanOrEqual(1);
    expect(overviewRes.body.pendingAssignments.some((t) => t._id === academicTaskId)).toBe(true);

    const progRes = await request(app)
      .get('/api/learning-workspace/progress')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(progRes.status).toBe(200);
    expect(progRes.body.calculatedProgress.completedTopics).toBeGreaterThanOrEqual(2);
    expect(progRes.body.userEnteredProgress.userLoggedStudyMinutes).toBeGreaterThanOrEqual(50);

    // Dashboard integration
    const dashRes = await request(app)
      .get('/api/dashboard/social-overview')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.learningWorkspaceOverview).toBeTruthy();

    // Owner sees workspace items in global search; unauthenticated/outsider NEVER sees private subject or academic task
    const ownerSearch = await request(app)
      .get('/api/search?q=Raft')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerSearch.status).toBe(200);
    expect(ownerSearch.body.workspaceNotes.some((n) => n._id === noteId)).toBe(true);
    expect(ownerSearch.body.academicTasks.some((t) => t._id === academicTaskId)).toBe(true);

    const outsiderSearch = await request(app)
      .get('/api/search?q=Raft')
      .set('Authorization', `Bearer ${tokenOutsider}`);
    expect(outsiderSearch.status).toBe(200);
    expect(outsiderSearch.body.subjects).toHaveLength(0);
    expect(outsiderSearch.body.workspaceNotes).toHaveLength(0);
    expect(outsiderSearch.body.academicTasks).toHaveLength(0);

    const anonSearch = await request(app).get('/api/search?q=Raft');
    expect(anonSearch.status).toBe(200);
    expect(anonSearch.body.workspaceNotes).toHaveLength(0);

    // Notification preferences Phase 6 toggle persistence
    const prefRes = await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        preferences: {
          toggles: {
            phase6: { academic_deadlines: false, shared_notes: true },
          },
        },
      });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.toggles.phase6.academic_deadlines).toBe(false);
    expect(prefRes.body.toggles.phase6.shared_notes).toBe(true);
  });
});
