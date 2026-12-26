const express = require('express');
const router = express.Router();
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');

function isValidHttpUrl(val) {
  if (typeof val !== 'string' || !val.trim()) return false;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// POST /api/recruiter/verify
router.post('/verify', authMiddleware, async (req, res) => {
  try {
    const companyName = typeof req.body?.companyName === 'string' ? req.body.companyName.trim() : '';
    const companyWebsite = typeof req.body?.companyWebsite === 'string' ? req.body.companyWebsite.trim() : '';
    const verificationDocUrl = typeof req.body?.verificationDocUrl === 'string' ? req.body.verificationDocUrl.trim() : '';

    if (!companyName || companyName.length > 120) {
      return res.status(400).json({ message: 'Valid companyName (1-120 chars) is required.' });
    }
    if (!isValidHttpUrl(companyWebsite)) {
      return res.status(400).json({ message: 'Valid http(s) companyWebsite URL is required.' });
    }
    if (verificationDocUrl && !isValidHttpUrl(verificationDocUrl) && !verificationDocUrl.startsWith('/uploads/')) {
      return res.status(400).json({ message: 'Invalid verification document URL.' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.recruiterProfile?.verificationStatus === 'verified') {
      return res.status(400).json({ message: 'Recruiter profile is already verified.' });
    }

    user.recruiterProfile = {
      ...(user.recruiterProfile?.toObject ? user.recruiterProfile.toObject() : user.recruiterProfile || {}),
      companyName,
      companyWebsite,
      verificationDocUrl: verificationDocUrl || undefined,
      verificationStatus: 'pending'
    };
    await user.save();

    res.status(201).json({
      message: 'Verification request submitted successfully.',
      recruiterProfile: user.recruiterProfile
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/recruiter/status
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('recruiterProfile role').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({
      role: user.role,
      recruiterProfile: user.recruiterProfile || { verificationStatus: 'unverified' }
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
