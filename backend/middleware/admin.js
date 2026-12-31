const User = require('../models/User');
const { isAdminAccessUser, resolveGovernanceRole } = require('../config/rbac');

const adminMiddleware = async (req, res, next) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const user = await User.findById(req.user.id)
      .select('role adminRole governanceRole customPermissions banned deletedAt')
      .lean();

    if (!isAdminAccessUser(user)) {
      return res.status(403).json({ message: 'Access denied. Admin only.' });
    }
    req.governanceRole = resolveGovernanceRole(user);
    next();
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = adminMiddleware;
