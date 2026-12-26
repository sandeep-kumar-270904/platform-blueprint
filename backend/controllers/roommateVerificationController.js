const RoommateProfile = require('../models/RoommateProfile');
const RoommateVerificationRequest = require('../models/RoommateVerificationRequest');
const emailService = require('../services/emailService');
const crypto = require('crypto');

const MAX_OTP_ATTEMPTS = 5;

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

exports.requestEmailCode = async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!rawEmail || !rawEmail.includes('@')) {
      return res.status(400).json({ message: 'Invalid email format.' });
    }

    if (!rawEmail.endsWith('.edu') && !rawEmail.endsWith('.ac.uk')) {
      return res.status(400).json({
        message: 'Email does not appear to be a recognized university domain. Please use the Student ID upload option for manual review instead.'
      });
    }

    const profile = await RoommateProfile.findOne({ user: req.user.id });
    if (!profile) {
      return res.status(404).json({ message: 'Roommate profile not found.' });
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    profile.emailVerificationCodeHash = hashOtp(code);
    profile.emailVerificationPendingEmail = rawEmail;
    profile.emailVerificationExpires = new Date(Date.now() + 15 * 60 * 1000);
    profile.emailVerificationAttempts = 0;
    await profile.save();

    await emailService.sendEmail(
      rawEmail,
      'StudentHub Roommate Finder Verification Code',
      `<p>Your Roommate Finder verification code is <strong>${code}</strong>. It expires in 15 minutes.</p>`
    );

    res.json({ message: 'Verification code sent to your university email address.' });
  } catch (error) {
    console.error('Error requesting email code:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.confirmEmailCode = async (req, res) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code) {
      return res.status(400).json({ message: 'Verification code is required.' });
    }

    const profile = await RoommateProfile.findOne({ user: req.user.id }).select(
      '+emailVerificationCodeHash +emailVerificationExpires +emailVerificationPendingEmail +emailVerificationAttempts'
    );
    if (!profile || !profile.emailVerificationCodeHash || !profile.emailVerificationExpires) {
      return res.status(400).json({ message: 'No verification request found. Please request a new code.' });
    }

    if (Date.now() > new Date(profile.emailVerificationExpires).getTime()) {
      profile.emailVerificationCodeHash = null;
      profile.emailVerificationExpires = null;
      profile.emailVerificationPendingEmail = null;
      profile.emailVerificationAttempts = 0;
      await profile.save();
      return res.status(400).json({ message: 'Verification code expired. Please request a new code.' });
    }

    if ((profile.emailVerificationAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      profile.emailVerificationCodeHash = null;
      profile.emailVerificationExpires = null;
      await profile.save();
      return res.status(429).json({ message: 'Too many invalid verification attempts. Please request a new code.' });
    }

    if (profile.emailVerificationCodeHash !== hashOtp(code)) {
      profile.emailVerificationAttempts = (profile.emailVerificationAttempts || 0) + 1;
      await profile.save();
      return res.status(400).json({ message: 'Invalid verification code.' });
    }

    if (profile.verificationStatus !== 'id_verified') {
      profile.verificationStatus = 'email_verified';
    }
    profile.emailVerificationCodeHash = null;
    profile.emailVerificationExpires = null;
    profile.emailVerificationPendingEmail = null;
    profile.emailVerificationAttempts = 0;
    await profile.save();

    res.json({ message: 'Email verified successfully!', verificationStatus: profile.verificationStatus });
  } catch (error) {
    console.error('Error confirming email code:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.requestIdReview = async (req, res) => {
  try {
    const { idPhotoUrl } = req.body;
    if (!idPhotoUrl) {
      return res.status(400).json({ message: 'Student ID photo URL is required.' });
    }

    const profile = await RoommateProfile.findOne({ user: req.user.id });
    if (!profile) {
      return res.status(404).json({ message: 'Roommate profile not found.' });
    }

    // Check if there's already a pending request
    const existing = await RoommateVerificationRequest.findOne({ user: req.user.id, status: 'pending' });
    if (existing) {
      return res.status(400).json({ message: 'You already have a pending Student ID review.' });
    }

    const request = new RoommateVerificationRequest({
      user: req.user.id,
      idPhotoUrl
    });

    await request.save();

    res.status(201).json({ message: 'Student ID submitted for review.', request });
  } catch (error) {
    console.error('Error submitting ID review:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getStatus = async (req, res) => {
  try {
    const profile = await RoommateProfile.findOne({ user: req.user.id });
    if (!profile) return res.status(404).json({ message: 'Profile not found' });

    const pendingRequest = await RoommateVerificationRequest.findOne({ user: req.user.id, status: 'pending' });

    res.json({
      verificationStatus: profile.verificationStatus,
      hasPendingIdReview: !!pendingRequest
    });
  } catch (error) {
    console.error('Error fetching verification status:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
