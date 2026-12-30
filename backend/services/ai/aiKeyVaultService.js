const crypto = require('crypto');
const AIProviderConfig = require('../../models/AIProviderConfig');
const { getSessionSecret, isDeployedEnv } = require('../../config/secrets');

const IV_LENGTH = 12;

function getAesKey() {
  const configured = (process.env.ENCRYPTION_KEY || '').trim();
  if (configured) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (isDeployedEnv()) {
    throw new Error('[SECURITY] ENCRYPTION_KEY must be set in deployed environments.');
  }
  return crypto.scryptSync(getSessionSecret(), 'studenthub-ai-vault-v1', 32);
}

function encryptSecret(plainText) {
  const raw = String(plainText || '').trim();
  if (!raw) return '';
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(payload) {
  if (!payload || typeof payload !== 'string') return '';
  const parts = payload.split(':');
  if (parts.length !== 3) return '';
  const iv = Buffer.from(parts[0], 'hex');
  const tag = Buffer.from(parts[1], 'hex');
  const encrypted = Buffer.from(parts[2], 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getAesKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

function maskSecret(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.length <= 8) return `${s.slice(0, 2)}••••`;
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function isPlaceholderKey(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length < 10) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower.startsWith('mock_') ||
    lower === 'dummy_key' ||
    lower.startsWith('replace_with_') ||
    lower.startsWith('your_') ||
    lower.startsWith('your-') ||
    (lower.includes('<') && lower.includes('>'))
  );
}

/**
 * Resolves the effective AI provider configuration for a user cleanly.
 * Priority:
 * 1. User's personal enabled key (only when platform allows user-provided keys)
 * 2. Admin-configured platform key in AIProviderConfig (decrypted strictly server-side)
 * 3. Server process.env.GEMINI_API_KEY / GOOGLE_API_KEY
 * Never exposes full API keys in returned metadata.
 */
async function resolveEffectiveProviderConfig(userId = null) {
  const platformDoc = await AIProviderConfig.findOne({ scope: 'platform', userId: null }).lean();
  const allowUserKeys = platformDoc ? platformDoc.allowUserProvidedKeys !== false : true;
  const dailyLimitPerUser = platformDoc?.dailyLimitPerUser || 40;

  if (userId && allowUserKeys) {
    const userDoc = await AIProviderConfig.findOne({ scope: 'user', userId, isEnabled: true }).lean();
    if (userDoc?.encryptedApiKey) {
      try {
        const apiKey = decryptSecret(userDoc.encryptedApiKey);
        if (!isPlaceholderKey(apiKey)) {
          return {
            configured: true,
            provider: userDoc.provider || 'gemini',
            model: userDoc.model || 'gemini-2.5-flash',
            endpointUrl: userDoc.endpointUrl || '',
            apiKey,
            maskedKey: userDoc.maskedKey || maskSecret(apiKey),
            keySource: 'user_credential',
            dailyLimitPerUser,
            allowUserKeys,
          };
        }
      } catch {
        // Corrupted or stale key falls back cleanly without breaking platform
      }
    }
  }

  if (platformDoc && platformDoc.isEnabled && platformDoc.encryptedApiKey) {
    try {
      const apiKey = decryptSecret(platformDoc.encryptedApiKey);
      if (!isPlaceholderKey(apiKey)) {
        return {
          configured: true,
          provider: platformDoc.provider || 'gemini',
          model: platformDoc.model || 'gemini-2.5-flash',
          endpointUrl: platformDoc.endpointUrl || '',
          apiKey,
          maskedKey: platformDoc.maskedKey || maskSecret(apiKey),
          keySource: 'platform_config',
          dailyLimitPerUser,
          allowUserKeys,
        };
      }
    } catch {
      // Fall through to environment variable
    }
  }

  const envKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!isPlaceholderKey(envKey)) {
    return {
      configured: true,
      provider: platformDoc?.provider || 'gemini',
      model: platformDoc?.model || 'gemini-2.5-flash',
      endpointUrl: platformDoc?.endpointUrl || '',
      apiKey: envKey,
      maskedKey: maskSecret(envKey),
      keySource: 'env',
      dailyLimitPerUser,
      allowUserKeys,
    };
  }

  return {
    configured: false,
    provider: platformDoc?.provider || 'gemini',
    model: platformDoc?.model || 'gemini-2.5-flash',
    endpointUrl: platformDoc?.endpointUrl || '',
    apiKey: '',
    maskedKey: '',
    keySource: 'none',
    dailyLimitPerUser,
    allowUserKeys,
  };
}

module.exports = {
  encryptSecret,
  decryptSecret,
  maskSecret,
  isPlaceholderKey,
  resolveEffectiveProviderConfig,
};
