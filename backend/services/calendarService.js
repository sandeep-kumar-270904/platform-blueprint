const { google } = require('googleapis');
const CalendarConnection = require('../models/CalendarConnection');
const crypto = require('crypto');
const { getSessionSecret, isDeployedEnv } = require('../config/secrets');

const IV_LENGTH = 16;

function getEncryptionKeyBuffer() {
  const configured = (process.env.ENCRYPTION_KEY || '').trim();
  if (configured) {
    const buf = Buffer.from(configured, 'utf8');
    if (buf.length === 32) return buf;
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (isDeployedEnv()) {
    throw new Error('[SECURITY] ENCRYPTION_KEY must be set in deployed environments.');
  }
  return crypto.scryptSync(getSessionSecret(), 'studenthub-calendar-v1', 32);
}

function encrypt(text) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-cbc', getEncryptionKeyBuffer(), iv);
  let encrypted = cipher.update(text);
  encrypted = Buffer.concat([encrypted, cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

function decrypt(text) {
  const textParts = text.split(':');
  const iv = Buffer.from(textParts.shift(), 'hex');
  const encryptedText = Buffer.from(textParts.join(':'), 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', getEncryptionKeyBuffer(), iv);
  let decrypted = decipher.update(encryptedText);
  decrypted = Buffer.concat([decrypted, decipher.final()]);
  return decrypted.toString();
}

class CalendarService {
  get isMock() {
    const id = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const secret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    return !id || !secret || id.startsWith('mock_') || secret.startsWith('mock_');
  }

  getOAuthClient() {
    if (this.isMock) {
      const err = new Error('Google Calendar integration is unavailable because GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET are not configured.');
      err.statusCode = 503;
      err.unavailable = true;
      throw err;
    }
    return new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID.trim(),
      process.env.GOOGLE_CLIENT_SECRET.trim(),
      process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/calendar/auth/google/callback'
    );
  }

  getAuthUrl() {
    const client = this.getOAuthClient();
    return client.generateAuthUrl({
      access_type: 'offline',
      scope: ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/userinfo.email'],
      prompt: 'consent'
    });
  }

  async handleCallback(code, userId) {
    const oauth2Client = this.getOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);
    
    // Get user email
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const userInfo = await oauth2.userinfo.get();

    await CalendarConnection.findOneAndUpdate(
      { user_id: userId },
      {
        provider: 'google',
        accessToken: encrypt(tokens.access_token),
        refreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined,
        tokenExpiry: new Date(tokens.expiry_date),
        syncStatus: 'active',
        accountId: userInfo.data.email
      },
      { upsert: true, new: true }
    );
  }

  async getClientForUser(userId) {
    if (this.isMock) return null;

    const connection = await CalendarConnection.findOne({ user_id: userId, syncStatus: 'active' });
    if (!connection) return null;

    const client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID.trim(),
      process.env.GOOGLE_CLIENT_SECRET.trim()
    );

    client.setCredentials({
      access_token: decrypt(connection.accessToken),
      refresh_token: connection.refreshToken ? decrypt(connection.refreshToken) : undefined,
      expiry_date: connection.tokenExpiry.getTime()
    });

    // Handle token refresh automatically
    client.on('tokens', async (tokens) => {
      if (tokens.refresh_token) {
        connection.refreshToken = encrypt(tokens.refresh_token);
      }
      connection.accessToken = encrypt(tokens.access_token);
      connection.tokenExpiry = new Date(tokens.expiry_date);
      await connection.save();
    });

    return client;
  }

  async createEvent(userId, eventDetails) {
    const client = await this.getClientForUser(userId);
    if (!client) return null;

    if (this.isMock) return `mock_event_${Date.now()}`;

    const calendar = google.calendar({ version: 'v3', auth: client });
    try {
      const res = await calendar.events.insert({
        calendarId: 'primary',
        resource: {
          summary: eventDetails.summary,
          description: eventDetails.description,
          start: { dateTime: eventDetails.startTime.toISOString() },
          end: { dateTime: eventDetails.endTime.toISOString() }
        }
      });
      return res.data.id;
    } catch (err) {
      if (err.code === 401 || err.code === 403) {
        await CalendarConnection.updateOne({ user_id: userId }, { syncStatus: 'revoked' });
      }
      console.error('Calendar create event error:', err.message);
      return null;
    }
  }

  async deleteEvent(userId, eventId) {
    const client = await this.getClientForUser(userId);
    if (!client || this.isMock || !eventId) return;

    const calendar = google.calendar({ version: 'v3', auth: client });
    try {
      await calendar.events.delete({ calendarId: 'primary', eventId });
    } catch (err) {
      console.error('Calendar delete event error:', err.message);
    }
  }

  async getBusyBlocks(userId, timeMin, timeMax) {
    const client = await this.getClientForUser(userId);
    if (!client) return [];
    if (this.isMock) return [];

    const calendar = google.calendar({ version: 'v3', auth: client });
    try {
      const res = await calendar.freebusy.query({
        resource: {
          timeMin: timeMin.toISOString(),
          timeMax: timeMax.toISOString(),
          items: [{ id: 'primary' }]
        }
      });
      return res.data.calendars.primary.busy || [];
    } catch (err) {
      console.error('Calendar freebusy error:', err.message);
      return [];
    }
  }
}

module.exports = new CalendarService();
