const SkillCircle = require('../models/SkillCircle');
const SkillCircleMessage = require('../models/SkillCircleMessage');
const { isValidObjectId, isNonEmptyString } = require('./socketSecurity');

async function verifyCircleMembership(circleId, userId) {
  if (!isValidObjectId(circleId) || !isValidObjectId(userId)) {
    return { allowed: false, reason: 'Invalid circle or user identifier' };
  }
  const circle = await SkillCircle.findById(circleId);
  if (!circle) {
    return { allowed: false, reason: 'Circle not found' };
  }
  const isMember = Array.isArray(circle.members) && circle.members.some((m) => m.toString() === userId);
  if (!isMember) {
    return { allowed: false, reason: 'Unauthorized access to circle chat' };
  }
  return { allowed: true, circle };
}

module.exports = function (io, socket) {
  const userId = socket.authUser?.id;

  socket.on('join_circle_room', async (payload = {}) => {
    if (!userId) return socket.emit('circle_chat_error', { message: 'Authentication required' });
    const circleId = typeof payload === 'string' ? payload : payload?.circleId;

    try {
      const check = await verifyCircleMembership(circleId, userId);
      if (!check.allowed) {
        return socket.emit('circle_chat_error', { message: check.reason });
      }

      const roomName = `circle_${circleId}`;
      socket.join(roomName);
      socket.emit('circle_room_joined', { circleId });
    } catch (err) {
      socket.emit('circle_chat_error', { message: 'Failed to join circle room' });
    }
  });

  socket.on('leave_circle_room', (payload = {}) => {
    const circleId = typeof payload === 'string' ? payload : payload?.circleId;
    if (!isValidObjectId(circleId)) return;
    socket.leave(`circle_${circleId}`);
  });

  socket.on('send_circle_message', async (payload = {}) => {
    if (!userId) return socket.emit('circle_chat_error', { message: 'Authentication required' });
    const { circleId, content } = payload || {};

    if (!isValidObjectId(circleId) || !isNonEmptyString(content, 5000)) {
      return socket.emit('circle_chat_error', { message: 'Invalid circle message payload' });
    }

    try {
      const check = await verifyCircleMembership(circleId, userId);
      if (!check.allowed) {
        return socket.emit('circle_chat_error', { message: check.reason });
      }

      const message = new SkillCircleMessage({
        circle: circleId,
        sender: userId,
        content: content.trim()
      });

      await message.save();
      const populatedMessage = await message.populate('sender', 'username full_name avatar_url');

      io.to(`circle_${circleId}`).emit('new_circle_message', populatedMessage);
    } catch (err) {
      socket.emit('circle_chat_error', { message: 'Failed to send circle message' });
    }
  });
};
