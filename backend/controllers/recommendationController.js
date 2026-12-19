const RecommendationLetter = require('../models/RecommendationLetter');
const Resume = require('../models/Resume');
const crypto = require('crypto');
const mongoose = require('mongoose');
const geminiService = require('../services/geminiService');
const Notification = require('../models/Notification');

/**
 * Minimize resume snapshot to non-sensitive academic/professional summary fields.
 * Never exposes PII (email, phone, location), sharing passwords, or private ATS feedback.
 */
function sanitizeResumeSnapshot(resumeDocOrObj) {
  if (!resumeDocOrObj) return undefined;
  const r = typeof resumeDocOrObj.toObject === 'function' ? resumeDocOrObj.toObject() : resumeDocOrObj;

  return {
    title: r.title || 'Resume',
    fullName: r.fullName || r.personalInfo?.fullName || '',
    professionalSummary: r.professionalSummary || r.personalInfo?.professionalSummary || '',
    education: Array.isArray(r.education)
      ? r.education.map((e) => ({
          institution: e.institution || '',
          degree: e.degree || '',
          fieldOfStudy: e.fieldOfStudy || '',
          startDate: e.startDate || '',
          endDate: e.endDate || ''
        }))
      : [],
    experience: Array.isArray(r.experience)
      ? r.experience.map((exp) => ({
          company: exp.company || '',
          title: exp.title || '',
          startDate: exp.startDate || '',
          endDate: exp.endDate || '',
          isCurrent: Boolean(exp.isCurrent),
          bulletPoints: Array.isArray(exp.bulletPoints) ? exp.bulletPoints : []
        }))
      : [],
    projects: Array.isArray(r.projects)
      ? r.projects.map((p) => ({
          name: p.name || '',
          description: p.description || '',
          techStack: Array.isArray(p.techStack) ? p.techStack : []
        }))
      : [],
    skills: Array.isArray(r.skills)
      ? r.skills.map((s) => ({
          category: s.category || '',
          items: Array.isArray(s.items) ? s.items : []
        }))
      : [],
    achievements: Array.isArray(r.achievements)
      ? r.achievements.map((a) => ({
          title: a.title || '',
          description: a.description || '',
          date: a.date || ''
        }))
      : []
  };
}

exports.requestRecommendation = async (req, res) => {
  try {
    const { writerId, externalEmail, relationship, resumeId } = req.body;

    if (!relationship || typeof relationship !== 'string' || !relationship.trim()) {
      return res.status(400).json({ message: 'Relationship is required' });
    }
    if (!writerId && !externalEmail) {
      return res.status(400).json({ message: 'Either writerId or externalEmail is required' });
    }

    let resume = null;
    if (resumeId) {
      if (!mongoose.Types.ObjectId.isValid(resumeId)) {
        return res.status(400).json({ message: 'Invalid resumeId' });
      }
      resume = await Resume.findById(resumeId);
      if (!resume) {
        return res.status(404).json({ message: 'Resume not found' });
      }
      if (resume.user_id.toString() !== req.user.id) {
        return res.status(403).json({ message: 'Not authorized to attach this resume' });
      }
    } else {
      resume = await Resume.findOne({ user_id: req.user.id, isDefault: true });
    }

    let token = null;
    const status = 'requested';

    if (externalEmail && !writerId) {
      token = crypto.randomBytes(24).toString('hex');
    }

    const rec = new RecommendationLetter({
      requestedBy: req.user.id,
      writtenBy: writerId || null,
      externalEmail: writerId ? undefined : externalEmail,
      relationship: relationship.trim(),
      linkedResumeIds: resume ? [resume._id] : [],
      resumeSnapshot: sanitizeResumeSnapshot(resume),
      status,
      publicToken: token
    });

    await rec.save();

    if (writerId) {
      await Notification.create({
        userId: writerId,
        type: 'system_alert',
        relatedContentId: rec._id,
        message: 'You have received a recommendation letter request.',
        actionUrl: '/recommendations/manage'
      });
    }

    res.status(201).json(rec);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getRecommendationByToken = async (req, res) => {
  try {
    const { token } = req.params;
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ message: 'Token is required' });
    }

    const rec = await RecommendationLetter.findOne({ publicToken: token })
      .populate('requestedBy', 'full_name username');
    if (!rec) {
      return res.status(404).json({ message: 'Invalid or expired token' });
    }

    const requesterName = rec.requestedBy?.full_name || rec.requestedBy?.username || 'Student';

    res.json({
      requesterName,
      relationship: rec.relationship,
      resumeSnapshot: sanitizeResumeSnapshot(rec.resumeSnapshot),
      status: rec.status
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.draftWithAI = async (req, res) => {
  try {
    const { id } = req.params;
    const { requestNotes, token } = req.body;

    let rec;
    if (token) {
      if (typeof token !== 'string') {
        return res.status(400).json({ message: 'Invalid token' });
      }
      rec = await RecommendationLetter.findOne({ publicToken: token });
    } else {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid recommendation ID' });
      }
      rec = await RecommendationLetter.findById(id);
      if (rec && (!rec.writtenBy || rec.writtenBy.toString() !== req.user?.id)) {
        return res.status(403).json({ message: 'Not authorized' });
      }
    }

    if (!rec) return res.status(404).json({ message: 'Not found' });
    if (rec.status === 'submitted') {
      return res.status(400).json({ message: 'Recommendation already submitted' });
    }

    const draft = await geminiService.draftRecommendation(
      rec.relationship,
      sanitizeResumeSnapshot(rec.resumeSnapshot),
      typeof requestNotes === 'string' ? requestNotes : ''
    );
    res.json({ draft });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.submitRecommendation = async (req, res) => {
  try {
    const { id } = req.params;
    const token = req.params.token || req.body.token;
    const { content } = req.body;

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ message: 'Recommendation content is required' });
    }

    let rec;
    if (token) {
      if (typeof token !== 'string') {
        return res.status(400).json({ message: 'Invalid token' });
      }
      rec = await RecommendationLetter.findOne({ publicToken: token });
    } else {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid recommendation ID' });
      }
      rec = await RecommendationLetter.findById(id);
      if (rec && (!rec.writtenBy || rec.writtenBy.toString() !== req.user?.id)) {
        return res.status(403).json({ message: 'Not authorized' });
      }
    }

    if (!rec) return res.status(404).json({ message: 'Not found' });
    if (rec.status === 'submitted') return res.status(400).json({ message: 'Already submitted' });

    rec.content = content.trim();
    rec.status = 'submitted';
    if (token) rec.publicToken = null; // consume single-use token

    await rec.save();

    await Notification.create({
      userId: rec.requestedBy,
      type: 'system_alert',
      relatedContentId: rec._id,
      message: 'Your recommendation request has been completed.',
      actionUrl: '/resume/recommendations'
    });

    res.json({ message: 'Recommendation submitted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getMyRequests = async (req, res) => {
  try {
    const requests = await RecommendationLetter.find({ requestedBy: req.user.id })
      .populate('writtenBy', 'full_name username email avatar_url');
    res.json(requests);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.togglePublish = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid recommendation ID' });
    }
    const { isPublished } = req.body;
    const rec = await RecommendationLetter.findById(id);
    if (!rec) return res.status(404).json({ message: 'Not found' });
    if (rec.requestedBy.toString() !== req.user.id) return res.status(403).json({ message: 'Not authorized' });

    rec.isPublished = Boolean(isPublished);
    await rec.save();
    res.json(rec);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};
