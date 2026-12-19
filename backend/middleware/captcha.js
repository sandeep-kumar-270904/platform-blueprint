const axios = require('axios');
const logger = require('../utils/logger');

function getCaptchaStatus() {
  if (process.env.TURNSTILE_SECRET_KEY && process.env.TURNSTILE_SECRET_KEY.trim()) {
    return { configured: true, provider: 'turnstile' };
  }
  if (process.env.RECAPTCHA_SECRET_KEY && process.env.RECAPTCHA_SECRET_KEY.trim()) {
    return { configured: true, provider: 'recaptcha' };
  }
  return { configured: false, provider: null };
}

// Middleware to verify CAPTCHA token when a CAPTCHA provider is configured.
// Never claims verification when unconfigured.
const verifyCaptcha = async (req, res, next) => {
  const status = getCaptchaStatus();

  if (!status.configured) {
    req.captchaVerified = false;
    req.captchaProvider = null;
    return next();
  }

  const token = req.body?.captchaToken;
  if (!token || typeof token !== 'string' || !token.trim()) {
    req.captchaVerified = false;
    return res.status(403).json({ message: 'CAPTCHA verification is required.' });
  }

  try {
    let verified = false;

    if (status.provider === 'turnstile') {
      const params = new URLSearchParams();
      params.append('secret', process.env.TURNSTILE_SECRET_KEY.trim());
      params.append('response', token.trim());
      if (req.ip) params.append('remoteip', req.ip);

      const response = await axios.post(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        params.toString(),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 5000
        }
      );
      verified = Boolean(response.data?.success);
    } else if (status.provider === 'recaptcha') {
      const params = new URLSearchParams();
      params.append('secret', process.env.RECAPTCHA_SECRET_KEY.trim());
      params.append('response', token.trim());
      if (req.ip) params.append('remoteip', req.ip);

      const response = await axios.post(
        'https://www.google.com/recaptcha/api/siteverify',
        params.toString(),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 5000
        }
      );
      verified = Boolean(response.data?.success);
    }

    if (verified) {
      req.captchaVerified = true;
      req.captchaProvider = status.provider;
      return next();
    }

    logger.warn(`CAPTCHA verification failed (${status.provider}) for ${req.ip}`);
    req.captchaVerified = false;
    return res.status(403).json({ message: 'Failed CAPTCHA verification.' });
  } catch (error) {
    logger.error('Error verifying CAPTCHA:', error.message);
    req.captchaVerified = false;
    return res.status(502).json({ message: 'CAPTCHA verification service unavailable.' });
  }
};

verifyCaptcha.getCaptchaStatus = getCaptchaStatus;
module.exports = verifyCaptcha;
