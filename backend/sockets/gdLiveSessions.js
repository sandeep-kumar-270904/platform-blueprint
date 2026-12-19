const GDLiveSession = require('../models/GDLiveSession');
const StudyGroup = require('../models/StudyGroup');
const { isValidObjectId, isNonEmptyString } = require('./socketSecurity');

async function verifyGDAccess(sessionId, userId) {
  if (!isValidObjectId(sessionId) || !isValidObjectId(userId)) {
    return { allowed: false, reason: 'Invalid session or user identifier' };
  }
  const session = await GDLiveSession.findById(sessionId).populate('quizId');
  if (!session) {
    return { allowed: false, reason: 'Session not found' };
  }

  const isCreator = session.creator?.toString() === userId;
  const isRsvped = Array.isArray(session.rsvps) && session.rsvps.some((r) => r.user?.toString() === userId);
  let isGroupMember = false;
  if (session.studyGroup) {
    const group = await StudyGroup.findById(session.studyGroup);
    if (group) {
      isGroupMember =
        group.owner_id?.toString() === userId ||
        (Array.isArray(group.memberships) &&
          group.memberships.some((m) => m.user?.toString() === userId && m.status === 'active'));
    }
  }

  if (!isCreator && !isRsvped && !isGroupMember) {
    return { allowed: false, reason: 'Unauthorized access to GD session' };
  }

  return { allowed: true, session, isCreator };
}

module.exports = (io, socket) => {
  const userId = socket.authUser?.id;

  socket.on('join_gd_session', async (payload = {}) => {
    if (!userId) return socket.emit('gdError', { message: 'Authentication required' });
    const sessionId = typeof payload === 'string' ? payload : payload?.sessionId;

    try {
      const check = await verifyGDAccess(sessionId, userId);
      if (!check.allowed) {
        return socket.emit('gdError', { message: check.reason });
      }

      const { session } = check;
      socket.join(`gdSession_${sessionId}`);

      if (session.mode === 'collaborative_quiz' && session.quizId) {
        const quizObj = session.quizId.toObject();
        quizObj.questions.forEach((q) => {
          delete q.correctOptionIndex;
          delete q.explanation;
        });
        socket.emit('gdQuizState', { quiz: quizObj });
      }
    } catch (e) {
      socket.emit('gdError', { message: 'Failed to join GD session' });
    }
  });

  socket.on('gd_vote_option', (payload = {}) => {
    if (!userId) return;
    const { sessionId, questionIndex, optionIndex } = payload || {};
    if (
      !isValidObjectId(sessionId) ||
      !socket.rooms.has(`gdSession_${sessionId}`) ||
      !Number.isInteger(questionIndex) ||
      questionIndex < 0 ||
      !Number.isInteger(optionIndex) ||
      optionIndex < 0
    ) {
      return socket.emit('gdError', { message: 'Unauthorized or invalid vote payload' });
    }
    io.to(`gdSession_${sessionId}`).emit('gd_user_voted', { userId, questionIndex, optionIndex });
  });

  socket.on('gd_host_advance', async (payload = {}) => {
    if (!userId) return;
    const { sessionId, nextIndex } = payload || {};
    if (!isValidObjectId(sessionId) || !Number.isInteger(nextIndex) || nextIndex < 0) {
      return socket.emit('gdError', { message: 'Invalid advance payload' });
    }

    try {
      const session = await GDLiveSession.findById(sessionId);
      if (!session || session.creator?.toString() !== userId) {
        return socket.emit('gdError', { message: 'Only the session creator can advance questions' });
      }
      io.to(`gdSession_${sessionId}`).emit('gd_question_advanced', { nextIndex });
    } catch (e) {
      socket.emit('gdError', { message: 'Failed to advance GD question' });
    }
  });

  socket.on('gd_chat_message', (payload = {}) => {
    if (!userId) return;
    const { sessionId, text } = payload || {};
    if (!isValidObjectId(sessionId) || !socket.rooms.has(`gdSession_${sessionId}`) || !isNonEmptyString(text, 2000)) {
      return socket.emit('gdError', { message: 'Unauthorized or invalid chat message' });
    }
    const senderName = socket.authUser.full_name || socket.authUser.username || 'Participant';
    io.to(`gdSession_${sessionId}`).emit('gd_chat_received', {
      userId,
      user: senderName,
      text: text.trim(),
      timestamp: new Date()
    });
  });
};
