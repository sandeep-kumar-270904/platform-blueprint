const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const calendarService = require('../services/calendarService');
const CalendarConnection = require('../models/CalendarConnection');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/secrets');

// Initiates OAuth Flow
router.get('/auth/google', authMiddleware, (req, res) => {
  try {
    // Pass user ID + purpose claim in state to link accounts on callback
    const state = jwt.sign({ id: req.user.id, purpose: 'google_calendar_oauth' }, getJwtSecret(), { expiresIn: '10m' });
    const url = calendarService.getAuthUrl();
    return res.redirect(`${url}&state=${state}`);
  } catch (err) {
    return res.status(err.statusCode || 503).json({
      message: err.message || 'Google Calendar integration is unavailable.',
      unavailable: true
    });
  }
});

// OAuth Callback
router.get('/auth/google/callback', async (req, res) => {
  const { code, state, error } = req.query;
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');

  if (error || !state || !code) {
    return res.redirect(`${frontendUrl}/dashboard?calendar=error`);
  }

  try {
    const decoded = jwt.verify(state, getJwtSecret());
    if (!decoded || decoded.purpose !== 'google_calendar_oauth' || !decoded.id) {
      return res.redirect(`${frontendUrl}/dashboard?calendar=error`);
    }
    await calendarService.handleCallback(code, decoded.id);
    return res.redirect(`${frontendUrl}/dashboard?calendar=success`);
  } catch (err) {
    console.error('Calendar auth error:', err.message);
    return res.redirect(`${frontendUrl}/dashboard?calendar=error`);
  }
});

// Get connection status
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const conn = await CalendarConnection.findOne({ user_id: req.user.id });
    if (!conn) {
      return res.json({ connected: false });
    }
    res.json({ 
      connected: true, 
      status: conn.syncStatus, 
      accountId: conn.accountId,
      lastSyncAt: conn.lastSyncAt
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Disconnect
router.post('/disconnect', authMiddleware, async (req, res) => {
  try {
    await CalendarConnection.findOneAndDelete({ user_id: req.user.id });
    res.json({ message: 'Calendar disconnected' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
