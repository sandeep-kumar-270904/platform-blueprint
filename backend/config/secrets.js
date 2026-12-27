const crypto = require('crypto');
const logger = require('../utils/logger');

const WEAK_SECRETS = new Set([
  'your-secret-key',
  'your-refresh-secret',
  'keyboard cat',
  'supersecret_antigravity_jwt_key_2026',
  'secret',
  'changeme',
  'default_secret'
]);

const ephemeralFallbacks = new Map();

function isDeployedEnv() {
  const env = (process.env.NODE_ENV || '').toLowerCase();
  return env === 'production' || env === 'staging';
}

const PLACEHOLDER_PREFIXES = ['replace_with_', 'your-', 'example_'];

function isWeakOrMissingSecret(trimmed) {
  if (!trimmed || WEAK_SECRETS.has(trimmed) || trimmed.length < 16) return true;
  const lower = trimmed.toLowerCase();
  if (lower.includes('<') && lower.includes('>')) return true;
  return PLACEHOLDER_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function getOrValidateSecret(envKey) {
  const raw = process.env[envKey];
  const trimmed = typeof raw === 'string' ? raw.trim() : '';

  if (isDeployedEnv()) {
    if (isWeakOrMissingSecret(trimmed)) {
      throw new Error(
        `[SECURITY] Missing or weak ${envKey} in ${process.env.NODE_ENV} environment. Refusing to start.`
      );
    }
    return trimmed;
  }

  if (!isWeakOrMissingSecret(trimmed)) {
    return trimmed;
  }

  if (!ephemeralFallbacks.has(envKey)) {
    const generated = crypto.randomBytes(32).toString('hex');
    ephemeralFallbacks.set(envKey, generated);
    logger.warn(
      `[SECURITY] ${envKey} is not set or uses a weak default; generated an ephemeral per-process secret for ${process.env.NODE_ENV || 'development'}.`
    );
  }
  return ephemeralFallbacks.get(envKey);
}

function getJwtSecret() {
  return getOrValidateSecret('JWT_SECRET');
}

function getJwtRefreshSecret() {
  return getOrValidateSecret('JWT_REFRESH_SECRET');
}

function getSessionSecret() {
  return getOrValidateSecret('SESSION_SECRET');
}

function getEncryptionKey() {
  return getOrValidateSecret('ENCRYPTION_KEY');
}

function validateDeploymentSecrets() {
  if (!isDeployedEnv()) return;

  const requiredKeys = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'SESSION_SECRET', 'ENCRYPTION_KEY'];
  const invalid = [];
  for (const key of requiredKeys) {
    try {
      getOrValidateSecret(key);
    } catch {
      invalid.push(key);
    }
  }

  if (invalid.length > 0) {
    throw new Error(
      `[SECURITY] Missing or weak ${invalid.join(', ')} in ${process.env.NODE_ENV} environment. Refusing to start. Set these variables in your host Environment settings (e.g., Render Dashboard -> Environment).`
    );
  }
}

module.exports = {
  isDeployedEnv,
  getJwtSecret,
  getJwtRefreshSecret,
  getSessionSecret,
  getEncryptionKey,
  validateDeploymentSecrets
};
