const express = require('express');
const router = express.Router();
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const passport = require('../auth/passport');
const crypto = require('crypto');
const emailService = require('../services/emailService');
const fingerprintService = require('../services/fingerprintService');
const AuthEvent = require('../models/AuthEvent');
const UserSession = require('../models/UserSession');
const authMiddleware = require('../middleware/auth');
const verifyCaptcha = require('../middleware/captcha');
const { getJwtSecret, getJwtRefreshSecret } = require('../config/secrets');
const { resolveGovernanceRole } = require('../config/rbac');
const { recordProductEvent } = require('../services/productAnalyticsService');

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

const generateTokens = (user, sessionId = crypto.randomUUID()) => {
  const accessToken = jwt.sign(
    {
      id: user._id,
      sid: sessionId,
      email: user.email,
      username: user.username,
      full_name: user.full_name,
      role: user.role
    },
    getJwtSecret(),
    { expiresIn: '1h' }
  );
  const refreshToken = jwt.sign(
    { id: user._id, sid: sessionId },
    getJwtRefreshSecret(),
    { expiresIn: '30d' }
  );
  return { accessToken, refreshToken, sessionId };
};

async function createTrackedSession({ userId, sessionId, refreshToken, req, fp = null }) {
  try {
    const info = fp || fingerprintService.getDeviceFingerprint(req);
    const ip = String(req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || '').slice(0, 64);
    const ua = String(req?.headers?.['user-agent'] || '').slice(0, 240);
    await UserSession.create({
      userId,
      sessionId,
      tokenHash: hashToken(refreshToken),
      deviceOs: info?.os || 'Unknown OS',
      deviceBrowser: info?.browser || 'Browser',
      region: info?.region || 'Unknown',
      ipAddress: ip,
      userAgent: ua,
      isRevoked: false,
      lastUsedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });
  } catch {
    // Non-fatal in minimal test environments
  }
}

const isDeployedEnv = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';

const getCookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: isDeployedEnv,
  sameSite: process.env.COOKIE_SAMESITE || 'lax',
  path: '/',
  ...(maxAge ? { maxAge } : {})
});

const setCookies = (res, accessToken, refreshToken) => {
  res.cookie('accessToken', accessToken, getCookieOptions(60 * 60 * 1000));
  res.cookie('refreshToken', refreshToken, getCookieOptions(30 * 24 * 60 * 60 * 1000));
};

const clearAuthCookies = (res) => {
  res.clearCookie('accessToken', getCookieOptions());
  res.clearCookie('refreshToken', getCookieOptions());
};

const serializeAuthUser = (user) => ({
  id: user._id,
  email: user.email,
  username: user.username,
  full_name: user.full_name,
  role: user.role,
  adminRole: user.adminRole || null,
  governanceRole: resolveGovernanceRole(user),
  department: user.department || '',
  isEmailVerified: user.isEmailVerified,
  hasCompletedOnboarding: user.hasCompletedOnboarding
});

// Public auth configuration metadata (honestly reports configured providers/CAPTCHA)
router.get('/config', (req, res) => {
  const captcha = verifyCaptcha.getCaptchaStatus();
  res.json({
    captchaConfigured: captcha.configured,
    captchaProvider: captcha.provider,
    oauthProviders: {
      google: passport.isProviderConfigured('google'),
      github: passport.isProviderConfigured('github'),
      linkedin: passport.isProviderConfigured('linkedin')
    }
  });
});

router.post('/register', verifyCaptcha, async (req, res) => {
  try {
    const { email, password, username, full_name, consent, referralCode, pilotCohort } = req.body;

    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: 'Valid email is required' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters long' });
    }
    if (!consent) {
      return res.status(400).json({ message: 'You must accept the Terms and Privacy Policy' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    let user = await User.findOne({ email: normalizedEmail });

    if (user) {
      if (user.deletedAt) {
        return res.status(403).json({ message: 'This account has been scheduled for deletion.' });
      }
      if (user.banned) {
        return res.status(403).json({ message: 'This account has been suspended or banned.' });
      }
      if (!user.password) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(password, salt);
        if (!user.full_name && full_name) user.full_name = full_name;
        if (!user.username && username) user.username = username;

        const { accessToken, refreshToken } = generateTokens(user);
        user.refreshToken = refreshToken;
        user.failedLoginAttempts = 0;
        user.lockUntil = null;
        await user.save();

        setCookies(res, accessToken, refreshToken);
        return res.status(201).json({
          message: 'Password created for social account successfully',
          token: accessToken,
          captchaVerified: Boolean(req.captchaVerified),
          user: serializeAuthUser(user)
        });
      }
      return res.status(400).json({ message: 'User already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const verificationToken = crypto.randomBytes(32).toString('hex');

    const rawUsernameBase =
      typeof username === 'string' && username.trim()
        ? username.trim()
        : normalizedEmail.split('@')[0];
    let resolvedUsername = rawUsernameBase;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existingByUsername = await User.findOne({ username: resolvedUsername }).select('_id').lean();
      if (!existingByUsername) break;
      resolvedUsername = `${rawUsernameBase}_${crypto.randomBytes(2).toString('hex')}`;
    }

    let referrerDoc = null;
    const cleanRefCode = typeof referralCode === 'string' ? referralCode.trim().toUpperCase().slice(0, 40) : '';
    if (cleanRefCode.length >= 6) {
      referrerDoc = await User.findOne({
        referralCode: cleanRefCode,
        deletedAt: null,
        banned: { $ne: true },
      })
        .select('_id')
        .lean();
    }

    const cleanPilotCohort =
      typeof pilotCohort === 'string' && pilotCohort.trim()
        ? pilotCohort.trim().slice(0, 60)
        : '';

    user = new User({
      email: normalizedEmail,
      password: hashedPassword,
      username: resolvedUsername,
      full_name: typeof full_name === 'string' ? full_name.trim() : undefined,
      role: 'user',
      authProvider: 'local',
      emailVerificationToken: verificationToken,
      ...(referrerDoc ? { referredBy: referrerDoc._id, referredAt: new Date() } : {}),
      ...(cleanPilotCohort ? { isPilotParticipant: true, pilotCohort: cleanPilotCohort } : {}),
      consent: {
        accepted_at: new Date(),
        terms_version: 'v1.0',
        ip_address: req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1'
      }
    });

    await user.save();

    recordProductEvent({
      userId: user._id,
      eventType: 'registration_completed',
      module: 'auth',
      dedupeKey: `reg:${user._id}`,
      metadata: {
        isPilot: Boolean(cleanPilotCohort),
        source: referrerDoc ? 'referral_signup' : 'direct_signup',
      },
    }).catch(() => {});

    if (referrerDoc) {
      recordProductEvent({
        userId: user._id,
        eventType: 'referral_attributed',
        module: 'referrals',
        targetId: String(referrerDoc._id),
        dedupeKey: `ref_attr:${user._id}`,
        metadata: { source: 'signup' },
      }).catch(() => {});
    }

    emailService
      .sendWelcomeEmail(normalizedEmail, user.full_name || resolvedUsername, verificationToken)
      .catch(console.error);

    const { accessToken, refreshToken, sessionId } = generateTokens(user);
    user.refreshToken = refreshToken;
    await user.save();
    await createTrackedSession({ userId: user._id, sessionId, refreshToken, req });
    await AuthEvent.create({
      userId: user._id,
      eventType: 'login_success',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
      metadata: { via: 'register' }
    }).catch(() => {});

    setCookies(res, accessToken, refreshToken);
    res.status(201).json({
      message: 'Registered successfully',
      token: accessToken,
      captchaVerified: Boolean(req.captchaVerified),
      user: serializeAuthUser(user)
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: 'An account with this email or username already exists' });
    }
    console.error('Register error:', err?.message || err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: "That email or password isn't right" });
    }

    if (user.deletedAt) {
      return res.status(403).json({ message: 'This account has been scheduled for deletion.' });
    }

    if (user.banned) {
      return res.status(403).json({ message: 'This account has been suspended or banned.' });
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockUntil - new Date()) / 60000);
      return res.status(429).json({ message: `Too many attempts — try again in ${minutesLeft} minutes`, locked: true });
    }

    if (!user.password) {
      if (user.authProvider && user.authProvider !== 'local') {
        const providerName = user.authProvider.charAt(0).toUpperCase() + user.authProvider.slice(1);
        return res.status(401).json({
          message: `This account uses ${providerName} sign-in and has no password set yet. Use ${providerName} or "Forgot password?" to set one.`
        });
      }
      return res.status(401).json({ message: "That email or password isn't right" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60000);
      }
      await user.save();
      await AuthEvent.create({
        userId: user._id,
        eventType: 'login_failed',
        ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
        userAgent: req.headers['user-agent']
      });
      return res.status(401).json({ message: "That email or password isn't right" });
    }

    let reactivated = false;
    if (user.deactivatedAt) {
      if (req.body?.reactivate === true) {
        user.deactivatedAt = null;
        user.deactivationReason = '';
        reactivated = true;
      } else {
        return res.status(403).json({
          message: 'Your account is currently deactivated. Confirm reactivation to sign back in.',
          needsReactivation: true
        });
      }
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;

    const fp = fingerprintService.getDeviceFingerprint(req);
    const existingDevice = user.knownDevices.find((d) => d.hash === fp.hash);
    let isNewDevice = false;

    if (!existingDevice) {
      isNewDevice = true;
      user.knownDevices.push({ ...fp, last_seen: new Date() });
      if (user.knownDevices.length > 5) {
        user.knownDevices.shift();
      }
      emailService.sendNewDeviceAlert(user.email, fp.os, fp.browser, fp.region).catch(console.error);
    } else {
      existingDevice.last_seen = new Date();
    }

    let linkedProvider = null;
    if (user.pendingLinkProvider && user.pendingLinkProvider.expiresAt > new Date()) {
      user[`${user.pendingLinkProvider.provider}Id`] = user.pendingLinkProvider.id;
      linkedProvider =
        user.pendingLinkProvider.provider.charAt(0).toUpperCase() +
        user.pendingLinkProvider.provider.slice(1);
      user.pendingLinkProvider = null;
    }

    const { accessToken, refreshToken, sessionId } = generateTokens(user);
    user.refreshToken = refreshToken;
    await user.save();
    await createTrackedSession({ userId: user._id, sessionId, refreshToken, req, fp });

    if (reactivated) {
      await AuthEvent.create({
        userId: user._id,
        eventType: 'account_reactivated',
        ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
        userAgent: req.headers['user-agent']
      });
    }

    await AuthEvent.create({
      userId: user._id,
      eventType: 'login_success',
      ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    setCookies(res, accessToken, refreshToken);
    res.json({
      message: reactivated ? 'Account reactivated and logged in' : 'Logged in successfully',
      reactivated,
      token: accessToken,
      user: serializeAuthUser(user),
      linkedProvider,
      newDeviceDetails: isNewDevice ? { browser: fp.browser, os: fp.os, region: fp.region } : null
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

function serializeSessionUser(userDoc) {
  const safe = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  delete safe.password;
  delete safe.refreshToken;
  delete safe.resetPasswordToken;
  delete safe.emailVerificationToken;
  delete safe.pendingLinkProvider;
  delete safe.twoFactorSecret;
  safe.governanceRole = resolveGovernanceRole(safe);
  return safe;
}

router.get('/session', authMiddleware.optionalAuth, async (req, res) => {
  try {
    if (req.user?.id) {
      const user = await User.findById(req.user.id).select('-password -refreshToken -resetPasswordToken -emailVerificationToken -pendingLinkProvider');
      if (user && !user.banned && !user.deletedAt) {
        return res.json({ authenticated: true, user: serializeSessionUser(user) });
      }
      clearAuthCookies(res);
      return res.json({ authenticated: false, user: null });
    }

    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) {
      try {
        const decoded = jwt.verify(refreshToken, getJwtRefreshSecret());
        const user = await User.findById(decoded.id);
        if (user && user.refreshToken === refreshToken && !user.banned && !user.deletedAt) {
          const tokens = generateTokens(user);
          user.refreshToken = tokens.refreshToken;
          await user.save();
          setCookies(res, tokens.accessToken, tokens.refreshToken);
          return res.json({ authenticated: true, user: serializeSessionUser(user), token: tokens.accessToken });
        }
      } catch {
        // Invalid or expired refresh token falls back cleanly without 401 console errors
      }
    }

    if (req.cookies?.accessToken || req.cookies?.refreshToken) {
      clearAuthCookies(res);
    }
    return res.json({ authenticated: false, user: null });
  } catch {
    res.json({ authenticated: false, user: null });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password -refreshToken -resetPasswordToken -emailVerificationToken -pendingLinkProvider');
    if (!user || user.banned || user.deletedAt) {
      clearAuthCookies(res);
      return res.status(401).json({ message: 'Session invalid' });
    }

    res.json({ user: serializeSessionUser(user) });
  } catch (err) {
    res.status(401).json({ message: 'Session expired' });
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) return res.status(401).json({ message: 'No refresh token' });

    const decoded = jwt.verify(refreshToken, getJwtRefreshSecret());
    const user = await User.findById(decoded.id);

    if (!user || user.refreshToken !== refreshToken) {
      clearAuthCookies(res);
      return res.status(401).json({ message: 'Invalid refresh token' });
    }

    if (user.banned || user.deletedAt || user.deactivatedAt) {
      user.refreshToken = null;
      await user.save();
      clearAuthCookies(res);
      return res.status(403).json({ message: 'Account is suspended, deactivated, or deleted' });
    }

    if (decoded.sid) {
      const existingSess = await UserSession.findOne({ sessionId: decoded.sid, userId: user._id });
      if (existingSess && existingSess.isRevoked) {
        clearAuthCookies(res);
        return res.status(401).json({ message: 'Session revoked' });
      }
    }

    const tokens = generateTokens(user, decoded.sid || crypto.randomUUID());
    user.refreshToken = tokens.refreshToken;
    await user.save();
    await UserSession.findOneAndUpdate(
      { sessionId: tokens.sessionId, userId: user._id },
      { $set: { tokenHash: hashToken(tokens.refreshToken), lastUsedAt: new Date() } }
    ).catch(() => {});

    setCookies(res, tokens.accessToken, tokens.refreshToken);
    res.json({ message: 'Token refreshed', token: tokens.accessToken });
  } catch (err) {
    clearAuthCookies(res);
    res.status(401).json({ message: 'Invalid or expired refresh token' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) {
      const decoded = jwt.verify(refreshToken, getJwtRefreshSecret(), { ignoreExpiration: true });
      await User.findByIdAndUpdate(decoded.id, { refreshToken: null });
      if (decoded.sid) {
        await UserSession.updateOne(
          { sessionId: decoded.sid, userId: decoded.id },
          { $set: { isRevoked: true, revokedAt: new Date() } }
        );
      }
    }
  } catch (e) {
    // Ignore invalid tokens on logout
  }

  clearAuthCookies(res);
  res.json({ message: 'Logged out successfully' });
});

router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (email && typeof email === 'string') {
      const user = await User.findOne({ email: email.trim().toLowerCase() });
      if (user && !user.banned && !user.deletedAt) {
        const resetToken = crypto.randomBytes(32).toString('hex');
        user.resetPasswordToken = resetToken;
        user.resetPasswordExpires = Date.now() + 3600000; // 1 hour
        await user.save();

        emailService.sendResetPasswordEmail(user.email, resetToken).catch(console.error);
      }
    }

    res.json({ message: 'If that email exists, a reset link has been sent.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || typeof token !== 'string' || !newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ message: 'Valid token and new password (min 8 chars) are required.' });
    }

    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({ message: 'Password reset token is invalid or has expired.' });
    }
    if (user.banned || user.deletedAt) {
      return res.status(403).json({ message: 'Account is suspended or deleted.' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    user.refreshToken = null;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    emailService.sendPasswordChangedEmail(user.email).catch(console.error);

    res.json({ message: 'Password has been updated. Please log in.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/verify-email', async (req, res) => {
  try {
    const { token } = req.body;
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ message: 'Verification token is required.' });
    }

    const user = await User.findOne({ emailVerificationToken: token });

    if (!user) {
      return res.status(400).json({ message: 'Verification token is invalid or has already been used.' });
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = null;
    await user.save();

    emailService
      .sendWelcomeVerifiedEmail(user.email, user.full_name || user.username)
      .catch(console.error);

    res.json({ message: 'Email successfully verified!' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/resend-verification', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.banned || user.deletedAt) {
      return res.status(404).json({ message: 'User account not found.' });
    }
    if (user.isEmailVerified) {
      return res.json({ message: 'Your email address is already verified.' });
    }
    const verificationToken = crypto.randomBytes(32).toString('hex');
    user.emailVerificationToken = verificationToken;
    await user.save();

    await emailService.sendVerifyEmail(user.email, verificationToken);
    res.json({ message: 'Verification email sent.' });
  } catch (err) {
    res.status(500).json({ message: err?.message || 'Failed to send verification email.' });
  }
});

const requireOAuthProvider = (provider) => (req, res, next) => {
  if (!passport.isProviderConfigured(provider)) {
    return res.status(503).json({ message: `${provider} OAuth is not configured on this server` });
  }
  next();
};

const handleOAuthCallback = (req, res, next) => {
  passport.authenticate(req.params.provider, { session: false }, async (err, user, info) => {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');
    try {
      if (err) return res.redirect(`${frontendUrl}/auth?error=oauth_failed`);

      if (!user && info && info.message === 'linking_required') {
        const existingUser = await User.findOne({ email: info.email });
        if (!existingUser || existingUser.banned || existingUser.deletedAt) {
          return res.redirect(`${frontendUrl}/auth?error=oauth_failed`);
        }
        existingUser.pendingLinkProvider = {
          provider: info.provider,
          id: info.providerId,
          expiresAt: new Date(Date.now() + 15 * 60000)
        };
        await existingUser.save();
        return res.redirect(`${frontendUrl}/auth?error=linking_required&method=${info.existingMethod}`);
      }

      if (!user) return res.redirect(`${frontendUrl}/auth?error=oauth_failed`);

      if (user.deletedAt) {
        return res.redirect(`${frontendUrl}/auth?error=account_deleted`);
      }

      if (user.banned) {
        return res.redirect(`${frontendUrl}/auth?error=account_banned`);
      }

      const fp = fingerprintService.getDeviceFingerprint(req);
      if (!user.knownDevices) {
        user.knownDevices = [];
      }
      const existingDevice = user.knownDevices.find((d) => d.hash === fp.hash);

      if (!existingDevice) {
        user.knownDevices.push({ ...fp, last_seen: new Date() });
        if (user.knownDevices.length > 5) {
          user.knownDevices.shift();
        }
        emailService.sendNewDeviceAlert(user.email, fp.os, fp.browser, fp.region).catch(console.error);
        res.cookie('new_device_alert', JSON.stringify({ browser: fp.browser, os: fp.os, region: fp.region }), {
          httpOnly: true,
          secure: isDeployedEnv,
          sameSite: 'lax',
          maxAge: 10000
        });
      } else {
        existingDevice.last_seen = new Date();
      }

      const { accessToken, refreshToken } = generateTokens(user);
      user.refreshToken = refreshToken;
      await user.save();

      await AuthEvent.create({
        userId: user._id,
        eventType: 'login_success',
        ipAddress: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
        userAgent: req.headers['user-agent']
      });

      setCookies(res, accessToken, refreshToken);
      res.redirect(`${frontendUrl}/#token=${encodeURIComponent(accessToken)}`);
    } catch (e) {
      console.error('[OAuth TryCatch Error]', e);
      res.redirect(`${frontendUrl}/auth?error=oauth_failed`);
    }
  })(req, res, next);
};

router.get('/google', requireOAuthProvider('google'), passport.authenticate('google', { scope: ['profile', 'email'] }));
router.get(
  '/google/callback',
  requireOAuthProvider('google'),
  (req, res, next) => {
    req.params.provider = 'google';
    next();
  },
  handleOAuthCallback
);

router.get('/github', requireOAuthProvider('github'), passport.authenticate('github', { scope: ['user:email'] }));
router.get(
  '/github/callback',
  requireOAuthProvider('github'),
  (req, res, next) => {
    req.params.provider = 'github';
    next();
  },
  handleOAuthCallback
);

router.get('/linkedin', requireOAuthProvider('linkedin'), passport.authenticate('linkedin'));
router.get(
  '/linkedin/callback',
  requireOAuthProvider('linkedin'),
  (req, res, next) => {
    req.params.provider = 'linkedin';
    next();
  },
  handleOAuthCallback
);

module.exports = router;
