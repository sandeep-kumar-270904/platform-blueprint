const express = require('express');
const router = express.Router();
const Syllabus = require('../models/Syllabus');
const SyllabusProgress = require('../models/SyllabusProgress');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roleAuth');

router.get('/', async (req, res) => {
  try {
    const syllabuses = await Syllabus.find().lean();
    res.json(syllabuses);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/', auth, requireRole(['admin']), async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const topics = Array.isArray(req.body?.topics) ? req.body.topics : [];
    if (!name) {
      return res.status(400).json({ message: 'Syllabus name is required' });
    }
    const syllabus = new Syllabus({ name, topics });
    await syllabus.save();
    res.status(201).json(syllabus);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/progress', auth, async (req, res) => {
  try {
    const progress = await SyllabusProgress.find({ userId: req.user.id }).populate('subjectId');
    res.json(progress);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
