/**
 * Canonical Phase 8 Governance RBAC Matrix & Authorization Helpers.
 *
 * Backend routes MUST enforce permissions via `requirePermission(...)` using
 * database-verified user state. Never trust role/permission claims sent by clients.
 */

const PERMISSION_CATALOG = [
  { key: 'view_admin_dashboard', dotKey: 'admin.access', label: 'Access Admin Workspace', group: 'Core', risk: 'standard' },
  { key: 'global_admin_search', dotKey: 'admin.search', label: 'Global Admin Search', group: 'Core', risk: 'standard' },
  { key: 'view_analytics', dotKey: 'analytics.view', label: 'View Platform Analytics', group: 'Analytics', risk: 'standard' },
  { key: 'view_platform_health', dotKey: 'health.view', label: 'View Operational Health', group: 'Operations', risk: 'standard' },
  { key: 'view_users', dotKey: 'users.view', label: 'View User Directory & Account Summaries', group: 'Users', risk: 'standard' },
  { key: 'verify_profiles', dotKey: 'users.verify', label: 'Verify Student & Host Accounts', group: 'Users', risk: 'high' },
  { key: 'manage_users', dotKey: 'users.manage', label: 'Suspend, Reactivate & Restrict Accounts', group: 'Users', risk: 'high' },
  { key: 'assign_roles', dotKey: 'roles.manage', label: 'Assign Governance Roles & Permissions', group: 'RBAC', risk: 'critical' },
  { key: 'approve_resources', dotKey: 'content.approve', label: 'Approve Learning Resources & Shared Notes', group: 'Content', risk: 'standard' },
  { key: 'moderate_content', dotKey: 'content.review', label: 'Moderate Content Lifecycle & Restore Items', group: 'Content', risk: 'high' },
  { key: 'moderate_discussions', dotKey: 'content.remove', label: 'Moderate Discussions & Remove Policy Violations', group: 'Content', risk: 'standard' },
  { key: 'moderate_reports', dotKey: 'reports.manage', label: 'Triage, Assign & Resolve Abuse Reports', group: 'Moderation', risk: 'high' },
  { key: 'manage_communities', dotKey: 'communities.manage', label: 'Verify, Moderate & Configure Communities', group: 'Collaboration', risk: 'high' },
  { key: 'manage_institutions', dotKey: 'settings.manage', label: 'Manage College, Departments & Institutional Settings', group: 'Institution', risk: 'high' },
  { key: 'publish_opportunities', dotKey: 'opportunities.manage', label: 'Publish & Moderate Opportunities', group: 'Career', risk: 'high' },
  { key: 'manage_placement_drives', dotKey: 'placement.drives.manage', label: 'Manage Placement Drives & Rounds', group: 'Placement', risk: 'high' },
  { key: 'view_placement_applications', dotKey: 'placement.applications.view', label: 'Access Confidential Placement Records', group: 'Placement', risk: 'critical' },
  { key: 'manage_events', dotKey: 'events.manage', label: 'Approve & Manage Institutional Events', group: 'Events', risk: 'standard' },
  { key: 'send_announcements', dotKey: 'announcements.manage', label: 'Publish Targeted Platform Announcements', group: 'Communications', risk: 'high' },
  { key: 'view_ai_admin', dotKey: 'ai.view', label: 'View AI Telemetry & Provider Status', group: 'AI', risk: 'standard' },
  { key: 'manage_ai_config', dotKey: 'ai.manage', label: 'Configure AI Providers & API Keys', group: 'AI', risk: 'critical' },
  { key: 'view_audit_logs', dotKey: 'audit.view', label: 'Inspect Security & Governance Audit Logs', group: 'Security', risk: 'high' },
  { key: 'manage_collections', dotKey: 'collections.manage', label: 'Inspect & Maintain Database Collections', group: 'Operations', risk: 'critical' },
];

const DOT_TO_CANONICAL = {
  ...Object.fromEntries(PERMISSION_CATALOG.map((p) => [p.dotKey, p.key])),
  'users.suspend': 'manage_users',
  'roles.view': 'view_users',
  'content.remove': 'moderate_content',
  'settings.manage': 'manage_institutions',
};

const CANONICAL_TO_DOT = Object.fromEntries(PERMISSION_CATALOG.map((p) => [p.key, p.dotKey]));

function normalizePermissionKey(perm) {
  if (!perm || typeof perm !== 'string') return '';
  return DOT_TO_CANONICAL[perm] || perm;
}

const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);
const VALID_PERMISSION_SET = new Set(ALL_PERMISSION_KEYS);

const GOVERNANCE_ROLES = {
  super_admin: {
    key: 'super_admin',
    label: 'Super Admin',
    rank: 100,
    description: 'Full platform governance, RBAC authority, AI credentials, and recovery control.',
    permissions: ALL_PERMISSION_KEYS,
  },
  platform_admin: {
    key: 'platform_admin',
    label: 'Platform Admin',
    rank: 80,
    description: 'Day-to-day operational governance across users, content, communities, events, and communications.',
    permissions: [
      'view_admin_dashboard',
      'global_admin_search',
      'view_analytics',
      'view_platform_health',
      'view_users',
      'verify_profiles',
      'manage_users',
      'approve_resources',
      'moderate_content',
      'moderate_discussions',
      'moderate_reports',
      'manage_communities',
      'manage_institutions',
      'publish_opportunities',
      'manage_events',
      'send_announcements',
      'view_ai_admin',
      'view_audit_logs',
    ],
  },
  college_admin: {
    key: 'college_admin',
    label: 'College Admin',
    rank: 70,
    description: 'Institutional administration for college structure, departments, student verification, and events.',
    permissions: [
      'view_admin_dashboard',
      'global_admin_search',
      'view_analytics',
      'view_users',
      'verify_profiles',
      'manage_institutions',
      'approve_resources',
      'manage_events',
      'send_announcements',
      'view_audit_logs',
    ],
  },
  placement_admin: {
    key: 'placement_admin',
    label: 'Placement Admin',
    rank: 65,
    description: 'Authorized placement administrator for recruitment drives, confidential student applications, and employer verification.',
    permissions: [
      'view_admin_dashboard',
      'global_admin_search',
      'view_analytics',
      'view_users',
      'verify_profiles',
      'publish_opportunities',
      'manage_placement_drives',
      'view_placement_applications',
      'moderate_content',
      'manage_events',
      'send_announcements',
    ],
  },
  department_admin: {
    key: 'department_admin',
    label: 'Department Admin',
    rank: 60,
    description: 'Departmental coordinator for student verification, resources, events, and department announcements.',
    permissions: [
      'view_admin_dashboard',
      'global_admin_search',
      'view_analytics',
      'view_users',
      'verify_profiles',
      'approve_resources',
      'manage_events',
      'send_announcements',
    ],
  },
  content_moderator: {
    key: 'content_moderator',
    label: 'Content Moderator',
    rank: 50,
    description: 'Reviews learning resources, shared notes, posts, discussions, and abuse reports.',
    permissions: [
      'view_admin_dashboard',
      'global_admin_search',
      'view_analytics',
      'approve_resources',
      'moderate_content',
      'moderate_discussions',
      'moderate_reports',
    ],
  },
  community_moderator: {
    key: 'community_moderator',
    label: 'Community Moderator',
    rank: 50,
    description: 'Oversees communities, study spaces, discussions, and collaboration abuse reports.',
    permissions: [
      'view_admin_dashboard',
      'global_admin_search',
      'manage_communities',
      'moderate_discussions',
      'moderate_reports',
    ],
  },
  event_manager: {
    key: 'event_manager',
    label: 'Event Manager',
    rank: 45,
    description: 'Reviews event submissions, manages campus schedules, and publishes event announcements.',
    permissions: [
      'view_admin_dashboard',
      'global_admin_search',
      'view_analytics',
      'manage_events',
      'send_announcements',
    ],
  },
  support_staff: {
    key: 'support_staff',
    label: 'Support Staff',
    rank: 30,
    description: 'Read-only user triage, report intake, and operational health inspection.',
    permissions: [
      'view_admin_dashboard',
      'global_admin_search',
      'view_users',
      'moderate_reports',
      'view_platform_health',
    ],
  },
  student: {
    key: 'student',
    label: 'Student',
    rank: 0,
    description: 'Standard StudentHub member with no administrative governance privileges.',
    permissions: [],
  },
};

const GOVERNANCE_ROLE_KEYS = Object.keys(GOVERNANCE_ROLES);
const ADMIN_GOVERNANCE_ROLES = GOVERNANCE_ROLE_KEYS.filter((k) => k !== 'student');

/**
 * Resolves a user's canonical governance role from persisted DB attributes.
 * Never trusts client-supplied role values.
 */
function resolveGovernanceRole(user) {
  if (!user || user.banned || user.deletedAt) return 'student';

  if (user.governanceRole && GOVERNANCE_ROLES[user.governanceRole]) {
    if (user.governanceRole !== 'student') {
      return user.governanceRole;
    }
  }

  // Backward compatibility with legacy admin accounts that have not been assigned a scoped Phase 8 role
  if (user.role === 'admin' || user.adminRole === 'super' || user.adminRole === 'moderator') {
    if (user.adminRole === 'moderator') return 'content_moderator';
    return 'super_admin';
  }

  return 'student';
}

function getRoleDefinition(roleKey) {
  return GOVERNANCE_ROLES[roleKey] || GOVERNANCE_ROLES.student;
}

function getUserPermissions(user) {
  const roleKey = resolveGovernanceRole(user);
  if (roleKey === 'student') return new Set();

  const basePerms = getRoleDefinition(roleKey).permissions || [];
  const customPerms = Array.isArray(user?.customPermissions)
    ? user.customPermissions.map(normalizePermissionKey).filter((p) => VALID_PERMISSION_SET.has(p))
    : [];

  return new Set([...basePerms, ...customPerms]);
}

function getDotPermissions(user) {
  const effective = getUserPermissions(user);
  const out = new Set();
  for (const key of effective) {
    if (CANONICAL_TO_DOT[key]) out.add(CANONICAL_TO_DOT[key]);
  }
  if (effective.has('manage_users')) out.add('users.suspend');
  if (effective.has('view_users')) out.add('roles.view');
  if (effective.has('moderate_content')) out.add('content.remove');
  return Array.from(out);
}

function hasPermission(user, permission) {
  if (!permission) return false;
  const roleKey = resolveGovernanceRole(user);
  if (roleKey === 'super_admin') return true;
  const normalized = normalizePermissionKey(permission);
  return getUserPermissions(user).has(normalized);
}

function hasAnyPermission(user, permissions = []) {
  if (!Array.isArray(permissions) || permissions.length === 0) return false;
  const roleKey = resolveGovernanceRole(user);
  if (roleKey === 'super_admin') return true;
  const effective = getUserPermissions(user);
  return permissions.some((perm) => effective.has(normalizePermissionKey(perm)));
}

function isAdminAccessUser(user) {
  return hasPermission(user, 'view_admin_dashboard');
}

/**
 * Validates role assignment & custom permission grants against privilege escalation.
 */
function canAssignRoleAndPermissions(actorUser, targetRole, customPermissions = [], targetUserId = null) {
  if (!hasPermission(actorUser, 'assign_roles')) {
    return { allowed: false, reason: 'Missing assign_roles (roles.manage) permission.' };
  }

  if (!GOVERNANCE_ROLES[targetRole]) {
    return { allowed: false, reason: `Unknown governance role: ${targetRole}` };
  }

  const actorRole = resolveGovernanceRole(actorUser);
  const actorId = String(actorUser?._id || actorUser?.id || '');
  if (targetUserId && actorId && String(targetUserId) === actorId && actorRole !== 'super_admin') {
    return {
      allowed: false,
      reason: 'Administrators cannot modify their own governance role or grant themselves custom permissions.',
    };
  }

  const actorRank = getRoleDefinition(actorRole).rank;
  const targetRank = getRoleDefinition(targetRole).rank;

  if (actorRole !== 'super_admin' && targetRank >= actorRank) {
    return {
      allowed: false,
      reason: 'Cannot assign a governance role equal to or higher than your own authority.',
    };
  }

  if (Array.isArray(customPermissions) && customPermissions.length > 0) {
    const actorPerms = getUserPermissions(actorUser);
    for (const rawPerm of customPermissions) {
      const perm = normalizePermissionKey(rawPerm);
      if (!VALID_PERMISSION_SET.has(perm)) {
        return { allowed: false, reason: `Invalid permission key: ${rawPerm}` };
      }
      if (actorRole !== 'super_admin' && !actorPerms.has(perm)) {
        return {
          allowed: false,
          reason: `Cannot grant permission '${rawPerm}' that you do not hold.`,
        };
      }
    }
  }

  return { allowed: true };
}

module.exports = {
  PERMISSION_CATALOG,
  ALL_PERMISSION_KEYS,
  VALID_PERMISSION_SET,
  DOT_TO_CANONICAL,
  CANONICAL_TO_DOT,
  GOVERNANCE_ROLES,
  GOVERNANCE_ROLE_KEYS,
  ADMIN_GOVERNANCE_ROLES,
  normalizePermissionKey,
  resolveGovernanceRole,
  getRoleDefinition,
  getUserPermissions,
  getDotPermissions,
  hasPermission,
  hasAnyPermission,
  isAdminAccessUser,
  canAssignRoleAndPermissions,
};
