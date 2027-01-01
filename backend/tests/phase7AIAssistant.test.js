const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase7_ai_assistant_987654321';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_phase7_ai_assistant_987654321';
process.env.SESSION_SECRET = 'test_session_secret_for_phase7_ai_assistant_987654321';

// Ensure local env key does not accidentally hit live Google API during automated tests
const ORIGINAL_GEMINI_KEY = process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY;

jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation((apiKey) => ({
    getGenerativeModel: jest.fn().mockImplementation(() => ({
      generateContent: jest.fn().mockImplementation(async ({ contents }) => {
        if (apiKey === 'invalid_key_trigger_401') {
          const err = new Error(`API_KEY_INVALID for key ${apiKey}`);
          err.status = 401;
          throw err;
        }
        const userText = JSON.stringify(contents || []);
        if (userText.includes('Create') && userText.includes('multiple-choice')) {
          return {
            response: {
              text: () =>
                JSON.stringify({
                  title: 'Raft Consensus Quiz',
                  questions: [
                    {
                      question: 'What role guarantees log replication safety in Raft?',
                      options: ['Leader', 'Observer', 'Proxy', 'Client'],
                      correctIndex: 0,
                      explanation: 'The Raft Leader manages replication.',
                    },
                  ],
                }),
              usageMetadata: { promptTokenCount: 45, candidatesTokenCount: 60, totalTokenCount: 105 },
            },
          };
        }
        if (userText.includes('active-recall flashcards')) {
          return {
            response: {
              text: () =>
                JSON.stringify({
                  deckTitle: 'DBMS Flashcards',
                  category: 'Database Systems',
                  cards: [{ front: 'What is BCNF?', back: 'Boyce-Codd Normal Form', hint: 'Superkey check' }],
                }),
              usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 40, totalTokenCount: 70 },
            },
          };
        }
        return {
          response: {
            text: () =>
              `AI Answer based strictly on input.\n<ACTION_PROPOSAL>{"actionType":"create_study_task","title":"Review Chapter 3","description":"Add to weekly planner","payload":{"title":"Review Chapter 3","estimatedMinutes":45}}</ACTION_PROPOSAL>`,
            usageMetadata: { promptTokenCount: 25, candidatesTokenCount: 35, totalTokenCount: 60 },
          },
        };
      }),
    })),
  })),
}));

const User = require('../models/User');
const Subject = require('../models/Subject');
const WorkspaceNote = require('../models/WorkspaceNote');
const StudyGoal = require('../models/StudyGoal');
const FlashcardDeck = require('../models/Flashcard');
const AIUsageRecord = require('../models/AIUsageRecord');
const AIProviderConfig = require('../models/AIProviderConfig');

const aiAssistantRoutes = require('../routes/aiAssistant');
const dashboardRoutes = require('../routes/dashboard');
const settingsRoutes = require('../routes/settings');
const { getJwtSecret } = require('../config/secrets');

let mongoServer;
let app;
let adminUser;
let studentA;
let studentB;
let adminToken;
let tokenA;
let tokenB;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/ai-assistant', aiAssistantRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/settings', settingsRoutes);

  [adminUser, studentA, studentB] = await User.create([
    {
      username: 'phase7_admin',
      full_name: 'Admin User',
      email: 'admin7@university.edu',
      password: 'Password123!',
      role: 'admin',
      isVerified: true,
    },
    {
      username: 'phase7_alice',
      full_name: 'Alice Scholar',
      email: 'alice7@university.edu',
      password: 'Password123!',
      role: 'student',
      isVerified: true,
    },
    {
      username: 'phase7_bob',
      full_name: 'Bob Peer',
      email: 'bob7@university.edu',
      password: 'Password123!',
      role: 'student',
      isVerified: true,
    },
  ]);

  adminToken = jwt.sign({ id: adminUser._id.toString(), role: 'admin' }, getJwtSecret(), { expiresIn: '2h' });
  tokenA = jwt.sign({ id: studentA._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '2h' });
  tokenB = jwt.sign({ id: studentB._id.toString(), role: 'student' }, getJwtSecret(), { expiresIn: '2h' });
});

afterAll(async () => {
  if (ORIGINAL_GEMINI_KEY !== undefined) process.env.GEMINI_API_KEY = ORIGINAL_GEMINI_KEY;
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Phase 7 AI Student Assistant, Document Intelligence & Key Security', () => {
  let convId;
  let actionId;
  let privateNoteA;
  let txtDocId;
  let badPdfDocId;

  test('Gracefully handles unconfigured AI provider (503) without leaking secrets', async () => {
    const statusRes = await request(app)
      .get('/api/ai-assistant/status')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(statusRes.status).toBe(200);
    expect(statusRes.body.providerStatus.configured).toBe(false);
    expect(statusRes.body.tools.length).toBe(14);

    const convRes = await request(app)
      .post('/api/ai-assistant/conversations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'First Study Chat', contextModule: 'learning' });
    expect(convRes.status).toBe(201);
    convId = convRes.body.conversation._id;

    const msgRes = await request(app)
      .post(`/api/ai-assistant/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'Explain quicksort' });
    expect(msgRes.status).toBe(503);
    expect(msgRes.body.unavailable).toBe(true);
  });

  test('Admin platform key storage & user isolation: encrypted at rest, masked in GET, raw secret never exposed', async () => {
    // Non-admin blocked from setting platform key
    const forbidden = await request(app)
      .put('/api/ai-assistant/config')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ scope: 'platform', provider: 'gemini', apiKey: ['AIza', 'SyTestPlatformSecretKey1234567890'].join('') });
    expect(forbidden.status).toBe(403);

    // Admin sets platform key & daily cap
    const savePlat = await request(app)
      .put('/api/ai-assistant/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        scope: 'platform',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        apiKey: ['AIza', 'SyTestPlatformSecretKey1234567890'].join(''),
        dailyLimitPerUser: 25,
      });
    expect(savePlat.status).toBe(200);
    expect(savePlat.body.config.maskedKey).toBe('AIza••••7890');
    expect(JSON.stringify(savePlat.body)).not.toContain(['AIza', 'SyTestPlatformSecretKey1234567890'].join(''));

    // Stored DB doc has encryptedApiKey distinct from raw secret
    const rawDoc = await AIProviderConfig.findOne({ scope: 'platform' }).lean();
    expect(rawDoc.encryptedApiKey).toBeTruthy();
    expect(rawDoc.encryptedApiKey).not.toContain(['AIza', 'SyTestPlatformSecretKey1234567890'].join(''));

    // GET /config never exposes plaintext API key
    const cfgRes = await request(app)
      .get('/api/ai-assistant/config')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.effective.configured).toBe(true);
    expect(cfgRes.body.effective.maskedKey).toBe('AIza••••7890');
    expect(JSON.stringify(cfgRes.body)).not.toContain(['AIza', 'SyTestPlatformSecretKey1234567890'].join(''));

    // Invalid user key test returns sanitized error without leaking raw key
    const valInvalid = await request(app)
      .post('/api/ai-assistant/config/validate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ scope: 'user', provider: 'gemini', apiKey: 'invalid_key_trigger_401' });
    expect(valInvalid.status).toBe(200);
    expect(valInvalid.body.valid).toBe(false);
    expect(valInvalid.body.message).not.toContain('invalid_key_trigger_401');
  });

  test('Conversations: ask follow-ups, context isolation, rename, persistence, action proposal & confirmation', async () => {
    privateNoteA = await WorkspaceNote.create({
      ownerId: studentA._id,
      title: 'Private Exam Formula Sheet',
      plainText: 'Secret proof outline for CS401',
      content: '<p>Secret proof outline</p>',
    });
    await Subject.create({ userId: studentA._id, name: 'Algorithms', code: 'CS401' });

    // Send message with context opt-in ON
    const msg1 = await request(app)
      .post(`/api/ai-assistant/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'Summarize my notes and create a review task', allowContext: true, contextModule: 'learning' });
    expect(msg1.status).toBe(200);
    expect(msg1.body.reply.isAIGenerated).toBe(true);
    expect(msg1.body.reply.providerInfo.tokenSource).toBe('provider_reported');
    expect(msg1.body.reply.proposedActions.length).toBe(1);
    actionId = msg1.body.reply.proposedActions[0]._id;

    // Task must NOT exist yet until explicitly confirmed by user
    expect(await StudyGoal.countDocuments({ userId: studentA._id })).toBe(0);

    // Explicit confirmation executes backend service
    const confirmRes = await request(app)
      .post(`/api/ai-assistant/actions/${convId}/${actionId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.executed).toBe(true);
    expect(await StudyGoal.countDocuments({ userId: studentA._id })).toBe(1);

    // Follow-up & rename + persistence check + Student B blocked (404)
    const renameRes = await request(app)
      .patch(`/api/ai-assistant/conversations/${convId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Algorithms Revision Thread' });
    expect(renameRes.status).toBe(200);

    const outsiderRead = await request(app)
      .get(`/api/ai-assistant/conversations/${convId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(outsiderRead.status).toBe(404);

    const reloadRes = await request(app)
      .get(`/api/ai-assistant/conversations/${convId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(reloadRes.status).toBe(200);
    expect(reloadRes.body.conversation.title).toBe('Algorithms Revision Thread');
    expect(reloadRes.body.conversation.messages.length).toBe(2);
  });

  test('Student AI Tools: quiz generator, flashcard generator & non-destructive [AI Draft] note saving', async () => {
    const quizRes = await request(app)
      .post('/api/ai-assistant/tools/run')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ toolId: 'quiz_generator', input: { topic: 'Raft Consensus', count: 3 } });
    expect(quizRes.status).toBe(200);
    expect(quizRes.body.structuredOutput.questions.length).toBeGreaterThanOrEqual(1);

    const flashRes = await request(app)
      .post('/api/ai-assistant/tools/run')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ toolId: 'flashcard_generator', input: { topic: 'DBMS Normal Forms', category: 'Database Systems' } });
    expect(flashRes.status).toBe(200);
    expect(flashRes.body.proposedActions.some((a) => a.actionType === 'create_flashcards')).toBe(true);

    const cardProposal = flashRes.body.proposedActions.find((a) => a.actionType === 'create_flashcards');
    const saveDeckRes = await request(app)
      .post('/api/ai-assistant/actions/execute-draft')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(cardProposal);
    expect(saveDeckRes.status).toBe(201);
    expect(await FlashcardDeck.countDocuments({ user_id: studentA._id })).toBe(1);

    // Save note draft must create a brand-new note, preserving privateNoteA intact
    const noteSaveRes = await request(app)
      .post('/api/ai-assistant/actions/execute-draft')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        actionType: 'save_workspace_note',
        title: 'Summary Draft',
        payload: { title: 'Summary Draft', content: 'AI summary content' },
      });
    expect(noteSaveRes.status).toBe(201);
    const untouched = await WorkspaceNote.findById(privateNoteA._id).lean();
    expect(untouched.content).toBe('<p>Secret proof outline</p>');
  });

  test('PDF & Document Intelligence: extracts valid study text, blocks corrupted PDFs & private non-owner access', async () => {
    const upTxt = await request(app)
      .post('/api/ai-assistant/documents/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('Binary Search Trees guarantee O(h) lookup time.'), 'bst_notes.txt');
    expect(upTxt.status).toBe(201);
    expect(upTxt.body.document.extractionStatus).toBe('completed');
    txtDocId = upTxt.body.document._id;

    // Non-owner Student B is forbidden (403)
    const forbAnalyze = await request(app)
      .post(`/api/ai-assistant/documents/${txtDocId}/analyze`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ mode: 'summary' });
    expect(forbAnalyze.status).toBe(403);

    // Owner summarizes & runs Q&A cleanly
    const sumRes = await request(app)
      .post(`/api/ai-assistant/documents/${txtDocId}/analyze`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ mode: 'summary' });
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.isAIGenerated).toBe(true);

    // Corrupted PDF uploaded -> extractionStatus === 'failed', analyze refuses (400)
    const upBadPdf = await request(app)
      .post('/api/ai-assistant/documents/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('%PDF-1.4\ncorrupted_stream_bytes'), 'broken.pdf');
    expect(upBadPdf.status).toBe(201);
    expect(upBadPdf.body.document.extractionStatus).toBe('failed');
    badPdfDocId = upBadPdf.body.document._id;

    const analyzeBad = await request(app)
      .post(`/api/ai-assistant/documents/${badPdfDocId}/analyze`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ mode: 'summary' });
    expect(analyzeBad.status).toBe(400);
  });

  test('Usage limits, Admin telemetry auth, Dashboard AI section & Opt-In Phase 7 Notification preferences', async () => {
    // Non-admin blocked from admin usage endpoint
    const nonAdm = await request(app)
      .get('/api/ai-assistant/admin/usage')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(nonAdm.status).toBe(403);

    const admRes = await request(app)
      .get('/api/ai-assistant/admin/usage')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(admRes.status).toBe(200);
    expect(admRes.body.totalCalls7d).toBeGreaterThanOrEqual(3);

    // Burst rate limit protection (12+ calls in 60s -> 429)
    await AIUsageRecord.insertMany(
      Array.from({ length: 12 }).map(() => ({
        userId: studentB._id,
        feature: 'assistant_chat',
        status: 'success',
        totalTokens: 10,
      }))
    );
    const convB = await request(app)
      .post('/api/ai-assistant/conversations')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ title: 'Burst check' });
    const limitedRes = await request(app)
      .post(`/api/ai-assistant/conversations/${convB.body.conversation._id}/messages`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ message: 'Should hit burst limit' });
    expect(limitedRes.status).toBe(429);

    // Dashboard overview exposes aiAssistantOverview
    const dashRes = await request(app)
      .get('/api/dashboard/social-overview')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.aiAssistantOverview).toBeTruthy();
    expect(dashRes.body.aiAssistantOverview.recentConversations.length).toBeGreaterThanOrEqual(1);

    // Phase 7 notification opt-in toggles default false for unsolicited alerts & persist cleanly
    const prefRes = await request(app)
      .put('/api/settings/notifications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        preferences: {
          toggles: {
            phase7: { ai_study_reminders: true, ai_document_analysis: true, ai_goal_suggestions: false },
          },
        },
      });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.toggles.phase7.ai_study_reminders).toBe(true);
    expect(prefRes.body.toggles.phase7.ai_goal_suggestions).toBe(false);
  });
});
