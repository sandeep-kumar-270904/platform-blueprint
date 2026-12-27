const axios = require('axios');

function isDailyConfigured() {
  const key = (process.env.DAILY_API_KEY || '').trim();
  return Boolean(key && key !== 'mock_daily_key' && !key.startsWith('mock_'));
}

function createVideoUnavailableError() {
  const err = new Error('Video room service is unavailable because DAILY_API_KEY is not configured on this server.');
  err.statusCode = 503;
  err.unavailable = true;
  err.code = 'DAILY_NOT_CONFIGURED';
  return err;
}

class VideoService {
  constructor() {
    this.baseUrl = 'https://api.daily.co/v1';
  }

  get apiKey() {
    return (process.env.DAILY_API_KEY || '').trim();
  }

  get isMock() {
    return !isDailyConfigured();
  }

  async createRoom(bookingId, scheduledAt, durationMinutes = 60, enableRecording = true) {
    if (!isDailyConfigured()) {
      throw createVideoUnavailableError();
    }

    // Room expires 1 hour after scheduled end time to be safe
    const expiresAt = Math.floor(new Date(scheduledAt).getTime() / 1000) + durationMinutes * 60 + 3600;

    try {
      const response = await axios.post(
        `${this.baseUrl}/rooms`,
        {
          name: `session_${bookingId}_${Date.now()}`,
          privacy: 'private',
          properties: {
            exp: expiresAt,
            enable_recording: enableRecording ? 'cloud' : null
          }
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      return {
        id: response.data.id,
        name: response.data.name,
        url: response.data.url
      };
    } catch (err) {
      console.error('Failed to create Daily.co room:', err.response?.data || err.message);
      throw new Error('Failed to create video room');
    }
  }

  async createMeetingToken(roomName, userName, isOwner = false) {
    if (!isDailyConfigured()) {
      throw createVideoUnavailableError();
    }

    try {
      const response = await axios.post(
        `${this.baseUrl}/meeting-tokens`,
        {
          properties: {
            room_name: roomName,
            is_owner: isOwner,
            user_name: userName,
            enable_recording: isOwner ? 'cloud' : null
          }
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      return response.data.token;
    } catch (err) {
      console.error('Failed to create Daily.co meeting token:', err.response?.data || err.message);
      throw new Error('Failed to generate secure meeting token');
    }
  }
}

module.exports = new VideoService();
