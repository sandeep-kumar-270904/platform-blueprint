const crypto = require('crypto');
const Community = require('../models/Community');
const CommunityMembership = require('../models/CommunityMembership');
const StudyGroup = require('../models/StudyGroup');
const Team = require('../models/Team');
const TeamMember = require('../models/TeamMember');
const EventRegistration = require('../models/EventRegistration');
const { getJwtSecret } = require('../config/secrets');
const { toIdString } = require('./socialPrivacyService');
const { hasPermission } = require('../config/rbac');

const EVENT_CATEGORIES = [
  { id: 'hackathon', label: 'Hackathons', group: 'Tech' },
  { id: 'competition', label: 'Coding & Competitions', group: 'Tech' },
  { id: 'coding_contest', label: 'Coding Contests', group: 'Tech' },
  { id: 'workshop', label: 'Technical Workshops', group: 'Learning' },
  { id: 'seminar', label: 'Seminars', group: 'Learning' },
  { id: 'webinar', label: 'Webinars', group: 'Learning' },
  { id: 'conference', label: 'Conferences', group: 'Learning' },
  { id: 'career_event', label: 'Career Events', group: 'Career' },
  { id: 'placement_prep', label: 'Placement Preparation', group: 'Career' },
  { id: 'networking', label: 'Networking', group: 'Community' },
  { id: 'study_session', label: 'Study Sessions', group: 'Learning' },
  { id: 'community_meetup', label: 'Community Meetups', group: 'Community' },
  { id: 'college_activity', label: 'College Activities', group: 'Campus' },
  { id: 'cultural_activity', label: 'Cultural Activities', group: 'Campus' },
  { id: 'team_meeting', label: 'Team Meetings', group: 'Projects' },
  { id: 'tech_event', label: 'Tech Events', group: 'Tech' },
  { id: 'other', label: 'Other', group: 'General' },
];

const SAFE_URL_REGEX = /^https?:\/\/.+/i;
function isSafeUrlOrNull(val) {
  if (!val || typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function isOrganizerOrCoHost(event, user) {
  if (!event || !user) return false;
  const userId = String(user.id || user._id || '');
  if (!userId) return false;
  if (user.role === 'admin' || hasPermission(user, 'manage_events')) return true;
  if (toIdString(event.hostedBy) === userId) return true;
  if (Array.isArray(event.coOrganizers) && event.coOrganizers.some((id) => toIdString(id) === userId)) return true;
  return false;
}

function isEventStaff(event, user) {
  if (isOrganizerOrCoHost(event, user)) return true;
  if (!event || !user) return false;
  const userId = String(user.id || user._id || '');
  return Array.isArray(event.moderators) && event.moderators.some((id) => toIdString(id) === userId);
}

async function getUserScopedContextIds(userId) {
  if (!userId) {
    return { communityIds: [], groupIds: [], teamIds: [], registeredEventIds: [] };
  }
  const [commMems, groups, ownedTeams, teamMems, eventRegs] = await Promise.all([
    CommunityMembership.find({ user: userId, status: 'active' }).select('community').lean(),
    StudyGroup.find({ memberships: { $elemMatch: { user: userId, status: 'active' } } }).select('_id').lean(),
    Team.find({ creator_id: userId }).select('_id').lean(),
    TeamMember.find({ user_id: userId }).select('team_id').lean(),
    EventRegistration.find({
      userId,
      status: { $in: ['registered', 'approved', 'pending', 'waitlisted', 'attended'] },
    }).select('eventId').lean(),
  ]);
  const teamSet = new Set([
    ...ownedTeams.map((t) => t._id.toString()),
    ...teamMems.map((tm) => tm.team_id?.toString()).filter(Boolean),
  ]);
  return {
    communityIds: commMems.map((m) => m.community.toString()),
    groupIds: groups.map((g) => g._id.toString()),
    teamIds: Array.from(teamSet),
    registeredEventIds: eventRegs.map((r) => r.eventId.toString()),
  };
}

async function canUserViewEvent(event, user) {
  if (!event) return false;
  if (isEventStaff(event, user)) return true;
  if (event.draft || event.lifecycleStatus === 'draft') return false;
  if (event.status === 'rejected') return false;
  if (!['approved', 'cancelled'].includes(event.status)) return false;

  const visibility = event.visibility || 'public';
  if (visibility === 'public') return true;
  if (!user) return false;

  const userId = String(user.id || user._id);
  const hasReg = await EventRegistration.exists({ eventId: event._id, userId });
  if (hasReg) return true;

  if (visibility === 'community' && event.communityId) {
    const commId = toIdString(event.communityId);
    const [mem, comm] = await Promise.all([
      CommunityMembership.exists({ community: commId, user: userId, status: 'active' }),
      Community.findById(commId).select('owner').lean(),
    ]);
    return Boolean(mem || (comm && toIdString(comm.owner) === userId));
  }

  if (visibility === 'group' && event.studyGroupId) {
    const grpId = toIdString(event.studyGroupId);
    const grp = await StudyGroup.findOne({
      _id: grpId,
      $or: [{ owner_id: userId }, { memberships: { $elemMatch: { user: userId, status: 'active' } } }],
    }).select('_id').lean();
    return Boolean(grp);
  }

  if (visibility === 'invite_only') {
    const Invite = require('../models/Invite');
    const invited = await Invite.exists({
      type: 'event',
      event: event._id,
      targetUser: userId,
      status: { $in: ['pending', 'accepted'] },
    });
    return Boolean(invited);
  }

  if (visibility === 'college' && event.hostCollegeId) {
    return true;
  }

  return false;
}

function getEventHmacSecret(event) {
  const secretBase = event.checkInSecret || event._id.toString();
  return crypto.createHmac('sha256', getJwtSecret()).update(`event_checkin:${secretBase}`).digest('hex');
}

function issueEventTicketToken(event, registration) {
  const eventId = event._id.toString();
  const regId = registration._id.toString();
  const userId = toIdString(registration.userId);
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = `${eventId}.${regId}.${userId}.${issuedAt}`;
  const sig = crypto.createHmac('sha256', getEventHmacSecret(event)).update(payload).digest('hex').slice(0, 24);
  return `sh_evt.${payload}.${sig}`;
}

function verifyEventTicketToken(event, tokenStr) {
  if (!tokenStr || typeof tokenStr !== 'string') return { valid: false, reason: 'Missing ticket token' };
  const parts = tokenStr.trim().split('.');
  if (parts.length !== 6 || parts[0] !== 'sh_evt') {
    return { valid: false, reason: 'Invalid ticket QR format' };
  }
  const [, eventId, regId, userId, issuedAtStr, providedSig] = parts;
  if (eventId !== event._id.toString()) {
    return { valid: false, reason: 'Ticket belongs to a different event' };
  }
  const payload = `${eventId}.${regId}.${userId}.${issuedAtStr}`;
  const expectedSig = crypto.createHmac('sha256', getEventHmacSecret(event)).update(payload).digest('hex').slice(0, 24);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Tampered or forged ticket token' };
  }
  return { valid: true, eventId, registrationId: regId, userId };
}

function combineDateAndTime(dateVal, timeStr) {
  if (!dateVal) return null;
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;
  if (timeStr && /^\d{1,2}:\d{2}/.test(timeStr)) {
    const [hh, mm] = timeStr.split(':').map((n) => parseInt(n, 10));
    const clone = new Date(d);
    clone.setHours(Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0, 0, 0);
    return clone;
  }
  return d;
}

module.exports = {
  EVENT_CATEGORIES,
  SAFE_URL_REGEX,
  isSafeUrlOrNull,
  isOrganizerOrCoHost,
  isEventStaff,
  getUserScopedContextIds,
  canUserViewEvent,
  issueEventTicketToken,
  verifyEventTicketToken,
  combineDateAndTime,
};
