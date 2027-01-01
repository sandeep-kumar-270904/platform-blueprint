const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { getJwtSecret } = require('../config/secrets');

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  });
  return cookies;
}

function extractSocketToken(socket) {
  const authToken = socket.handshake.auth?.token;
  if (authToken && typeof authToken === 'string' && authToken !== 'null' && authToken !== 'undefined' && authToken !== 'mock_token') {
    return authToken;
  }

  const authHeader = socket.handshake.headers?.authorization;
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const extracted = authHeader.split(' ')[1];
    if (extracted && extracted !== 'null' && extracted !== 'undefined' && extracted !== 'mock_token') {
      return extracted;
    }
  }

  const cookies = parseCookies(socket.handshake.headers?.cookie);
  if (cookies.accessToken && cookies.accessToken !== 'null' && cookies.accessToken !== 'undefined') {
    return cookies.accessToken;
  }

  return null;
}

async function authenticateSocket(socket, next) {
  try {
    const token = extractSocketToken(socket);
    if (!token) {
      return next(new Error('Authentication required'));
    }

    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    const userId = decoded.id || decoded._id;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return next(new Error('Invalid authentication token'));
    }

    const user = await User.findById(userId).select('_id role adminRole banned deletedAt username full_name');
    if (!user) {
      return next(new Error('User no longer exists'));
    }
    if (user.deletedAt || user.banned) {
      return next(new Error('Account is suspended or deleted'));
    }

    socket.authUser = {
      id: user._id.toString(),
      role: user.role,
      adminRole: user.adminRole || null,
      username: user.username || null,
      full_name: user.full_name || null
    };
    socket.userId = socket.authUser.id;
    return next();
  } catch (err) {
    return next(new Error('Authentication failed'));
  }
}

function isValidObjectId(val) {
  return typeof val === 'string' && mongoose.Types.ObjectId.isValid(val);
}

function isNonEmptyString(val, maxLen = 2000) {
  return typeof val === 'string' && val.trim().length > 0 && val.length <= maxLen;
}

function attachSocketRateLimiter(socket, maxEvents = 40, windowMs = 10000) {
  let count = 0;
  let windowStart = Date.now();

  socket.use((packet, next) => {
    const now = Date.now();
    if (now - windowStart > windowMs) {
      count = 0;
      windowStart = now;
    }
    count += 1;
    if (count > maxEvents) {
      socket.emit('socket_error', { message: 'Rate limit exceeded. Slow down.' });
      return next(new Error('Socket rate limit exceeded'));
    }
    return next();
  });
}

module.exports = {
  authenticateSocket,
  isValidObjectId,
  isNonEmptyString,
  attachSocketRateLimiter
};
