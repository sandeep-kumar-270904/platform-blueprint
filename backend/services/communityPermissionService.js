const ROLE_RANK = {
  member: 1,
  moderator: 2,
  admin: 3,
  owner: 4
};

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getMemberRole(membership, community, userId) {
  if (!userId || !community) return null;
  if (community.owner && community.owner.toString() === String(userId)) {
    return 'owner';
  }
  if (!membership || membership.status !== 'active') return null;
  return membership.role || 'member';
}

function hasRoleAtLeast(role, requiredRole) {
  if (!role) return false;
  return (ROLE_RANK[role] || 0) >= (ROLE_RANK[requiredRole] || 99);
}

function canEditCommunitySettings(role) {
  return role === 'owner' || role === 'admin';
}

function canManageSpaces(role, community) {
  if (!role) return false;
  if (role === 'owner' || role === 'admin') return true;
  if (role === 'moderator') {
    return Boolean(community?.permissionsConfig?.moderatorsCanManageSpaces);
  }
  return false;
}

function canManageMembers(role, community, targetRole = 'member') {
  if (!role) return false;
  if (role === 'owner') return targetRole !== 'owner';
  if (role === 'admin') return ['member', 'moderator'].includes(targetRole);
  if (role === 'moderator') {
    return Boolean(community?.permissionsConfig?.moderatorsCanApproveMembers) && targetRole === 'member';
  }
  return false;
}

function canModerateContent(role) {
  return ['owner', 'admin', 'moderator'].includes(role);
}

function canAccessCommunityWorkspace(community, membership, { isValidInvite = false, isPlatformAdmin = false } = {}) {
  if (!community) return false;
  if (isPlatformAdmin) return true;
  if (membership?.status === 'banned') return false;
  if (community.visibility === 'public') return true;
  if (membership && membership.status === 'active') return true;
  if (community.visibility === 'unlisted' && isValidInvite) return true;
  return false;
}

function canAccessSpace(space, community, membership, userId) {
  if (!space || !community) return false;
  if (membership?.status === 'banned') return false;

  const role = getMemberRole(membership, community, userId);

  // Archived spaces are visible only to staff (owner/admin/mod) for restoration
  if (space.isArchived && !canManageSpaces(role, community)) {
    return false;
  }

  // Non-public community requires active membership
  if (community.visibility !== 'public' && !role) {
    return false;
  }

  if (space.visibility === 'all_members') {
    // Public community non-members can read open/all_members spaces in preview
    return true;
  }

  // Restricted space visibility always requires active community membership
  if (!role) return false;

  if (space.visibility === 'roles') {
    const allowed = Array.isArray(space.allowedRoles) ? space.allowedRoles : [];
    return role === 'owner' || allowed.includes(role);
  }

  if (space.visibility === 'explicit') {
    if (role === 'owner' || role === 'admin') return true;
    const allowedIds = (space.allowedMembers || []).map((id) => id.toString());
    return allowedIds.includes(String(userId));
  }

  return false;
}

function canPostInSpace(space, community, membership, userId) {
  if (!space || space.isArchived) return { allowed: false, reason: 'This space is archived and read-only.' };
  const role = getMemberRole(membership, community, userId);
  if (!role) {
    return { allowed: false, reason: 'Join this community as an active member to post here.' };
  }
  if (!canAccessSpace(space, community, membership, userId)) {
    return { allowed: false, reason: 'You do not have permission to access this space.' };
  }
  if (space.postingPermission === 'staff_only' && !canModerateContent(role)) {
    return { allowed: false, reason: 'Only community owners, admins, and moderators can post in this space.' };
  }
  return { allowed: true };
}

function extractMentionUsernames(text) {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(/(?:^|\s)@([a-zA-Z0-9_.-]{2,32})/g) || [];
  return [...new Set(matches.map((m) => m.trim().slice(1).toLowerCase()))];
}

module.exports = {
  ROLE_RANK,
  slugify,
  isSafeHttpUrl,
  getMemberRole,
  hasRoleAtLeast,
  canEditCommunitySettings,
  canManageSpaces,
  canManageMembers,
  canModerateContent,
  canAccessCommunityWorkspace,
  canAccessSpace,
  canPostInSpace,
  extractMentionUsernames
};
