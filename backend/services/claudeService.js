const axios = require('axios');

function isClaudeConfigured() {
  const key = (process.env.CLAUDE_API_KEY || '').trim();
  return Boolean(key && key !== 'mock_key' && !key.startsWith('mock_'));
}

function createClaudeUnavailableError() {
  const err = new Error('Anthropic Claude integration is unavailable because CLAUDE_API_KEY is not configured on this server.');
  err.statusCode = 503;
  err.unavailable = true;
  err.code = 'CLAUDE_NOT_CONFIGURED';
  return err;
}

class ClaudeService {
  async generateNewsSummary(title, content) {
    if (!isClaudeConfigured()) {
      return null;
    }
    try {
      return await this.generateText(
        `Summarize this tech news article in 2 concise factual sentences:\nTitle: ${title}\nContent: ${String(content || '').slice(0, 2000)}`,
        { max_tokens: 180 }
      );
    } catch (err) {
      console.error('Claude API Error in generateNewsSummary:', err.message || err);
      return null;
    }
  }

  async generateText(prompt, options = {}) {
    if (!isClaudeConfigured()) {
      throw createClaudeUnavailableError();
    }

    const response = await axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: options.max_tokens || 250,
        messages: [{ role: 'user', content: prompt }]
      },
      {
        headers: {
          'x-api-key': process.env.CLAUDE_API_KEY.trim(),
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json'
        },
        timeout: 12000
      }
    );

    const text = response?.data?.content?.[0]?.text;
    if (!text) {
      throw new Error('Empty response returned from Claude API');
    }
    return text;
  }
}

module.exports = new ClaudeService();
