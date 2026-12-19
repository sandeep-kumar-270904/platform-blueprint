const Team = require('../models/Team');
const TeamApplication = require('../models/TeamApplication');
const TeamMessage = require('../models/TeamMessage');
const { isValidObjectId, isNonEmptyString } = require('./socketSecurity');

async function verifyTeamAccess(teamId, userId) {
  if (!isValidObjectId(teamId) || !isValidObjectId(userId)) {
    return { allowed: false, reason: 'Invalid team or user identifier' };
  }
  const team = await Team.findById(teamId);
  if (!team) {
    return { allowed: false, reason: 'Team not found' };
  }
  if (team.creator.toString() === userId) {
    return { allowed: true, team };
  }
  const applicant = await TeamApplication.findOne({ team: teamId, applicant: userId, status: 'accepted' });
  if (applicant) {
    return { allowed: true, team };
  }
  return { allowed: false, reason: 'Unauthorized access to team chat' };
}

module.exports = function (io, socket) {
  const userId = socket.authUser?.id;

  socket.on('join_team_room', async (payload = {}) => {
    const teamId = typeof payload === 'string' ? payload : payload?.teamId;
    if (!userId) return socket.emit('team_chat_error', { message: 'Authentication required' });

    try {
      const check = await verifyTeamAccess(teamId, userId);
      if (!check.allowed) {
        return socket.emit('team_chat_error', { message: check.reason });
      }

      const roomName = `team_${teamId}`;
      socket.join(roomName);
      socket.emit('team_room_joined', { teamId });
    } catch (err) {
      socket.emit('team_chat_error', { message: 'Failed to join team chat' });
    }
  });

  socket.on('leave_team_room', (payload = {}) => {
    const teamId = typeof payload === 'string' ? payload : payload?.teamId;
    if (!isValidObjectId(teamId)) return;
    socket.leave(`team_${teamId}`);
  });

  socket.on('send_team_message', async (payload = {}) => {
    if (!userId) return socket.emit('team_chat_error', { message: 'Authentication required' });
    const { teamId, content, type = 'text', attachments = [] } = payload || {};

    if (!isValidObjectId(teamId) || !isNonEmptyString(content, 5000)) {
      return socket.emit('team_chat_error', { message: 'Invalid team message payload' });
    }
    const allowedTypes = ['text', 'file', 'image', 'system'];
    const safeType = allowedTypes.includes(type) ? type : 'text';
    const safeAttachments = Array.isArray(attachments) ? attachments.slice(0, 5) : [];

    try {
      const check = await verifyTeamAccess(teamId, userId);
      if (!check.allowed) {
        return socket.emit('team_chat_error', { message: check.reason });
      }

      const message = new TeamMessage({
        team: teamId,
        sender: userId,
        content: content.trim(),
        type: safeType,
        attachments: safeAttachments,
        readBy: [{ user: userId, readAt: Date.now() }]
      });

      await message.save();
      const populatedMessage = await message.populate('sender', 'username full_name avatar_url');

      io.to(`team_${teamId}`).emit('new_team_message', populatedMessage);
    } catch (err) {
      socket.emit('team_chat_error', { message: 'Failed to send team message' });
    }
  });

  socket.on('mark_team_read', async (payload = {}) => {
    if (!userId) return;
    const { messageId } = payload || {};
    if (!isValidObjectId(messageId)) return;

    try {
      const message = await TeamMessage.findById(messageId);
      if (!message) return;

      const check = await verifyTeamAccess(message.team.toString(), userId);
      if (!check.allowed) return;

      const alreadyRead = message.readBy.some((r) => r.user.toString() === userId);
      if (!alreadyRead) {
        message.readBy.push({ user: userId, readAt: Date.now() });
        await message.save();
      }
    } catch (err) {
      // ignore error without crashing socket
    }
  });
};
