const { isDeployedEnv, validateDeploymentSecrets } = require('./secrets');

const PLACEHOLDER_URI_RE = /<[^>]+>|replace_with_|example_/i;

function isValidUrlOrigin(value) {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isCronDisabled() {
  return process.env.DISABLE_CRONS === 'true' || process.env.NODE_ENV === 'test';
}

function validateStartupEnv() {
  const issues = [];
  const warnings = [];

  if (process.env.PORT !== undefined && process.env.PORT !== '') {
    const portNum = Number(process.env.PORT);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      issues.push(`Invalid PORT value (${process.env.PORT}); expected integer between 1 and 65535.`);
    }
  }

  // Validate required deployment secrets (JWT_SECRET, JWT_REFRESH_SECRET, SESSION_SECRET, ENCRYPTION_KEY)
  validateDeploymentSecrets();

  if (isDeployedEnv()) {
    const mongoUri = typeof process.env.MONGO_URI === 'string' ? process.env.MONGO_URI.trim() : '';
    if (!mongoUri || PLACEHOLDER_URI_RE.test(mongoUri)) {
      issues.push(`Missing or placeholder MONGO_URI in ${process.env.NODE_ENV} environment.`);
    }

    if (process.env.FRONTEND_URL && !isValidUrlOrigin(process.env.FRONTEND_URL)) {
      warnings.push('FRONTEND_URL does not appear to be a valid http/https origin.');
    }

    if (process.env.CORS_ALLOWED_ORIGINS) {
      const origins = process.env.CORS_ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
      const invalidOrigins = origins.filter((o) => !isValidUrlOrigin(o));
      if (invalidOrigins.length > 0) {
        warnings.push(`Ignoring malformed CORS_ALLOWED_ORIGINS entries (${invalidOrigins.length}).`);
      }
    }
  }

  if (issues.length > 0) {
    throw new Error(`[ENV] Startup configuration validation failed: ${issues.join(' ')}`);
  }

  return {
    environment: process.env.NODE_ENV || 'development',
    cronsEnabled: !isCronDisabled(),
    warnings,
    integrations: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      emailConfigured: Boolean(
        (process.env.EMAIL_USER &&
          process.env.EMAIL_CLIENT_ID &&
          process.env.EMAIL_CLIENT_SECRET &&
          process.env.EMAIL_REFRESH_TOKEN) ||
        (process.env.EMAIL_USER && process.env.EMAIL_PASS) ||
        (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) ||
        process.env.RESEND_API_KEY
      ),
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
      cloudinaryConfigured: Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
      ),
      externalMonitoringConfigured: Boolean(process.env.SENTRY_DSN || process.env.PROMETHEUS_ENDPOINT)
    }
  };
}

module.exports = {
  isCronDisabled,
  validateStartupEnv,
  isValidUrlOrigin
};
