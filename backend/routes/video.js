const express = require('express');
const { Readable } = require('stream');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const MentorBooking = require('../models/MentorBooking');
const MentorProfile = require('../models/MentorProfile');
const { AMASession } = require('../models/AMA');
const videoService = require('../services/videoService');

const HERO_DEMO_DRIVE_ID = '1rh9bJc_0B0PZlbPQ5n2F_Z53QiSLvm02';
const HERO_DEMO_SOURCE_URL = `https://drive.usercontent.google.com/download?id=${HERO_DEMO_DRIVE_ID}&export=download&confirm=t`;

// GET /api/video/hero-demo - Stream public hero demo MP4 at full source resolution with Range support
router.get('/hero-demo', async (req, res) => {
  const controller = new AbortController();
  req.on('close', () => controller.abort());

  try {
    const upstreamHeaders = {
      'User-Agent': 'Mozilla/5.0'
    };
    if (req.headers.range) {
      upstreamHeaders.Range = req.headers.range;
    }

    const upstream = await fetch(HERO_DEMO_SOURCE_URL, {
      method: 'GET',
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: controller.signal
    });

    const contentType = upstream.headers.get('content-type') || '';
    if (!upstream.ok || (!contentType.startsWith('video/') && !contentType.includes('octet-stream'))) {
      return res.status(502).json({ message: 'Upstream video stream unavailable' });
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', contentType.startsWith('video/') ? contentType : 'video/mp4');
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (!upstream.body) {
      return res.end();
    }

    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.destroy();
    });
    nodeStream.pipe(res);
  } catch (err) {
    if (err?.name === 'AbortError') return;
    console.error('Hero demo video proxy error:', err?.message || err);
    if (!res.headersSent) {
      res.status(502).json({ message: 'Failed to stream demo video' });
    }
  }
});

// GET /api/video/join/booking/:id
router.get('/join/booking/:id', authMiddleware, async (req, res) => {
  try {
    const booking = await MentorBooking.findById(req.params.id).populate('mentorId');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (booking.status !== 'confirmed') {
      return res.status(403).json({ message: `Cannot join a ${booking.status} session` });
    }

    // Verify identity
    const isMentee = booking.menteeId.toString() === req.user.id;
    const isMentor = booking.mentorId.user_id.toString() === req.user.id;

    if (!isMentee && !isMentor) {
      return res.status(403).json({ message: 'Access denied: not a participant of this session' });
    }

    // Generate secure token
    const token = await videoService.createMeetingToken(
      booking.dailyRoomId, 
      req.user.full_name || 'Participant', 
      isMentor // Only mentor can start recording
    );

    // Record join time
    let updated = false;
    if (isMentee && !booking.menteeJoinedAt) {
      booking.menteeJoinedAt = new Date();
      updated = true;
    }
    if (isMentor && !booking.mentorJoinedAt) {
      booking.mentorJoinedAt = new Date();
      updated = true;
    }
    if (updated) {
      await booking.save();
    }

    res.json({ url: booking.dailyRoomUrl, token });
  } catch (err) {
    console.error('Video Join Error:', err);
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// GET /api/video/join/ama/:id
router.get('/join/ama/:id', authMiddleware, async (req, res) => {
  try {
    const ama = await AMASession.findById(req.params.id);
    if (!ama) return res.status(404).json({ message: 'AMA not found' });

    if (!['upcoming', 'live'].includes(ama.status)) {
      return res.status(403).json({ message: `Cannot join a ${ama.status} AMA` });
    }

    const isHost = ama.mentor_id.toString() === req.user.id;
    const isAttendee = ama.registered_attendees.some(a => a.user_id.toString() === req.user.id);

    if (!isHost && !isAttendee) {
      return res.status(403).json({ message: 'Access denied: not registered for this AMA' });
    }

    const token = await videoService.createMeetingToken(
      ama.daily_room_id, 
      req.user.full_name || 'Participant', 
      isHost
    );

    res.json({ url: ama.daily_room_url, token });
  } catch (err) {
    console.error('Video Join Error:', err);
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
