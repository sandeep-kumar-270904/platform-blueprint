const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/auth');
const OADefinition = require('../models/OADefinition');
const OAAttempt = require('../models/OAAttempt');
const AptitudeQuestion = require('../models/AptitudeQuestion');
require('../models/DSAProblem');
const { getExecutionCapability } = require('../services/codeExecutionService');

function sanitizeAptitudeQuestion(q) {
  if (!q) return q;
  const obj = typeof q.toObject === 'function' ? q.toObject() : { ...q };
  delete obj.correctAnswer;
  delete obj.explanation;
  return obj;
}

function sanitizeCodingQuestion(q) {
  if (!q) return q;
  const obj = typeof q.toObject === 'function' ? q.toObject() : { ...q };
  if (Array.isArray(obj.testCases)) {
    obj.testCases = obj.testCases.filter((tc) => !tc.isHidden);
  }
  return obj;
}

function sanitizeAttemptForInProgress(attemptData) {
  if (!attemptData || !Array.isArray(attemptData.sections)) return attemptData;
  attemptData.sections = attemptData.sections.map((sec) => {
    if (sec.type === 'Aptitude' && Array.isArray(sec.aptitudeResponses)) {
      sec.aptitudeResponses = sec.aptitudeResponses.map((r) => ({
        ...r,
        isCorrect: undefined,
        question: sanitizeAptitudeQuestion(r.question)
      }));
    } else if ((sec.type === 'Coding' || sec.type === 'Debugging') && Array.isArray(sec.codingResponses)) {
      sec.codingResponses = sec.codingResponses.map((r) => ({
        ...r,
        question: sanitizeCodingQuestion(r.question)
      }));
    }
    return sec;
  });
  return attemptData;
}

// Get OA execution capability status
router.get('/capability', authMiddleware, (req, res) => {
  res.json(getExecutionCapability());
});

// Get OA Definition for a company (without exposing answer keys or hidden test cases)
router.get('/company/:companyId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.companyId)) {
      return res.status(400).json({ message: 'Invalid company ID' });
    }
    const definition = await OADefinition.findOne({ company: req.params.companyId }).populate('sections.questions');
    if (!definition) return res.status(404).json({ message: 'OA not found for this company' });

    const defObj = definition.toObject();
    if (Array.isArray(defObj.sections)) {
      defObj.sections = defObj.sections.map((sec) => ({
        ...sec,
        questions: Array.isArray(sec.questions) ? sec.questions.map(sanitizeCodingQuestion) : []
      }));
    }
    defObj.executionCapability = getExecutionCapability();
    res.json(defObj);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Start an OA Simulation
router.post('/start/:definitionId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.definitionId)) {
      return res.status(400).json({ message: 'Invalid OA definition ID' });
    }

    const definition = await OADefinition.findById(req.params.definitionId).populate('sections.questions');
    if (!definition) return res.status(404).json({ message: 'OA Definition not found' });

    const existing = await OAAttempt.findOne({
      user: req.user.id,
      oaDefinition: definition._id,
      status: 'In Progress'
    });

    if (existing) {
      if (existing.expiresAt > new Date()) {
        const existingData = sanitizeAttemptForInProgress(existing.toObject());
        existingData.serverTime = new Date();
        existingData.executionCapability = getExecutionCapability();
        return res.json(existingData);
      } else {
        existing.status = 'Abandoned';
        await existing.save();
      }
    }

    const generatedSections = [];

    for (const section of definition.sections) {
      const codingResponses = [];
      const aptitudeResponses = [];

      if (section.type === 'Coding' || section.type === 'Debugging') {
        for (const q of section.questions) {
          codingResponses.push({
            question: q._id,
            code: '',
            language: 'javascript',
            testCasesPassed: 0,
            totalTestCases: Array.isArray(q.testCases) ? q.testCases.length : 0,
            score: 0
          });
        }
      } else if (section.type === 'Aptitude') {
        for (const rule of section.aptitudeRules) {
          const match = { category: rule.category };
          if (rule.topic) match.topic = rule.topic;

          const questions = await AptitudeQuestion.aggregate([
            { $match: match },
            { $sample: { size: rule.count } }
          ]);

          questions.forEach((q) => {
            aptitudeResponses.push({
              question: q._id,
              selectedAnswer: null,
              isCorrect: false
            });
          });
        }
      }

      generatedSections.push({
        title: section.title,
        type: section.type,
        codingResponses,
        aptitudeResponses
      });
    }

    const expiresAt = new Date(Date.now() + definition.totalDurationMinutes * 60000);
    const definitionSnapshot = JSON.parse(JSON.stringify(definition.toObject()));

    const attempt = new OAAttempt({
      user: req.user.id,
      oaDefinition: definition._id,
      oaDefinitionSnapshot: definitionSnapshot,
      expiresAt,
      sections: generatedSections,
      currentActiveSectionIndex: 0
    });

    await attempt.save();

    const attemptData = sanitizeAttemptForInProgress(attempt.toObject());
    attemptData.serverTime = new Date();
    attemptData.executionCapability = getExecutionCapability();
    res.status(201).json(attemptData);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Sync Progress (Save code or answers mid-test)
router.post('/sync/:attemptId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.attemptId)) {
      return res.status(400).json({ message: 'Invalid attempt ID' });
    }

    const { sectionIndex, questionId, code, language, selectedAnswer, tabSwitches, requestSectionAdvance } = req.body;

    const attempt = await OAAttempt.findOne({ _id: req.params.attemptId, user: req.user.id });
    if (!attempt) return res.status(404).json({ message: 'Attempt not found' });

    if (attempt.expiresAt < new Date() && attempt.status === 'In Progress') {
      return res.status(403).json({ message: 'Time expired. Please submit.' });
    }

    if (attempt.status !== 'In Progress') {
      return res.status(400).json({ message: 'Attempt is not in progress' });
    }

    // Tab switches can only monotonically increase
    if (Number.isInteger(tabSwitches) && tabSwitches > (attempt.tabSwitches || 0)) {
      attempt.tabSwitches = tabSwitches;
    }

    if (!Number.isInteger(sectionIndex) || sectionIndex < 0 || sectionIndex >= attempt.sections.length) {
      return res.status(400).json({ message: 'Invalid section index' });
    }

    if (attempt.oaDefinitionSnapshot?.preventSectionNavigation && sectionIndex !== attempt.currentActiveSectionIndex) {
      return res.status(403).json({ message: 'Cannot modify a locked section' });
    }

    if (requestSectionAdvance && attempt.oaDefinitionSnapshot?.preventSectionNavigation) {
      if (attempt.currentActiveSectionIndex < attempt.sections.length - 1) {
        attempt.currentActiveSectionIndex++;
      }
    }

    const section = attempt.sections[sectionIndex];
    if (section.type === 'Coding' || section.type === 'Debugging') {
      const resp = section.codingResponses.find((r) => r.question.toString() === questionId);
      if (resp) {
        if (typeof code === 'string') resp.code = code.slice(0, 50000);
        if (typeof language === 'string') resp.language = language.slice(0, 32);
      }
    } else if (section.type === 'Aptitude') {
      const resp = section.aptitudeResponses.find((r) => r.question.toString() === questionId);
      if (resp && (selectedAnswer === null || Number.isInteger(selectedAnswer))) {
        resp.selectedAnswer = selectedAnswer;
      }
    }

    await attempt.save();
    res.json({ success: true, currentActiveSectionIndex: attempt.currentActiveSectionIndex, serverTime: new Date() });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Submit OA
router.post('/submit/:attemptId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.attemptId)) {
      return res.status(400).json({ message: 'Invalid attempt ID' });
    }

    const attempt = await OAAttempt.findOne({ _id: req.params.attemptId, user: req.user.id })
      .populate('sections.codingResponses.question')
      .populate('sections.aptitudeResponses.question');

    if (!attempt) return res.status(404).json({ message: 'Attempt not found' });
    if (attempt.status === 'Completed') return res.json({ resultId: attempt._id });
    if (attempt.status !== 'In Progress') {
      return res.status(400).json({ message: `Cannot submit attempt in status: ${attempt.status}` });
    }

    const now = new Date();
    const graceMs = 60 * 1000; // 1 minute auto-submit grace window
    const isPastGrace = attempt.expiresAt && now.getTime() > attempt.expiresAt.getTime() + graceMs;

    attempt.endTime = isPastGrace ? attempt.expiresAt : now;
    attempt.status = 'Completed';

    const durationMs = Math.max(0, attempt.endTime.getTime() - attempt.startTime.getTime());
    attempt.timeSpentSeconds = Math.floor(durationMs / 1000);

    let overallScore = 0;
    let maxScore = 0;
    let hasUnscoredCoding = false;
    const capability = getExecutionCapability();

    for (const section of attempt.sections) {
      if (section.type === 'Coding' || section.type === 'Debugging') {
        hasUnscoredCoding = true;
        // Unsafe vm execution is disabled; do NOT fabricate scores or fallback test cases.
        for (const r of section.codingResponses) {
          const validTestCases = Array.isArray(r.question?.testCases) ? r.question.testCases : [];
          r.totalTestCases = validTestCases.length;
          r.testCasesPassed = 0;
          r.score = 0;
        }
      } else if (section.type === 'Aptitude') {
        for (const r of section.aptitudeResponses) {
          maxScore += 1;
          if (r.selectedAnswer !== null && r.selectedAnswer !== undefined && r.question) {
            r.isCorrect = r.selectedAnswer === r.question.correctAnswer;
            if (r.isCorrect) overallScore += 1;
          } else {
            r.isCorrect = false;
          }
        }
      }
    }

    attempt.overallScore = Math.round(overallScore);
    attempt.maxScore = maxScore;

    await attempt.save();
    res.json({
      resultId: attempt._id,
      codingExecutionAvailable: capability.available,
      codingEvaluationNotice: hasUnscoredCoding && !capability.available ? capability.reason : null
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get detailed results (strictly omits answer keys & explanations while attempt is still In Progress)
router.get('/results/:attemptId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.attemptId)) {
      return res.status(400).json({ message: 'Invalid attempt ID' });
    }

    const attempt = await OAAttempt.findOne({ _id: req.params.attemptId, user: req.user.id })
      .populate('oaDefinition')
      .populate('sections.codingResponses.question')
      .populate('sections.aptitudeResponses.question');

    if (!attempt) return res.status(404).json({ message: 'Attempt not found' });

    let attemptData = attempt.toObject();
    if (attempt.status !== 'Completed') {
      attemptData = sanitizeAttemptForInProgress(attemptData);
    }
    attemptData.serverTime = new Date();
    attemptData.executionCapability = getExecutionCapability();
    res.json(attemptData);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get user's past attempts for a company
router.get('/history/:companyId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.companyId)) {
      return res.status(400).json({ message: 'Invalid company ID' });
    }

    const definitions = await OADefinition.find({ company: req.params.companyId }).select('_id');
    const defIds = definitions.map((d) => d._id);

    const attempts = await OAAttempt.find({
      user: req.user.id,
      oaDefinition: { $in: defIds },
      status: 'Completed'
    })
      .sort({ endTime: -1 })
      .populate('oaDefinition', 'name totalDurationMinutes');

    res.json(attempts);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
