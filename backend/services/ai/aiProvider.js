const axios = require('axios');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const DEFAULT_TIMEOUT_MS = 25000;

function withTimeout(promise, ms = DEFAULT_TIMEOUT_MS) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`AI provider request timed out after ${ms}ms`);
      err.statusCode = 504;
      err.code = 'AI_TIMEOUT';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function estimateTokens(text) {
  const s = String(text || '');
  if (!s) return 0;
  return Math.max(1, Math.ceil(s.length / 4));
}

function sanitizeProviderErrorMessage(err) {
  const raw = String(err?.message || 'AI request failed');
  // Never echo back API keys in error responses or logs
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._\-]+/gi, 'Bearer [REDACTED]');
}

function isTransientError(err) {
  const status = err?.status || err?.statusCode || err?.response?.status;
  return status === 429 || (status >= 500 && status < 600) || err?.code === 'ETIMEDOUT' || err?.code === 'ECONNRESET';
}

function isAuthCredentialError(err) {
  const status = err?.status || err?.statusCode || err?.response?.status;
  const msg = String(err?.message || '').toLowerCase();
  return status === 401 || status === 403 || msg.includes('api key') || msg.includes('api_key_invalid');
}

/**
 * Provider-independent chat/text generation runner.
 * Supports:
 * - 'gemini' (@google/generative-ai)
 * - 'openai_compatible' (standard OpenAI-compatible HTTP endpoint)
 */
async function generateCompletion({
  provider = 'gemini',
  model = 'gemini-2.5-flash',
  apiKey,
  endpointUrl = '',
  systemInstruction = '',
  messages = [],
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxRetries = 1,
}) {
  if (!apiKey) {
    const err = new Error('AI service is not configured. Configure a valid API key in Admin AI Settings or server environment.');
    err.statusCode = 503;
    err.code = 'AI_NOT_CONFIGURED';
    throw err;
  }

  let attempt = 0;
  while (attempt <= maxRetries) {
    try {
      if (provider === 'openai_compatible') {
        const base = (endpointUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
        const payload = {
          model: model || 'gpt-4o-mini',
          messages: [
            ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
            ...messages.map((m) => ({
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: String(m.content || ''),
            })),
          ],
        };
        const res = await axios.post(`${base}/chat/completions`, payload, {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: timeoutMs,
        });
        const text = res.data?.choices?.[0]?.message?.content?.trim() || '';
        const usage = res.data?.usage;
        const promptTokens = usage?.prompt_tokens || estimateTokens(messages.map((m) => m.content).join('\n'));
        const completionTokens = usage?.completion_tokens || estimateTokens(text);
        return {
          text,
          provider: 'openai_compatible',
          model: payload.model,
          tokenSource: usage ? 'provider_reported' : 'estimated',
          promptTokens,
          completionTokens,
          totalTokens: usage?.total_tokens || promptTokens + completionTokens,
        };
      }

      // Primary: Gemini via official @google/generative-ai SDK
      const genAI = new GoogleGenerativeAI(apiKey);
      const selectedModel = model || 'gemini-2.5-flash';
      const geminiModel = genAI.getGenerativeModel({
        model: selectedModel,
        ...(systemInstruction ? { systemInstruction } : {}),
      });

      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '') }],
      }));

      const result = await withTimeout(geminiModel.generateContent({ contents }), timeoutMs);
      const response = await result.response;
      const text = response.text().trim();
      const meta = response.usageMetadata;

      const reportedPrompt = meta?.promptTokenCount;
      const reportedCompletion = meta?.candidatesTokenCount;
      const reportedTotal = meta?.totalTokenCount;
      const hasReported = typeof reportedPrompt === 'number' && typeof reportedCompletion === 'number';

      const promptTokens = hasReported
        ? reportedPrompt
        : estimateTokens(systemInstruction + messages.map((m) => m.content).join('\n'));
      const completionTokens = hasReported ? reportedCompletion : estimateTokens(text);

      return {
        text,
        provider: 'gemini',
        model: selectedModel,
        tokenSource: hasReported ? 'provider_reported' : 'estimated',
        promptTokens,
        completionTokens,
        totalTokens: typeof reportedTotal === 'number' ? reportedTotal : promptTokens + completionTokens,
      };
    } catch (err) {
      // Never retry invalid/revoked credentials or client 400 errors (prevents wasted retries/costs)
      if (isAuthCredentialError(err)) {
        const authErr = new Error('AI provider authentication failed. Check that the configured API key is valid and active.');
        authErr.statusCode = 502;
        authErr.code = 'AI_INVALID_CREDENTIALS';
        throw authErr;
      }
      if (isTransientError(err) && attempt < maxRetries) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 500 * attempt));
        continue;
      }
      const wrapped = new Error(sanitizeProviderErrorMessage(err));
      wrapped.statusCode = err.statusCode || err.status || 502;
      wrapped.code = err.code || 'AI_PROVIDER_ERROR';
      throw wrapped;
    }
  }
}

async function validateProviderKey({ provider = 'gemini', apiKey, model = 'gemini-2.5-flash', endpointUrl = '' }) {
  try {
    await generateCompletion({
      provider,
      model,
      apiKey,
      endpointUrl,
      messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
      timeoutMs: 12000,
      maxRetries: 0,
    });
    return { valid: true, message: 'Credentials verified successfully with provider.' };
  } catch (err) {
    return { valid: false, message: sanitizeProviderErrorMessage(err) };
  }
}

module.exports = {
  generateCompletion,
  validateProviderKey,
  estimateTokens,
  sanitizeProviderErrorMessage,
};
