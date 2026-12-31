const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');
const { hasPermission } = require('../config/rbac');
const { recordAuditLog } = require('../models/GovernanceAuditLog');

const AIConversation = require('../models/AIConversation');
const AIProviderConfig = require('../models/AIProviderConfig');
const AIDocument = require('../models/AIDocument');
const UploadedDocument = require('../models/UploadedDocument');
const notificationService = require('../services/notificationService');
const { buildSafeRegex } = require('../utils/regexSafety');
const { buildSafeStorageFilename, safeUnlink } = require('../utils/uploadSecurity');

const {
  encryptSecret,
  maskSecret,
  isPlaceholderKey,
  resolveEffectiveProviderConfig,
} = require('../services/ai/aiKeyVaultService');
const {
  generateCompletion,
  validateProviderKey,
  sanitizeProviderErrorMessage,
} = require('../services/ai/aiProvider');
const {
  checkUsageLimits,
  recordUsage,
  getUserUsageSummary,
  getAdminUsageOverview,
} = require('../services/ai/aiUsageService');
const {
  AI_TOOLS_CATALOG,
  BASE_SAFETY_SYSTEM_PROMPT,
  buildToolPrompt,
  getSuggestedPrompts,
  wrapUntrusted,
} = require('../services/ai/aiPrompts');
const { resolveAuthorizedContext } = require('../services/ai/aiContextService');
const { aiDocsDir, processUploadedAIDocument } = require('../services/ai/aiDocumentService');
const { executeConfirmedAction } = require('../services/ai/aiActionService');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, aiDocsDir),
    filename: (req, file, cb) => cb(null, buildSafeStorageFilename(file.originalname)),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function extractJsonSafely(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json/i, '')
    .replace(/^```/, '')
    .replace(/```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildActionProposalsFromStructuredOutput(toolId, structured, fallbackText, input = {}) {
  const proposals = [];

  if ((toolId === 'study_plan_generator' || toolId === 'revision_assistant') && structured && Array.isArray(structured.tasks)) {
    proposals.push({
      actionType: 'add_learning_goal',
      title: structured.goalTitle || `Create Study Goal: ${input.topic || 'Study Plan'}`,
      description: `Add learning goal with ${structured.tasks.length} scheduled study tasks to Study Planner.`,
      payload: {
        title: structured.goalTitle || input.topic || 'AI Study Plan',
        description: structured.summary || '',
        planPeriod: 'weekly',
        subjectId: input.subjectId || null,
        tasks: structured.tasks.slice(0, 10),
      },
      status: 'pending_confirmation',
    });
  } else if (toolId === 'flashcard_generator' && structured && Array.isArray(structured.cards) && structured.cards.length > 0) {
    proposals.push({
      actionType: 'create_flashcards',
      title: `Save Flashcard Deck: ${structured.deckTitle || input.topic || 'Study Cards'}`,
      description: `Save ${structured.cards.length} AI-generated flashcards to your Flashcard Decks.`,
      payload: {
        title: structured.deckTitle || input.topic || 'AI Flashcards',
        category: structured.category || input.category || 'Study Workspace',
        cards: structured.cards,
      },
      status: 'pending_confirmation',
    });
  } else if (toolId === 'job_analyzer' && structured && Array.isArray(structured.checklistTasks) && structured.checklistTasks.length > 0) {
    proposals.push({
      actionType: 'draft_application_note',
      title: `Create Interview Prep Checklist`,
      description: `Save ${structured.checklistTasks.length} preparation tasks into your Career Prep Workspace.`,
      payload: {
        title: `Prep Plan: ${structured.roleSummary ? structured.roleSummary.slice(0, 60) : 'Target Opportunity'}`,
        category: 'Opportunity Prep',
        description: `Required Skills: ${(structured.requiredSkills || []).join(', ')}`,
        tasks: structured.checklistTasks,
      },
      status: 'pending_confirmation',
    });
  }

  if (fallbackText && ['topic_explainer', 'notes_summarizer', 'pdf_summarizer', 'study_plan_generator', 'revision_assistant'].includes(toolId)) {
    proposals.push({
      actionType: 'save_workspace_note',
      title: `Save as New Workspace Note Draft`,
      description: 'Creates a new private note labeled [AI Draft] in your Notes Library without overwriting originals.',
      payload: {
        title: input.topic || input.title || `${toolId.replace(/_/g, ' ')} Notes`,
        content: fallbackText,
        folder: 'AI Generated',
        subjectId: input.subjectId || null,
        tags: ['ai-generated', toolId],
      },
      status: 'pending_confirmation',
    });
  }

  return proposals;
}

// ---------------------------------------------------------------------------
// 1. STATUS, TOOLS CATALOG & SUGGESTED PROMPTS
// ---------------------------------------------------------------------------

// GET /api/ai-assistant/status - Provider status (masked keys only), tools & user quota
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const contextModule = String(req.query.contextModule || 'general');
    const [config, usage] = await Promise.all([
      resolveEffectiveProviderConfig(req.user.id),
      getUserUsageSummary(req.user.id),
    ]);

    res.json({
      providerStatus: {
        configured: config.configured,
        provider: config.provider,
        model: config.model,
        keySource: config.keySource,
        maskedKey: config.maskedKey,
        allowUserKeys: config.allowUserKeys,
        dailyLimitPerUser: config.dailyLimitPerUser,
      },
      tools: AI_TOOLS_CATALOG,
      suggestedPrompts: getSuggestedPrompts(contextModule),
      usage: {
        todayCalls: usage.todayCalls,
        dailyLimit: config.dailyLimitPerUser,
        remainingToday: Math.max(0, config.dailyLimitPerUser - usage.todayCalls),
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to inspect AI assistant status', error: err.message });
  }
});

// ---------------------------------------------------------------------------
// 2. SECURE API KEY & PROVIDER CONFIGURATION MANAGEMENT
// ---------------------------------------------------------------------------

// GET /api/ai-assistant/config - Returns masked configuration (never returns full secrets)
router.get('/config', authMiddleware, async (req, res) => {
  try {
    const canViewPlatformCfg = hasPermission(req.user, 'view_ai_admin') || hasPermission(req.user, 'manage_ai_config');
    const [effective, userCfg, platformCfg] = await Promise.all([
      resolveEffectiveProviderConfig(req.user.id),
      AIProviderConfig.findOne({ scope: 'user', userId: req.user.id }).lean(),
      canViewPlatformCfg ? AIProviderConfig.findOne({ scope: 'platform', userId: null }).lean() : Promise.resolve(null),
    ]);

    res.json({
      effective: {
        configured: effective.configured,
        provider: effective.provider,
        model: effective.model,
        keySource: effective.keySource,
        maskedKey: effective.maskedKey,
        allowUserKeys: effective.allowUserKeys,
        dailyLimitPerUser: effective.dailyLimitPerUser,
      },
      userConfig: userCfg
        ? {
            provider: userCfg.provider,
            model: userCfg.model,
            endpointUrl: userCfg.endpointUrl,
            maskedKey: userCfg.maskedKey,
            hasKey: Boolean(userCfg.encryptedApiKey),
            isEnabled: userCfg.isEnabled,
            validationStatus: userCfg.validationStatus,
            lastValidatedAt: userCfg.lastValidatedAt,
          }
        : null,
      ...(canViewPlatformCfg
        ? {
            platformConfig: platformCfg
              ? {
                  provider: platformCfg.provider,
                  model: platformCfg.model,
                  endpointUrl: platformCfg.endpointUrl,
                  maskedKey: platformCfg.maskedKey,
                  hasKey: Boolean(platformCfg.encryptedApiKey),
                  isEnabled: platformCfg.isEnabled,
                  dailyLimitPerUser: platformCfg.dailyLimitPerUser,
                  allowUserProvidedKeys: platformCfg.allowUserProvidedKeys,
                  validationStatus: platformCfg.validationStatus,
                  lastValidatedAt: platformCfg.lastValidatedAt,
                }
              : {
                  provider: 'gemini',
                  model: 'gemini-2.5-flash',
                  maskedKey: effective.keySource === 'env' ? effective.maskedKey : '',
                  hasKey: effective.keySource === 'env',
                  isEnabled: true,
                  dailyLimitPerUser: 40,
                  allowUserProvidedKeys: true,
                  validationStatus: 'unvalidated',
                },
          }
        : {}),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load AI configuration', error: err.message });
  }
});

// PUT /api/ai-assistant/config - Save user credential (scope='user') or platform credential (scope='platform', admin only)
router.put('/config', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const scope = body.scope === 'platform' ? 'platform' : 'user';

    if (scope === 'platform') {
      if (!hasPermission(req.user, 'manage_ai_config')) {
        return res.status(403).json({ message: 'Permission manage_ai_config required to configure platform AI credentials.' });
      }
    } else {
      const platformDoc = await AIProviderConfig.findOne({ scope: 'platform', userId: null }).lean();
      if (platformDoc && platformDoc.allowUserProvidedKeys === false) {
        return res.status(403).json({ message: 'Personal API keys are disabled by administrator policy.' });
      }
    }

    const provider = ['gemini', 'openai_compatible'].includes(body.provider) ? body.provider : 'gemini';
    const model = String(body.model || (provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini')).trim().slice(0, 80);
    const endpointUrl = String(body.endpointUrl || '').trim().slice(0, 240);
    if (endpointUrl) {
      try {
        const parsed = new URL(endpointUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          return res.status(400).json({ message: 'Endpoint URL must start with http:// or https://' });
        }
      } catch {
        return res.status(400).json({ message: 'Invalid endpoint URL format' });
      }
    }

    const filter = scope === 'platform' ? { scope: 'platform', userId: null } : { scope: 'user', userId: req.user.id };
    let doc = await AIProviderConfig.findOne(filter);
    if (!doc) {
      doc = new AIProviderConfig({ ...filter });
    }

    doc.provider = provider;
    doc.model = model;
    doc.endpointUrl = endpointUrl;
    if (typeof body.isEnabled === 'boolean') doc.isEnabled = body.isEnabled;
    if (scope === 'platform') {
      if (body.dailyLimitPerUser !== undefined) {
        doc.dailyLimitPerUser = Math.min(500, Math.max(1, Number(body.dailyLimitPerUser) || 40));
      }
      if (typeof body.allowUserProvidedKeys === 'boolean') {
        doc.allowUserProvidedKeys = body.allowUserProvidedKeys;
      }
    }

    if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      const incomingKey = body.apiKey.trim();
      if (isPlaceholderKey(incomingKey)) {
        return res.status(400).json({ message: 'Placeholder or invalid key values cannot be stored.' });
      }
      doc.encryptedApiKey = encryptSecret(incomingKey);
      doc.maskedKey = maskSecret(incomingKey);
      doc.validationStatus = 'unvalidated';
    }

    doc.updatedBy = req.user.id;
    await doc.save();

    if (scope === 'platform') {
      await recordAuditLog({
        actorId: req.user.id,
        actorRole: req.user.governanceRole || req.user.role,
        action: 'ai_platform_config_updated',
        category: 'ai',
        targetType: 'ai_provider_config',
        targetId: String(doc._id),
        targetLabel: `${doc.provider}:${doc.model}`,
        metadata: {
          provider: doc.provider,
          model: doc.model,
          isEnabled: doc.isEnabled,
          dailyLimitPerUser: doc.dailyLimitPerUser,
          allowUserProvidedKeys: doc.allowUserProvidedKeys,
          keyUpdated: Boolean(typeof body.apiKey === 'string' && body.apiKey.trim()),
        },
        req,
      });
    }

    res.json({
      saved: true,
      config: {
        scope: doc.scope,
        provider: doc.provider,
        model: doc.model,
        maskedKey: doc.maskedKey,
        hasKey: Boolean(doc.encryptedApiKey),
        isEnabled: doc.isEnabled,
        dailyLimitPerUser: doc.dailyLimitPerUser,
        allowUserProvidedKeys: doc.allowUserProvidedKeys,
        validationStatus: doc.validationStatus,
      },
    });
  } catch (err) {
    res.status(500).json({ message: sanitizeProviderErrorMessage(err) });
  }
});

// POST /api/ai-assistant/config/validate - Test candidate or stored key safely without leaking raw secret
router.post('/config/validate', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const scope = body.scope === 'platform' ? 'platform' : 'user';
    if (scope === 'platform' && !hasPermission(req.user, 'manage_ai_config')) {
      return res.status(403).json({ message: 'Permission manage_ai_config required to validate platform AI credentials.' });
    }

    let apiKeyToCheck = typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : '';
    let provider = body.provider || 'gemini';
    let model = body.model || 'gemini-2.5-flash';
    let endpointUrl = body.endpointUrl || '';

    if (!apiKeyToCheck) {
      const eff = await resolveEffectiveProviderConfig(scope === 'platform' ? null : req.user.id);
      if (!eff.configured) {
        return res.status(400).json({ valid: false, message: 'No configured API key found to validate.' });
      }
      apiKeyToCheck = eff.apiKey;
      provider = eff.provider;
      model = eff.model;
      endpointUrl = eff.endpointUrl;
    }

    const result = await validateProviderKey({ provider, apiKey: apiKeyToCheck, model, endpointUrl });

    const filter = scope === 'platform' ? { scope: 'platform', userId: null } : { scope: 'user', userId: req.user.id };
    await AIProviderConfig.findOneAndUpdate(filter, {
      $set: {
        lastValidatedAt: new Date(),
        validationStatus: result.valid ? 'valid' : 'invalid',
      },
    }).catch(() => {});

    if (scope === 'platform') {
      await recordAuditLog({
        actorId: req.user.id,
        actorRole: req.user.governanceRole || req.user.role,
        action: 'ai_platform_key_validated',
        category: 'ai',
        targetType: 'ai_provider_config',
        targetId: 'platform',
        targetLabel: `${provider}:${model}`,
        metadata: { valid: Boolean(result.valid) },
        outcome: result.valid ? 'success' : 'error',
        req,
      });
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ valid: false, message: sanitizeProviderErrorMessage(err) });
  }
});

// DELETE /api/ai-assistant/config - Remove personal stored key (or admin removes platform DB key override)
router.delete('/config', authMiddleware, async (req, res) => {
  try {
    const scope = req.query.scope === 'platform' ? 'platform' : 'user';
    if (scope === 'platform' && !hasPermission(req.user, 'manage_ai_config')) {
      return res.status(403).json({ message: 'Permission manage_ai_config required.' });
    }
    const filter = scope === 'platform' ? { scope: 'platform', userId: null } : { scope: 'user', userId: req.user.id };
    await AIProviderConfig.deleteOne(filter);
    if (scope === 'platform') {
      await recordAuditLog({
        actorId: req.user.id,
        actorRole: req.user.governanceRole || req.user.role,
        action: 'ai_platform_config_deleted',
        category: 'ai',
        targetType: 'ai_provider_config',
        targetId: 'platform',
        targetLabel: 'Platform AI Key Vault',
        metadata: { deleted: true },
        req,
      });
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to remove AI configuration' });
  }
});

// ---------------------------------------------------------------------------
// 3. USAGE METRICS & ADMIN USAGE TELEMETRY
// ---------------------------------------------------------------------------

router.get('/usage', authMiddleware, async (req, res) => {
  try {
    const cfg = await resolveEffectiveProviderConfig(req.user.id);
    const usage = await getUserUsageSummary(req.user.id, cfg.dailyLimitPerUser);
    res.json(usage);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load AI usage metrics' });
  }
});

router.get('/admin/usage', authMiddleware, requirePermission('view_ai_admin'), async (req, res) => {
  try {
    const overview = await getAdminUsageOverview();
    res.json(overview);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load admin AI telemetry' });
  }
});

// ---------------------------------------------------------------------------
// 4. DOCUMENT & PDF INTELLIGENCE (PRIVATE, MAGIC-BYTE VALIDATED)
// ---------------------------------------------------------------------------

router.get('/documents', authMiddleware, async (req, res) => {
  try {
    const docs = await AIDocument.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .select('-extractedText')
      .limit(30)
      .lean();
    res.json({ documents: docs });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load AI documents' });
  }
});

router.post('/documents/upload', authMiddleware, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ message: err.message });
    try {
      const subjectId = mongoose.Types.ObjectId.isValid(req.body?.subjectId) ? req.body.subjectId : null;
      const doc = await processUploadedAIDocument({ userId: req.user.id, file: req.file, subjectId });

      notificationService.sendNotification({
        userId: req.user.id,
        type: 'ai_document_analysis',
        relatedContentId: doc._id,
        dedupKey: `ai_doc_ready_${doc._id}`,
        title: doc.extractionStatus === 'completed' ? 'Document Ready for AI Study' : 'Document Extraction Failed',
        message:
          doc.extractionStatus === 'completed'
            ? `"${doc.originalName}" extracted (${doc.pageCount || 1} page(s)) and ready for summarization or Q&A.`
            : `"${doc.originalName}": ${doc.extractionError}`,
        actionUrl: '/ai',
      }).catch(() => {});

      res.status(201).json({
        document: {
          _id: doc._id,
          originalName: doc.originalName,
          mimeType: doc.mimeType,
          size: doc.size,
          extractionStatus: doc.extractionStatus,
          extractionError: doc.extractionError,
          pageCount: doc.pageCount,
          charCount: doc.charCount,
          createdAt: doc.createdAt,
        },
      });
    } catch (e) {
      safeUnlink(req.file?.path);
      res.status(e.statusCode || 500).json({ message: e.message || 'Document upload failed' });
    }
  });
});

router.post('/documents/:id/analyze', authMiddleware, async (req, res) => {
  const startedAt = Date.now();
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid document ID' });
    }

    const doc = await AIDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Document not found' });
    if (String(doc.userId) !== req.user.id) {
      return res.status(403).json({ message: 'Forbidden: you do not own this document' });
    }

    if (doc.extractionStatus !== 'completed' || !doc.extractedText) {
      return res.status(400).json({
        message: doc.extractionError || 'This document does not have extractable text and cannot be analyzed.',
        extractionStatus: doc.extractionStatus,
      });
    }

    const mode = ['summary', 'concepts', 'quiz', 'flashcards', 'qa'].includes(req.body?.mode)
      ? req.body.mode
      : 'summary';
    const question = String(req.body?.question || '').trim();

    const cfg = await resolveEffectiveProviderConfig(req.user.id);
    await checkUsageLimits(req.user.id, 'document_analysis', cfg.dailyLimitPerUser);

    if (!cfg.configured) {
      await recordUsage({ userId: req.user.id, feature: 'document_analysis', status: 'unavailable', keySource: 'none' });
      return res.status(503).json({
        message: 'AI document analysis is unavailable because no AI provider API key is configured.',
        unavailable: true,
      });
    }

    const docExcerpt = wrapUntrusted(doc.originalName, doc.extractedText.slice(0, 12000));
    let prompt = '';
    if (mode === 'quiz') {
      prompt = `Generate 5 multiple-choice study questions based strictly on this document. Return ONLY valid JSON: { "title": "${doc.originalName} Quiz", "questions": [{ "question": "...", "options": ["A","B","C","D"], "correctIndex": 0, "explanation": "..." }] }.\n${docExcerpt}`;
    } else if (mode === 'flashcards') {
      prompt = `Extract 6 active-recall flashcards strictly from this document. Return ONLY valid JSON: { "deckTitle": "${doc.originalName} Flashcards", "cards": [{ "front": "...", "back": "...", "hint": "..." }] }.\n${docExcerpt}`;
    } else if (mode === 'qa') {
      if (!question) return res.status(400).json({ message: 'Question is required for Q&A mode.' });
      prompt = `Answer the student question using ONLY facts present in the document below. If the answer is not in the document, state clearly that the document does not specify it.\nQuestion: ${question}\n${docExcerpt}`;
    } else if (mode === 'concepts') {
      prompt = `Extract key concepts, definitions, formulas, and a compact study glossary strictly from this document:\n${docExcerpt}`;
    } else {
      prompt = `Provide a clear, structured summary (Overview, Key Takeaways, Important Terms) strictly grounded in this document:\n${docExcerpt}`;
    }

    const completion = await generateCompletion({
      provider: cfg.provider,
      model: cfg.model,
      apiKey: cfg.apiKey,
      endpointUrl: cfg.endpointUrl,
      systemInstruction: BASE_SAFETY_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    });

    await recordUsage({
      userId: req.user.id,
      provider: completion.provider,
      model: completion.model,
      feature: 'document_analysis',
      keySource: cfg.keySource,
      status: 'success',
      tokenSource: completion.tokenSource,
      promptTokens: completion.promptTokens,
      completionTokens: completion.completionTokens,
      totalTokens: completion.totalTokens,
      latencyMs: Date.now() - startedAt,
    });

    const structured = mode === 'quiz' || mode === 'flashcards' ? extractJsonSafely(completion.text) : null;
    if (mode === 'summary') {
      doc.lastSummary = completion.text;
    }
    doc.lastAnalyzedAt = new Date();
    await doc.save();

    res.json({
      mode,
      isAIGenerated: true,
      documentId: doc._id,
      documentName: doc.originalName,
      content: completion.text,
      structuredOutput: structured,
      proposedActions: buildActionProposalsFromStructuredOutput(
        mode === 'flashcards' ? 'flashcard_generator' : 'pdf_summarizer',
        structured,
        mode === 'summary' || mode === 'concepts' ? completion.text : '',
        { title: `${doc.originalName} (${mode})` }
      ),
      providerInfo: {
        provider: completion.provider,
        model: completion.model,
        tokenSource: completion.tokenSource,
        promptTokens: completion.promptTokens,
        completionTokens: completion.completionTokens,
      },
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: sanitizeProviderErrorMessage(err), unavailable: err.statusCode === 503 });
  }
});

router.delete('/documents/:id', authMiddleware, async (req, res) => {
  try {
    const doc = await AIDocument.findOne({ _id: req.params.id, userId: req.user.id });
    if (!doc) return res.status(404).json({ message: 'Document not found' });

    const up = await UploadedDocument.findOne({ _id: doc.uploadedDocId, ownerId: req.user.id });
    if (up) {
      safeUnlink(path.resolve(aiDocsDir, path.basename(up.storageKey)));
      await UploadedDocument.deleteOne({ _id: up._id });
    }
    await AIDocument.deleteOne({ _id: doc._id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete document' });
  }
});

// ---------------------------------------------------------------------------
// 5. UNIFIED STUDENT AI TOOLS WORKBENCH
// ---------------------------------------------------------------------------

router.post('/tools/run', authMiddleware, async (req, res) => {
  const startedAt = Date.now();
  try {
    const { toolId = 'topic_explainer', input = {}, allowContext = false, contextModule = 'general', contextRef = {} } = req.body || {};
    const validTool = AI_TOOLS_CATALOG.find((t) => t.id === toolId);
    if (!validTool) {
      return res.status(400).json({ message: 'Unknown AI tool ID' });
    }

    const cfg = await resolveEffectiveProviderConfig(req.user.id);
    await checkUsageLimits(req.user.id, toolId, cfg.dailyLimitPerUser);

    if (!cfg.configured) {
      await recordUsage({ userId: req.user.id, feature: toolId, status: 'unavailable', keySource: 'none' });
      return res.status(503).json({
        message: 'AI assistant is unavailable because no AI provider API key is configured.',
        unavailable: true,
      });
    }

    const context = await resolveAuthorizedContext({
      userId: req.user.id,
      allowContext: Boolean(allowContext),
      contextModule,
      contextRef,
    });

    const built = buildToolPrompt({ toolId, input, contextBlock: context.text });
    const completion = await generateCompletion({
      provider: cfg.provider,
      model: cfg.model,
      apiKey: cfg.apiKey,
      endpointUrl: cfg.endpointUrl,
      systemInstruction: BASE_SAFETY_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: built.prompt }],
    });

    await recordUsage({
      userId: req.user.id,
      provider: completion.provider,
      model: completion.model,
      feature: toolId,
      keySource: cfg.keySource,
      status: 'success',
      tokenSource: completion.tokenSource,
      promptTokens: completion.promptTokens,
      completionTokens: completion.completionTokens,
      totalTokens: completion.totalTokens,
      latencyMs: Date.now() - startedAt,
    });

    const structured = built.expectJson ? extractJsonSafely(completion.text) : null;
    const proposedActions = buildActionProposalsFromStructuredOutput(toolId, structured, completion.text, input);

    res.json({
      tool: validTool,
      isAIGenerated: true,
      content: completion.text,
      structuredOutput: structured,
      proposedActions,
      contextUsed: context.included ? context.summary : null,
      providerInfo: {
        provider: completion.provider,
        model: completion.model,
        tokenSource: completion.tokenSource,
        promptTokens: completion.promptTokens,
        completionTokens: completion.completionTokens,
      },
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: sanitizeProviderErrorMessage(err), unavailable: err.statusCode === 503 });
  }
});

// ---------------------------------------------------------------------------
// 6. CONVERSATION MANAGEMENT & FOLLOW-UP ASSISTANT MESSAGES
// ---------------------------------------------------------------------------

router.get('/conversations', authMiddleware, async (req, res) => {
  try {
    const { search = '', archived = 'false' } = req.query;
    const filter = {
      userId: req.user.id,
      isArchived: archived === 'true',
    };
    if (search && String(search).trim()) {
      const rx = buildSafeRegex(String(search).trim().slice(0, 80), 'i');
      filter.$or = [{ title: { $regex: rx } }, { contextModule: { $regex: rx } }];
    }

    const conversations = await AIConversation.find(filter)
      .sort({ lastMessageAt: -1 })
      .select('title contextModule contextRef allowContext isArchived lastMessageAt createdAt messages')
      .limit(50)
      .lean();

    res.json({
      conversations: conversations.map((c) => ({
        ...c,
        messageCount: (c.messages || []).length,
        lastSnippet: (c.messages || []).slice(-1)[0]?.content?.slice(0, 140) || '',
        messages: undefined,
      })),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load AI conversations' });
  }
});

router.post('/conversations', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const contextModule = ['general', 'learning', 'resources', 'opportunities', 'events', 'classroom', 'community', 'documents'].includes(body.contextModule)
      ? body.contextModule
      : 'general';

    const conv = await AIConversation.create({
      userId: req.user.id,
      title: String(body.title || 'New Study Assistant Chat').trim().slice(0, 180) || 'New Study Assistant Chat',
      contextModule,
      contextRef: body.contextRef || {},
      allowContext: Boolean(body.allowContext),
      messages: [],
      lastMessageAt: new Date(),
    });

    res.status(201).json({ conversation: conv });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create conversation' });
  }
});

router.get('/conversations/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }
    const conv = await AIConversation.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!conv) return res.status(404).json({ message: 'Conversation not found' });
    res.json({ conversation: conv });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load conversation' });
  }
});

router.patch('/conversations/:id', authMiddleware, async (req, res) => {
  try {
    const conv = await AIConversation.findOne({ _id: req.params.id, userId: req.user.id });
    if (!conv) return res.status(404).json({ message: 'Conversation not found' });

    const body = req.body || {};
    if (typeof body.title === 'string' && body.title.trim()) conv.title = body.title.trim().slice(0, 180);
    if (typeof body.isArchived === 'boolean') conv.isArchived = body.isArchived;
    if (typeof body.allowContext === 'boolean') conv.allowContext = body.allowContext;
    if (body.contextModule) conv.contextModule = body.contextModule;
    if (body.contextRef) conv.contextRef = body.contextRef;

    await conv.save();
    res.json({ conversation: conv });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update conversation' });
  }
});

router.delete('/conversations/:id', authMiddleware, async (req, res) => {
  try {
    const deleted = await AIConversation.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!deleted) return res.status(404).json({ message: 'Conversation not found' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete conversation' });
  }
});

// POST /api/ai-assistant/conversations/:id/messages - Send message + history + optional authorized context
router.post('/conversations/:id/messages', authMiddleware, async (req, res) => {
  const startedAt = Date.now();
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }
    const conv = await AIConversation.findOne({ _id: req.params.id, userId: req.user.id });
    if (!conv) return res.status(404).json({ message: 'Conversation not found' });

    const messageText = String(req.body?.message || '').trim();
    if (!messageText) return res.status(400).json({ message: 'Message cannot be empty.' });

    const allowContext = req.body?.allowContext !== undefined ? Boolean(req.body.allowContext) : conv.allowContext;
    const contextModule = req.body?.contextModule || conv.contextModule;
    const contextRef = req.body?.contextRef || conv.contextRef;

    conv.allowContext = allowContext;
    conv.contextModule = contextModule;
    conv.contextRef = contextRef;

    const cfg = await resolveEffectiveProviderConfig(req.user.id);
    await checkUsageLimits(req.user.id, 'assistant_chat', cfg.dailyLimitPerUser);

    if (!cfg.configured) {
      await recordUsage({ userId: req.user.id, feature: 'assistant_chat', status: 'unavailable', keySource: 'none' });
      return res.status(503).json({
        message: 'StudentHub AI cannot respond yet because no AI provider API key is configured.',
        unavailable: true,
      });
    }

    const context = await resolveAuthorizedContext({
      userId: req.user.id,
      allowContext,
      contextModule,
      contextRef,
    });

    const historyWindow = (conv.messages || []).slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const augmentedUserPrompt = context.included
      ? `${messageText}\n\n${wrapUntrusted(`authorized_${contextModule}_context`, context.text)}`
      : messageText;

    const completion = await generateCompletion({
      provider: cfg.provider,
      model: cfg.model,
      apiKey: cfg.apiKey,
      endpointUrl: cfg.endpointUrl,
      systemInstruction: `${BASE_SAFETY_SYSTEM_PROMPT}\nIf the user asks to create a study task, learning goal, academic deadline, reminder, or save study notes, provide a helpful answer and end with an optional JSON block wrapped in <ACTION_PROPOSAL>...</ACTION_PROPOSAL> containing { "actionType": "create_study_task|save_workspace_note|add_learning_goal|add_academic_task|add_calendar_reminder", "title": "...", "description": "...", "payload": { ... } } so the user can review and confirm it.`,
      messages: [...historyWindow, { role: 'user', content: augmentedUserPrompt }],
    });

    let displayReply = completion.text;
    const proposedActions = [];
    const proposalMatch = displayReply.match(/<ACTION_PROPOSAL>([\s\S]*?)<\/ACTION_PROPOSAL>/i);
    if (proposalMatch) {
      displayReply = displayReply.replace(proposalMatch[0], '').trim();
      const parsedAction = extractJsonSafely(proposalMatch[1]);
      if (
        parsedAction &&
        [
          'create_study_task',
          'save_workspace_note',
          'create_flashcards',
          'add_learning_goal',
          'add_academic_task',
          'add_calendar_reminder',
          'draft_application_note',
        ].includes(parsedAction.actionType)
      ) {
        proposedActions.push({
          actionType: parsedAction.actionType,
          title: String(parsedAction.title || 'Proposed Action').slice(0, 180),
          description: String(parsedAction.description || 'Review carefully before confirming.').slice(0, 500),
          payload: parsedAction.payload || {},
          status: 'pending_confirmation',
        });
      }
    }

    conv.messages.push({
      role: 'user',
      content: messageText,
      isAIGenerated: false,
      contextSummary: context.included ? context.summary : '',
    });

    conv.messages.push({
      role: 'assistant',
      content: displayReply,
      isAIGenerated: true,
      proposedActions,
      contextSummary: context.included ? context.summary : '',
      providerInfo: {
        provider: completion.provider,
        model: completion.model,
        tokenSource: completion.tokenSource,
        promptTokens: completion.promptTokens,
        completionTokens: completion.completionTokens,
      },
    });

    if (conv.title === 'New Study Assistant Chat' && conv.messages.length <= 2) {
      conv.title = messageText.slice(0, 64);
    }
    conv.lastMessageAt = new Date();
    await conv.save();

    await recordUsage({
      userId: req.user.id,
      provider: completion.provider,
      model: completion.model,
      feature: 'assistant_chat',
      keySource: cfg.keySource,
      status: 'success',
      tokenSource: completion.tokenSource,
      promptTokens: completion.promptTokens,
      completionTokens: completion.completionTokens,
      totalTokens: completion.totalTokens,
      latencyMs: Date.now() - startedAt,
    });

    res.json({
      conversation: conv,
      reply: conv.messages[conv.messages.length - 1],
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: sanitizeProviderErrorMessage(err), unavailable: err.statusCode === 503 });
  }
});

// ---------------------------------------------------------------------------
// 7. CONFIRMED PLATFORM ACTIONS (EXPLICIT USER CONFIRMATION REQUIRED)
// ---------------------------------------------------------------------------

// POST /api/ai-assistant/actions/execute-draft - Execute a reviewed proposal from Tools Workbench
router.post('/actions/execute-draft', authMiddleware, async (req, res) => {
  try {
    const { actionType, title, payload } = req.body || {};
    if (!actionType) return res.status(400).json({ message: 'actionType is required' });

    const result = await executeConfirmedAction({
      userId: req.user.id,
      action: { actionType, title, payload },
    });
    res.status(201).json({ executed: true, result });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to execute confirmed action' });
  }
});

router.post('/actions/:conversationId/:actionId/confirm', authMiddleware, async (req, res) => {
  try {
    const conv = await AIConversation.findOne({ _id: req.params.conversationId, userId: req.user.id });
    if (!conv) return res.status(404).json({ message: 'Conversation not found' });

    let targetAction = null;
    for (const msg of conv.messages) {
      const found = (msg.proposedActions || []).id(req.params.actionId);
      if (found) {
        targetAction = found;
        break;
      }
    }
    if (!targetAction) return res.status(404).json({ message: 'Proposed action not found' });
    if (targetAction.status === 'confirmed') {
      return res.json({ executed: true, alreadyConfirmed: true, result: targetAction.resultRef });
    }

    if (req.body?.payloadOverride) {
      targetAction.payload = { ...targetAction.payload, ...req.body.payloadOverride };
    }

    try {
      const result = await executeConfirmedAction({ userId: req.user.id, action: targetAction });
      targetAction.status = 'confirmed';
      targetAction.executedAt = new Date();
      targetAction.resultRef = result;
      await conv.save();
      res.json({ executed: true, result, conversation: conv });
    } catch (execErr) {
      targetAction.status = 'failed';
      targetAction.errorMessage = execErr.message;
      await conv.save();
      res.status(400).json({ message: execErr.message, conversation: conv });
    }
  } catch (err) {
    res.status(500).json({ message: 'Failed to confirm AI action' });
  }
});

router.post('/actions/:conversationId/:actionId/dismiss', authMiddleware, async (req, res) => {
  try {
    const conv = await AIConversation.findOne({ _id: req.params.conversationId, userId: req.user.id });
    if (!conv) return res.status(404).json({ message: 'Conversation not found' });

    for (const msg of conv.messages) {
      const found = (msg.proposedActions || []).id(req.params.actionId);
      if (found) {
        found.status = 'dismissed';
        await conv.save();
        return res.json({ dismissed: true, conversation: conv });
      }
    }
    res.status(404).json({ message: 'Proposed action not found' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to dismiss AI action' });
  }
});

module.exports = router;
