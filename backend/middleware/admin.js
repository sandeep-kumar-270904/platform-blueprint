const User = require('../models/User');

const adminMiddleware = async (req, res, next) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const user = await User.findById(req.user.id).select('role adminRole banned deletedAt').lean();
    const isAdmin =
      user &&
      !user.banned &&
      !user.deletedAt &&
      (user.role === 'admin' || user.adminRole === 'super' || user.adminRole === 'moderator');

    if (!isAdmin) {
      return res.status(403).json({ message: 'Access denied. Admin only.' });
    }
    next();
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = adminMiddleware;
