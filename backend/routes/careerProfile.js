const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const CareerProfile = require('../models/CareerProfile');
const User = require('../models/User');
const Resume = require('../models/Resume');
const UploadedDocument = require('../models/UploadedDocument');
const AlumniProfile = require('../models/AlumniProfile');

function isValidHttpUrl(val) {
  if (!val) return true;
  try {
    const u = new URL(String(val).trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function buildCompletionChecklist(profile, user, resumesCount, resumeFilesCount) {
  const checks = [
    {
      key: 'introduction',
      label: 'Headline & professional introduction',
      completed: Boolean(profile?.headline?.trim() && profile?.introduction?.trim()),
      actionHref: '/career/profile'
    },
    {
      key: 'academics',
      label: 'Department & academic year',
      completed: Boolean((profile?.department || user?.department) && (profile?.academicYear || user?.graduation_year)),
      actionHref: '/career/profile'
    },
    {
      key: 'skills',
      label: 'Skills & technical stack',
      completed: (profile?.skills?.length || 0) + (profile?.technicalSkills?.length || 0) + (user?.skills?.length || 0) >= 3,
      actionHref: '/career/profile'
    },
    {
      key: 'projects',
      label: 'Projects or work/internship experience',
      completed: (profile?.projects?.length || 0) + (profile?.internships?.length || 0) + (profile?.workExperience?.length || 0) >= 1,
      actionHref: '/career/profile'
    },
    {
      key: 'preferences',
      label: 'Preferred roles & career interests',
      completed: (profile?.preferredRoles?.length || 0) >= 1 || Boolean(user?.careerGoal?.targetRole),
      actionHref: '/career/profile'
    },
    {
      key: 'resume',
      label: 'Resume available (uploaded file or builder version)',
      completed: resumesCount + resumeFilesCount >= 1,
      actionHref: '/career/profile#resumes'
    },
    {
      key: 'visibility',
      label: 'Profile visibility & recruiter access configured',
      completed: Boolean(profile?.visibility),
      actionHref: '/career/profile'
    }
  ];

  const missingItems = checks.filter((c) => !c.completed);
  return {
    checks,
    completedCount: checks.length - missingItems.length,
    totalChecks: checks.length,
    missingItems,
    hasResume: resumesCount + resumeFilesCount >= 1,
    visibility: profile?.visibility || 'private'
  };
}

// GET /api/career-profile/me
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const [user, existingProfile, resumes, resumeFiles] = await Promise.all([
      User.findById(req.user.id)
        .select('full_name username email university degree department graduation_year bio skills verifiedSkills careerGoal careerVisibility')
        .lean(),
      CareerProfile.findOne({ userId: req.user.id }).lean(),
      Resume.find({ user_id: req.user.id }).select('title isDefault updated_at').lean(),
      UploadedDocument.find({ ownerId: req.user.id, category: 'resume' })
        .select('originalName versionLabel isPreferred mimeType size createdAt')
        .lean()
    ]);

    if (!user) return res.status(404).json({ message: 'User not found' });

    const profile = existingProfile || {
      userId: user._id,
      headline: '',
      introduction: user.bio || '',
      department: user.department || '',
      academicYear: user.graduation_year ? String(user.graduation_year) : '',
      cgpa: null,
      backlogsCount: null,
      careerInterests: [],
      preferredRoles: user.careerGoal?.targetRole ? [user.careerGoal.targetRole] : [],
      preferredLocations: [],
      skills: (user.skills || []).map((s) => s.skillName).filter(Boolean),
      technicalSkills: [],
      projects: [],
      workExperience: [],
      internships: [],
      certifications: [],
      education: user.university ? [{ institution: user.university, degree: user.degree || '', fieldOfStudy: user.department || '' }] : [],
      achievements: [],
      portfolioUrl: '',
      githubUrl: '',
      linkedinUrl: '',
      visibility: 'private',
      recruiterAccess: {
        allowProfileView: false,
        allowResumeDownload: false,
        allowAcademicDetails: false,
        allowContact: false
      }
    };

    const completion = buildCompletionChecklist(profile, user, resumes.length, resumeFiles.length);

    res.json({
      profile,
      userSummary: {
        full_name: user.full_name,
        username: user.username,
        university: user.university,
        degree: user.degree,
        department: user.department,
        graduation_year: user.graduation_year,
        verifiedSkills: user.verifiedSkills || []
      },
      resumes,
      resumeFiles,
      completion
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load career profile', error: err.message });
  }
});

// PUT /api/career-profile/me
router.put('/me', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};

    for (const urlField of ['portfolioUrl', 'githubUrl', 'linkedinUrl']) {
      if (body[urlField] && !isValidHttpUrl(body[urlField])) {
        return res.status(400).json({ message: `${urlField} must be a valid http:// or https:// URL` });
      }
    }

    if (body.cgpa !== undefined && body.cgpa !== null && body.cgpa !== '') {
      const c = Number(body.cgpa);
      if (Number.isNaN(c) || c < 0 || c > 10) {
        return res.status(400).json({ message: 'CGPA must be between 0 and 10' });
      }
    }
    if (body.backlogsCount !== undefined && body.backlogsCount !== null && body.backlogsCount !== '') {
      const b = Number(body.backlogsCount);
      if (Number.isNaN(b) || b < 0) {
        return res.status(400).json({ message: 'Backlogs count cannot be negative' });
      }
    }

    const update = {
      userId: req.user.id,
      headline: body.headline !== undefined ? String(body.headline).trim().slice(0, 180) : undefined,
      introduction: body.introduction !== undefined ? String(body.introduction).trim().slice(0, 2000) : undefined,
      department: body.department !== undefined ? String(body.department).trim().slice(0, 120) : undefined,
      academicYear: body.academicYear !== undefined ? String(body.academicYear).trim().slice(0, 40) : undefined,
      cgpa: body.cgpa === '' ? null : body.cgpa !== undefined ? Number(body.cgpa) : undefined,
      backlogsCount: body.backlogsCount === '' ? null : body.backlogsCount !== undefined ? Number(body.backlogsCount) : undefined,
      careerInterests: Array.isArray(body.careerInterests) ? body.careerInterests.filter(Boolean) : undefined,
      preferredRoles: Array.isArray(body.preferredRoles) ? body.preferredRoles.filter(Boolean) : undefined,
      preferredLocations: Array.isArray(body.preferredLocations) ? body.preferredLocations.filter(Boolean) : undefined,
      skills: Array.isArray(body.skills) ? body.skills.filter(Boolean) : undefined,
      technicalSkills: Array.isArray(body.technicalSkills) ? body.technicalSkills.filter(Boolean) : undefined,
      projects: Array.isArray(body.projects) ? body.projects : undefined,
      workExperience: Array.isArray(body.workExperience) ? body.workExperience : undefined,
      internships: Array.isArray(body.internships) ? body.internships : undefined,
      certifications: Array.isArray(body.certifications) ? body.certifications : undefined,
      education: Array.isArray(body.education) ? body.education : undefined,
      achievements: Array.isArray(body.achievements) ? body.achievements : undefined,
      portfolioUrl: body.portfolioUrl !== undefined ? String(body.portfolioUrl).trim() : undefined,
      githubUrl: body.githubUrl !== undefined ? String(body.githubUrl).trim() : undefined,
      linkedinUrl: body.linkedinUrl !== undefined ? String(body.linkedinUrl).trim() : undefined,
      preferredResumeId: body.preferredResumeId !== undefined ? (body.preferredResumeId || null) : undefined,
      preferredResumeFileId: body.preferredResumeFileId !== undefined ? (body.preferredResumeFileId || null) : undefined,
      visibility: ['private', 'alumni', 'verified_recruiters', 'campus_placement'].includes(body.visibility)
        ? body.visibility
        : undefined,
      recruiterAccess: body.recruiterAccess ? {
        allowProfileView: Boolean(body.recruiterAccess.allowProfileView),
        allowResumeDownload: Boolean(body.recruiterAccess.allowResumeDownload),
        allowAcademicDetails: Boolean(body.recruiterAccess.allowAcademicDetails),
        allowContact: Boolean(body.recruiterAccess.allowContact)
      } : undefined
    };

    Object.keys(update).forEach((k) => update[k] === undefined && delete update[k]);

    const profile = await CareerProfile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: update },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean();

    // Sync department & recruiter discovery visibility cleanly to User
    const userSync = {};
    if (update.department !== undefined) userSync.department = update.department;
    if (update.visibility !== undefined || update.recruiterAccess !== undefined) {
      userSync['careerVisibility.visibleToRecruiters'] =
        (profile.visibility === 'verified_recruiters' || profile.visibility === 'campus_placement') &&
        Boolean(profile.recruiterAccess?.allowProfileView);
      if (profile.preferredRoles?.length) {
        userSync['careerVisibility.visiblePreferredRoles'] = profile.preferredRoles;
      }
      if (profile.preferredLocations?.length) {
        userSync['careerVisibility.visiblePreferredLocations'] = profile.preferredLocations;
      }
    }
    if (Object.keys(userSync).length > 0) {
      await User.findByIdAndUpdate(req.user.id, { $set: userSync });
    }

    const [user, resumes, resumeFiles] = await Promise.all([
      User.findById(req.user.id).select('department graduation_year skills careerGoal').lean(),
      Resume.find({ user_id: req.user.id }).select('title isDefault').lean(),
      UploadedDocument.find({ ownerId: req.user.id, category: 'resume' }).select('_id').lean()
    ]);

    res.json({
      profile,
      completion: buildCompletionChecklist(profile, user, resumes.length, resumeFiles.length)
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update career profile', error: err.message });
  }
});

// GET /api/career-profile/student/:userId - Permission-aware career profile view
router.get('/student/:userId', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid student ID' });
    }

    const isSelf = req.user.id === req.params.userId;
    const isAdmin = req.user.role === 'admin';
    const [profile, targetUser, viewerUser, isVerifiedAlum] = await Promise.all([
      CareerProfile.findOne({ userId: req.params.userId }).lean(),
      User.findById(req.params.userId).select('full_name username email university degree department graduation_year verifiedSkills').lean(),
      User.findById(req.user.id).select('role recruiterProfile').lean(),
      AlumniProfile.exists({ userId: req.user.id, verificationStatus: 'verified' })
    ]);

    if (!targetUser) return res.status(404).json({ message: 'Student not found' });
    if (!profile) return res.status(404).json({ message: 'Career profile not configured' });

    const isVerifiedRecruiter =
      viewerUser?.role === 'recruiter' && viewerUser?.recruiterProfile?.verificationStatus === 'verified';

    if (!isSelf && !isAdmin) {
      if (profile.visibility === 'private') {
        return res.status(403).json({ message: 'This career profile is private' });
      }
      if (isVerifiedRecruiter) {
        const recruiterPermitted =
          (profile.visibility === 'verified_recruiters' || profile.visibility === 'campus_placement') &&
          profile.recruiterAccess?.allowProfileView !== false;
        if (!recruiterPermitted) {
          return res.status(403).json({ message: 'Student has restricted recruiter access to this career profile' });
        }
      } else if (isVerifiedAlum) {
        if (!['alumni', 'verified_recruiters', 'campus_placement'].includes(profile.visibility)) {
          return res.status(403).json({ message: 'Career profile is not shared with alumni' });
        }
      } else {
        return res.status(403).json({ message: 'Unauthorized to view private student career profile' });
      }
    }

    const safeProfile = { ...profile };
    if (!isSelf && !isAdmin) {
      if (!isVerifiedRecruiter || !profile.recruiterAccess?.allowAcademicDetails) {
        delete safeProfile.cgpa;
        delete safeProfile.backlogsCount;
      }
      if (!isVerifiedRecruiter || !profile.recruiterAccess?.allowResumeDownload) {
        delete safeProfile.preferredResumeId;
        delete safeProfile.preferredResumeFileId;
      }
    }

    const safeUser = {
      _id: targetUser._id,
      full_name: targetUser.full_name,
      username: targetUser.username,
      university: targetUser.university,
      degree: targetUser.degree,
      department: targetUser.department,
      graduation_year: targetUser.graduation_year,
      verifiedSkills: targetUser.verifiedSkills || [],
      ...(isSelf || isAdmin || (isVerifiedRecruiter && profile.recruiterAccess?.allowContact) ? { email: targetUser.email } : {})
    };

    if (isVerifiedRecruiter && !isSelf) {
      User.findByIdAndUpdate(targetUser._id, {
        $inc: { 'careerVisibility.profileViewCount': 1 },
        $push: {
          'careerVisibility.profileViewers': {
            $each: [{ recruiter: req.user.id, viewedAt: new Date() }],
            $slice: -25
          }
        }
      }).catch(() => {});
    }

    res.json({ profile: safeProfile, student: safeUser });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load career profile', error: err.message });
  }
});

module.exports = router;
