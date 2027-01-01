const jwt = require('jsonwebtoken');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const { getJwtSecret } = require('../config/secrets');

function extractToken(req) {
  const authHeader = req.header('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const extracted = authHeader.split(' ')[1];
    if (extracted && extracted !== 'null' && extracted !== 'undefined') {
      return extracted;
    }
  }
  return req.cookies?.accessToken || null;
}

const authMiddleware = async function (req, res, next) {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({ message: 'No token, authorization denied' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });

    const user = await User.findById(decoded.id || decoded._id);
    if (!user) {
      return res.status(401).json({ message: 'User no longer exists' });
    }
    if (user.deletedAt) {
      return res.status(403).json({ message: 'Account has been scheduled for deletion' });
    }
    if (user.deactivatedAt) {
      return res.status(403).json({ message: 'Account is deactivated. Sign in to reactivate.', deactivated: true });
    }
    if (user.banned) {
      return res.status(403).json({ message: 'Account is suspended or banned' });
    }
    if (decoded.sid) {
      const sess = await UserSession.findOne({ sessionId: decoded.sid, userId: user._id })
        .select('isRevoked')
        .lean();
      if (sess && sess.isRevoked) {
        return res.status(401).json({ message: 'Session has been revoked. Please sign in again.' });
      }
    }

    req.user = {
      id: user._id.toString(),
      sessionId: decoded.sid || null,
      role: user.role,
      banned: Boolean(user.banned),
      quizBanned: Boolean(user.quizBanned),
      community_suspended: Boolean(user.community_suspended),
      adminRole: user.adminRole || null,
      governanceRole: user.governanceRole || 'student',
      customPermissions: Array.isArray(user.customPermissions) ? user.customPermissions : []
    };
    if (user.role === 'recruiter' || user.role === 'admin') {
      req.user.recruiterProfile = user.recruiterProfile;
    }
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};

module.exports = authMiddleware;
module.exports.protect = authMiddleware;
module.exports.requireAuth = authMiddleware;

module.exports.optionalAuth = async function (req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    const user = await User.findById(decoded.id || decoded._id);
    if (user && !user.banned && !user.deletedAt && !user.deactivatedAt) {
      if (decoded.sid) {
        const sess = await UserSession.findOne({ sessionId: decoded.sid, userId: user._id })
          .select('isRevoked')
          .lean();
        if (sess && sess.isRevoked) return next();
      }
      req.user = {
        id: user._id.toString(),
        sessionId: decoded.sid || null,
        role: user.role,
        banned: false,
        quizBanned: Boolean(user.quizBanned),
        community_suspended: Boolean(user.community_suspended),
        adminRole: user.adminRole || null,
        governanceRole: user.governanceRole || 'student',
        customPermissions: Array.isArray(user.customPermissions) ? user.customPermissions : []
      };
    }
  } catch (err) {
    // Invalid token falls back to unauthenticated
  }
  next();
};

const { isAdminAccessUser } = require('../config/rbac');

module.exports.admin = function (req, res, next) {
  if (req.user && (req.user.role === 'admin' || isAdminAccessUser(req.user))) {
    next();
  } else {
    res.status(403).json({ message: 'Not authorized as an admin' });
  }
};
