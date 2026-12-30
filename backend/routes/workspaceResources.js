const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const WorkspaceResource = require('../models/WorkspaceResource');
const LearningResource = require('../models/LearningResource');
const CommunityResource = require('../models/CommunityResource');
const { buildSafeRegex } = require('../utils/regexSafety');

function isValidHttpUrl(val) {
  if (!val) return false;
  try {
    const u = new URL(String(val).trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

// GET /api/workspace-resources/catalog - Browse existing YouTube & Community resources without duplicating DB
router.get('/catalog', authMiddleware, async (req, res) => {
  try {
    const { search = '', difficulty = '', limit = '16' } = req.query;
    const lim = Math.min(Math.max(parseInt(String(limit), 10) || 16, 1), 40);
    const filter = { status: 'ACTIVE' };
    if (difficulty && difficulty !== 'all') filter.difficulty = String(difficulty);
    if (search && String(search).trim()) {
      const rx = buildSafeRegex(String(search).trim().slice(0, 60), 'i');
      filter.$or = [{ title: { $regex: rx } }, { technology: { $regex: rx } }, { topic: { $regex: rx } }];
    }

    const [youtubeResources, communityResources] = await Promise.all([
      LearningResource.find(filter)
        .populate('submitter', 'full_name username')
        .sort({ createdAt: -1 })
        .limit(lim)
        .lean(),
      CommunityResource.find(
        search && String(search).trim()
          ? { title: { $regex: buildSafeRegex(String(search).trim().slice(0, 60), 'i') } }
          : {}
      )
        .populate('community', 'name slug')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    res.json({ youtubeResources, communityResources });
  } catch (err) {
    res.status(500).json({ message: 'Failed to browse resource catalog', error: err.message });
  }
});

// GET /api/workspace-resources - List user's personal & bookmarked library
router.get('/', authMiddleware, async (req, res) => {
  try {
    const {
      search = '',
      subjectId = '',
      resourceType = '',
      collectionName = '',
      difficulty = '',
      semester = '',
      tag = '',
      recent = 'false',
    } = req.query;

    const filter = { userId: req.user.id };
    if (subjectId && mongoose.Types.ObjectId.isValid(String(subjectId))) filter.subjectId = String(subjectId);
    if (resourceType && resourceType !== 'all') filter.resourceType = String(resourceType);
    if (collectionName && collectionName !== 'all') filter.collectionName = String(collectionName);
    if (difficulty && difficulty !== 'all') filter.difficulty = String(difficulty);
    if (semester && semester !== 'all') filter.semester = String(semester);
    if (tag && tag !== 'all') filter.tags = String(tag);
    if (recent === 'true') filter.lastViewedAt = { $ne: null };

    if (search && String(search).trim()) {
      const rx = buildSafeRegex(String(search).trim().slice(0, 80), 'i');
      filter.$or = [
        { title: { $regex: rx } },
        { description: { $regex: rx } },
        { topicName: { $regex: rx } },
        { tags: { $regex: rx } },
        { contributorName: { $regex: rx } },
      ];
    }

    const [resources, allOwned] = await Promise.all([
      WorkspaceResource.find(filter)
        .populate('subjectId', 'name code accentColor')
        .populate('learningResourceId', 'title thumbnailUrl youtubeId technology topic difficulty')
        .sort(recent === 'true' ? { lastViewedAt: -1 } : { updatedAt: -1 })
        .limit(120)
        .lean(),
      WorkspaceResource.find({ userId: req.user.id }).select('collectionName tags semester').lean(),
    ]);

    res.json({
      resources,
      collections: [...new Set(allOwned.map((r) => r.collectionName).filter(Boolean))].sort(),
      tags: [...new Set(allOwned.flatMap((r) => r.tags || []).filter(Boolean))].sort(),
      semesters: [...new Set(allOwned.map((r) => r.semester).filter(Boolean))].sort(),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load workspace resources', error: err.message });
  }
});

// POST /api/workspace-resources - Save / bookmark an existing platform resource or add a custom study material
router.post('/', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};

    if (body.learningResourceId && mongoose.Types.ObjectId.isValid(body.learningResourceId)) {
      const lr = await LearningResource.findById(body.learningResourceId).populate('submitter', 'full_name').lean();
      if (!lr) return res.status(404).json({ message: 'Learning resource not found' });

      const existing = await WorkspaceResource.findOne({
        userId: req.user.id,
        learningResourceId: lr._id,
      });
      if (existing) return res.json({ resource: existing, alreadySaved: true });

      const saved = await WorkspaceResource.create({
        userId: req.user.id,
        sourceKind: 'learning_resource',
        learningResourceId: lr._id,
        title: lr.title,
        description: lr.description || `${lr.technology} · ${lr.topic}`,
        url: `https://www.youtube.com/watch?v=${lr.youtubeId}`,
        resourceType: 'video',
        subjectId: mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null,
        topicName: lr.topic || '',
        difficulty: lr.difficulty || 'Beginner',
        contributorName: lr.submitter?.full_name || lr.channelTitle || '',
        sourceLabel: 'StudentHub YouTube Library',
        collectionName: String(body.collectionName || 'General').trim() || 'General',
        tags: lr.tags || [lr.technology].filter(Boolean),
        isBookmarked: true,
        lastViewedAt: new Date(),
      });
      return res.status(201).json({ resource: saved });
    }

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Resource title is required.' });
    if (body.url && !isValidHttpUrl(body.url)) {
      return res.status(400).json({ message: 'Resource URL must start with http:// or https://' });
    }

    const saved = await WorkspaceResource.create({
      userId: req.user.id,
      sourceKind: body.communityResourceId ? 'community_resource' : 'personal_link',
      communityResourceId: mongoose.Types.ObjectId.isValid(body.communityResourceId) ? body.communityResourceId : null,
      title,
      description: String(body.description || '').trim(),
      url: String(body.url || '').trim(),
      resourceType: ['pdf', 'notes', 'presentation', 'video', 'documentation', 'website', 'practice'].includes(body.resourceType)
        ? body.resourceType
        : 'website',
      subjectId: mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null,
      topicName: String(body.topicName || '').trim(),
      semester: String(body.semester || '').trim(),
      difficulty: ['Beginner', 'Intermediate', 'Advanced', 'Unspecified'].includes(body.difficulty)
        ? body.difficulty
        : 'Unspecified',
      contributorName: String(body.contributorName || '').trim(),
      sourceLabel: String(body.sourceLabel || 'Personal Material').trim(),
      collectionName: String(body.collectionName || 'General').trim() || 'General',
      tags: Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : [],
      isBookmarked: true,
      lastViewedAt: new Date(),
    });

    await saved.populate('subjectId', 'name code accentColor');
    res.status(201).json({ resource: saved });
  } catch (err) {
    res.status(500).json({ message: 'Failed to save resource', error: err.message });
  }
});

// PATCH /api/workspace-resources/:id - Organize collection, subject, tags
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    const resDoc = await WorkspaceResource.findOne({ _id: req.params.id, userId: req.user.id });
    if (!resDoc) return res.status(404).json({ message: 'Resource not found' });

    const body = req.body || {};
    for (const f of ['title', 'description', 'topicName', 'semester', 'collectionName', 'difficulty', 'resourceType']) {
      if (body[f] !== undefined) resDoc[f] = body[f];
    }
    if (body.subjectId !== undefined) {
      resDoc.subjectId = mongoose.Types.ObjectId.isValid(body.subjectId) ? body.subjectId : null;
    }
    if (Array.isArray(body.tags)) resDoc.tags = body.tags.filter(Boolean);
    if (typeof body.isBookmarked === 'boolean') resDoc.isBookmarked = body.isBookmarked;

    await resDoc.save();
    await resDoc.populate('subjectId', 'name code accentColor');
    res.json({ resource: resDoc });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update resource', error: err.message });
  }
});

// POST /api/workspace-resources/:id/view - Record resource access for Recently Viewed
router.post('/:id/view', authMiddleware, async (req, res) => {
  try {
    const updated = await WorkspaceResource.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: { lastViewedAt: new Date() }, $inc: { viewCount: 1 } },
      { returnDocument: 'after' }
    ).lean();
    if (!updated) return res.status(404).json({ message: 'Resource not found' });
    res.json({ resource: updated });
  } catch (err) {
    res.status(500).json({ message: 'Failed to record view', error: err.message });
  }
});

// DELETE /api/workspace-resources/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const deleted = await WorkspaceResource.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!deleted) return res.status(404).json({ message: 'Resource not found' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to remove resource', error: err.message });
  }
});

module.exports = router;
