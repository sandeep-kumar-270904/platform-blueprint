const User = require('../models/User');
const {
  resolveGovernanceRole,
  getRoleDefinition,
  getUserPermissions,
  getDotPermissions,
  hasPermission,
  hasAnyPermission,
  isAdminAccessUser,
} = require('../config/rbac');
const { recordAuditLog } = require('../models/GovernanceAuditLog');

/**
 * Loads fresh DB-backed governance identity onto req.governance so revoked roles,
 * suspensions, or permission changes take effect immediately across all routes.
 */
async function loadGovernanceIdentity(req) {
  if (!req.user?.id) return null;
  if (req.governance && req.governance.userId === String(req.user.id)) {
    return req.governance;
  }

  const user = await User.findById(req.user.id)
    .select(
      'email full_name username role adminRole governanceRole customPermissions banned deletedAt department institutionId is_verified_host host_verification_status can_host_classrooms'
    )
    .lean();

  if (!user || user.banned || user.deletedAt) {
    return null;
  }

  const role = resolveGovernanceRole(user);
  const roleDef = getRoleDefinition(role);
  const permissions = Array.from(getUserPermissions(user));
  const dotPermissions = getDotPermissions(user);

  const context = {
    userId: String(user._id),
    user,
    role,
    label: roleDef.label,
    rank: roleDef.rank,
    permissions,
    dotPermissions,
    isAdmin: isAdminAccessUser(user),
  };

  req.governance = context;
  req.adminUser = user;
  return context;
}

/**
 * Requires any valid governance administrative role.
 */
const requireGovernanceAccess = () => async (req, res, next) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const gov = await loadGovernanceIdentity(req);
    if (!gov || !gov.isAdmin) {
      return res.status(403).json({ message: 'Administrative governance access required' });
    }
    return next();
  } catch (err) {
    return res.status(500).json({ message: 'Authorization verification error' });
  }
};

/**
 * Requires ALL listed permissions (usually 1 key) on the authenticated DB user.
 */
const requirePermission = (...requiredPermissions) => async (req, res, next) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const gov = await loadGovernanceIdentity(req);
    if (!gov || !gov.isAdmin) {
      return res.status(403).json({ message: 'Administrative governance access required' });
    }

    const missing = requiredPermissions.filter((perm) => !hasPermission(gov.user, perm));
    if (missing.length > 0) {
      // Log unauthorized administrative privilege attempts quietly for audit accountability
      recordAuditLog({
        actorId: gov.userId,
        actorEmail: gov.user.email,
        actorRole: gov.role,
        action: 'permission_denied',
        category: 'rbac',
        targetType: 'route',
        targetId: req.originalUrl?.slice(0, 120) || 'unknown',
        targetLabel: req.method,
        metadata: { missingPermissions: missing },
        outcome: 'denied',
        req,
      }).catch(() => {});

      return res.status(403).json({
        message: 'Insufficient administrative permissions',
        missingPermissions: missing,
      });
    }

    return next();
  } catch (err) {
    return res.status(500).json({ message: 'Permission verification error' });
  }
};

/**
 * Requires AT LEAST ONE of the listed permissions.
 */
const requireAnyPermission = (...candidatePermissions) => async (req, res, next) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const gov = await loadGovernanceIdentity(req);
    if (!gov || !gov.isAdmin) {
      return res.status(403).json({ message: 'Administrative governance access required' });
    }
    if (!hasAnyPermission(gov.user, candidatePermissions)) {
      return res.status(403).json({
        message: 'Insufficient administrative permissions',
        requiredAnyOf: candidatePermissions,
      });
    }
    return next();
  } catch (err) {
    return res.status(500).json({ message: 'Permission verification error' });
  }
};

/**
 * Enforces department-level isolation for scoped `department_admin` accounts.
 * Campus-wide roles (`super_admin`, `platform_admin`, `college_admin`) may access any department.
 */
function checkDepartmentScope(gov, targetDepartment) {
  if (!gov || !gov.user) return false;
  if (gov.role !== 'department_admin') return true;
  const actorDept = String(gov.user.department || '').trim().toLowerCase();
  const resDept = String(targetDepartment || '').trim().toLowerCase();
  if (!actorDept) return false;
  return Boolean(resDept && actorDept === resDept);
}

/**
 * Enforces institution-level isolation for scoped `college_admin` accounts.
 * `super_admin` and `platform_admin` operate cross-institutionally.
 */
function checkInstitutionScope(gov, targetInstitutionId) {
  if (!gov || !gov.user) return false;
  if (gov.role !== 'college_admin') return true;
  const actorInst = gov.user.institutionId ? String(gov.user.institutionId) : '';
  const targetInst = targetInstitutionId ? String(targetInstitutionId) : '';
  if (actorInst) {
    return Boolean(targetInst && actorInst === targetInst);
  }
  return !targetInst;
}

module.exports = {
  loadGovernanceIdentity,
  requireGovernanceAccess,
  requirePermission,
  requireAnyPermission,
  checkDepartmentScope,
  checkInstitutionScope,
};
