const express = require('express');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const MentorBooking = require('../models/MentorBooking');
const MentorProfile = require('../models/MentorProfile');
const { AMASession } = require('../models/AMA');
const videoService = require('../services/videoService');

const HERO_DEMO_DRIVE_ID = '1rh9bJc_0B0PZlbPQ5n2F_Z53QiSLvm02';
const HERO_DEMO_SOURCE_URL = `https://drive.usercontent.google.com/download?id=${HERO_DEMO_DRIVE_ID}&export=download&confirm=t`;
const VIDEO_CACHE_DIR = path.join(__dirname, '..', '.video-cache');
const HERO_DEMO_CACHE_PATH = path.join(VIDEO_CACHE_DIR, 'hero-demo.mp4');
const HERO_DEMO_TMP_PATH = path.join(VIDEO_CACHE_DIR, 'hero-demo.mp4.part');
const MAX_UPSTREAM_RANGE_BYTES = 8 * 1024 * 1024; // 8 MB capped chunks avoid Drive un-ranged HTML warning & throttle

let cachedTotalBytes = null;
let cacheDownloadPromise = null;
let lastCacheFailureAt = 0;

function parseByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== 'string') return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;

  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return null;

  if (rawStart === '') {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0 || !totalSize) return null;
    const start = Math.max(0, totalSize - suffix);
    return { start, end: totalSize - 1 };
  }

  const start = Number(rawStart);
  if (!Number.isFinite(start) || start < 0) return null;

  let end = rawEnd !== '' ? Number(rawEnd) : null;
  if (end !== null && (!Number.isFinite(end) || end < start)) return null;
  if (totalSize && end !== null) {
    end = Math.min(end, totalSize - 1);
  }
  return { start, end };
}

function parseContentRangeTotal(contentRangeHeader) {
  if (!contentRangeHeader) return null;
  const match = /\/(\d+)$/.exec(contentRangeHeader.trim());
  if (!match) return null;
  const total = Number(match[1]);
  return Number.isFinite(total) && total > 0 ? total : null;
}

async function fetchRangeChunkWithRetry(rangeHeader, attempts = 4, signal = undefined) {
  let lastStatus = 0;
  let lastType = '';
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (signal?.aborted) return { aborted: true };
    const upstream = await fetch(HERO_DEMO_SOURCE_URL, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Range: rangeHeader
      },
      redirect: 'follow',
      signal
    });
    if (upstream.status === 416) {
      return { status: 416, upstream };
    }
    const contentType = upstream.headers.get('content-type') || '';
    if (
      upstream.ok &&
      (contentType.startsWith('video/') || contentType.includes('octet-stream'))
    ) {
      return { status: upstream.status, contentType, upstream };
    }
    lastStatus = upstream.status;
    lastType = contentType;
    await upstream.body?.cancel?.().catch(() => {});
    if (attempt < attempts - 1) {
      const delayMs = Math.min(3000, 250 * Math.pow(2, attempt));
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return { status: 502, lastStatus, lastType, upstream: null };
}

function ensureHeroDemoCached() {
  if (process.env.NODE_ENV === 'test') return Promise.resolve(false);
  if (fs.existsSync(HERO_DEMO_CACHE_PATH)) return Promise.resolve(true);
  if (cacheDownloadPromise) return cacheDownloadPromise;
  if (Date.now() - lastCacheFailureAt < 30_000) return Promise.resolve(false);

  cacheDownloadPromise = (async () => {
    let fileHandle = null;
    try {
      await fs.promises.mkdir(VIDEO_CACHE_DIR, { recursive: true });

      let totalSize = cachedTotalBytes;
      if (!totalSize) {
        const probe = await fetchRangeChunkWithRetry('bytes=0-0', 4);
        if (!probe.upstream) {
          throw new Error(`Probe failed: ${probe.lastStatus} ${probe.lastType}`);
        }
        totalSize = parseContentRangeTotal(probe.upstream.headers.get('content-range'));
        await probe.upstream.body?.cancel?.().catch(() => {});
        if (!totalSize) {
          throw new Error('Could not determine video Content-Range size');
        }
        cachedTotalBytes = totalSize;
      }

      fileHandle = await fs.promises.open(HERO_DEMO_TMP_PATH, 'w');
      let offset = 0;
      const chunkBytes = 8 * 1024 * 1024;

      while (offset < totalSize) {
        const end = Math.min(offset + chunkBytes - 1, totalSize - 1);
        const chunk = await fetchRangeChunkWithRetry(`bytes=${offset}-${end}`, 5);
        if (!chunk.upstream) {
          throw new Error(
            `Chunk ${offset}-${end} failed: ${chunk.lastStatus} ${chunk.lastType}`
          );
        }
        const buf = Buffer.from(await chunk.upstream.arrayBuffer());
        await fileHandle.write(buf, 0, buf.length, offset);
        offset += buf.length;
        if (buf.length === 0) break;
        // Brief pause avoids tripping Google Drive burst range limits
        await new Promise((resolve) => setTimeout(resolve, 60));
      }

      await fileHandle.close();
      fileHandle = null;

      const stat = await fs.promises.stat(HERO_DEMO_TMP_PATH);
      if (stat.size < totalSize) {
        await fs.promises.unlink(HERO_DEMO_TMP_PATH).catch(() => {});
        throw new Error(`Incomplete video cache (${stat.size}/${totalSize})`);
      }

      await fs.promises.rename(HERO_DEMO_TMP_PATH, HERO_DEMO_CACHE_PATH);
      cachedTotalBytes = stat.size;
      console.log(`Hero demo cached locally (${stat.size} bytes)`);
      return true;
    } catch (err) {
      if (fileHandle) await fileHandle.close().catch(() => {});
      lastCacheFailureAt = Date.now();
      await fs.promises.unlink(HERO_DEMO_TMP_PATH).catch(() => {});
      console.warn('Hero demo background cache skipped:', err?.message || err);
      return false;
    } finally {
      cacheDownloadPromise = null;
    }
  })();

  return cacheDownloadPromise;
}

if (process.env.NODE_ENV !== 'test') {
  setTimeout(() => {
    void ensureHeroDemoCached();
  }, 1000).unref();
}

function serveCachedFile(req, res, filePath, totalSize) {
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  const parsedRange = parseByteRange(req.headers.range, totalSize);
  if (req.headers.range && !parsedRange) {
    res.setHeader('Content-Range', `bytes */${totalSize}`);
    return res.status(416).end();
  }

  if (parsedRange) {
    const start = parsedRange.start;
    if (start >= totalSize) {
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      return res.status(416).end();
    }
    const end = parsedRange.end !== null ? parsedRange.end : totalSize - 1;
    const chunkSize = end - start + 1;

    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(chunkSize));

    const stream = fs.createReadStream(filePath, { start, end });
    res.on('close', () => stream.destroy());
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    return stream.pipe(res);
  }

  res.status(200);
  res.setHeader('Content-Length', String(totalSize));
  const stream = fs.createReadStream(filePath);
  res.on('close', () => stream.destroy());
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  return stream.pipe(res);
}

// GET /api/video/hero-demo - Stream public hero demo MP4 at full source resolution with Range support
router.get('/hero-demo', async (req, res) => {
  try {
    // Fast-path: serve straight from verified local disk cache when available
    if (fs.existsSync(HERO_DEMO_CACHE_PATH)) {
      const stat = await fs.promises.stat(HERO_DEMO_CACHE_PATH);
      if (stat.size > 0) {
        return serveCachedFile(req, res, HERO_DEMO_CACHE_PATH, stat.size);
      }
    }

    // Warm local disk cache in the background without delaying initial playback
    void ensureHeroDemoCached();

    const controller = new AbortController();
    req.on('close', () => controller.abort());

    const parsedRange = parseByteRange(req.headers.range, cachedTotalBytes);
    if (req.headers.range && !parsedRange) {
      if (cachedTotalBytes) res.setHeader('Content-Range', `bytes */${cachedTotalBytes}`);
      return res.status(416).end();
    }
    if (parsedRange && cachedTotalBytes && parsedRange.start >= cachedTotalBytes) {
      res.setHeader('Content-Range', `bytes */${cachedTotalBytes}`);
      return res.status(416).end();
    }

    let upstreamRangeHeader = req.headers.range || `bytes=0-${MAX_UPSTREAM_RANGE_BYTES - 1}`;
    if (parsedRange) {
      const start = parsedRange.start;
      const requestedEnd =
        parsedRange.end !== null ? parsedRange.end : start + MAX_UPSTREAM_RANGE_BYTES - 1;
      const cappedEnd = Math.min(requestedEnd, start + MAX_UPSTREAM_RANGE_BYTES - 1);
      const boundedEnd = cachedTotalBytes ? Math.min(cappedEnd, cachedTotalBytes - 1) : cappedEnd;
      upstreamRangeHeader = `bytes=${start}-${Math.max(start, boundedEnd)}`;
    }

    const result = await fetchRangeChunkWithRetry(
      upstreamRangeHeader,
      4,
      controller.signal
    );
    if (result.aborted) return;
    if (result.status === 416 && result.upstream) {
      const cr = result.upstream.headers.get('content-range');
      await result.upstream.body?.cancel?.().catch(() => {});
      if (cr) res.setHeader('Content-Range', cr);
      return res.status(416).end();
    }
    if (!result.upstream) {
      return res.status(502).json({ message: 'Upstream video stream unavailable' });
    }

    const upstream = result.upstream;
    const contentType = result.contentType;

    const totalFromRange = parseContentRangeTotal(upstream.headers.get('content-range'));
    if (totalFromRange) cachedTotalBytes = totalFromRange;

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
    res.on('close', () => nodeStream.destroy());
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
