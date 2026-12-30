const mongoose = require('mongoose');
const StudyGoal = require('../../models/StudyGoal');
const WorkspaceNote = require('../../models/WorkspaceNote');
const AcademicTask = require('../../models/AcademicTask');
const PersonalReminder = require('../../models/PersonalReminder');
const FlashcardDeck = require('../../models/Flashcard');
const PreparationPlan = require('../../models/PreparationPlan');

/**
 * Validates and executes an explicitly confirmed StudentHub platform action.
 * Never mutates data without user confirmation; creates new notes rather than overwriting originals.
 */
async function executeConfirmedAction({ userId, action }) {
  const payload = action.payload || {};

  switch (action.actionType) {
    case 'add_learning_goal': {
      const title = String(payload.title || action.title || '').trim();
      if (!title) throw new Error('Goal title is required');
      const goal = new StudyGoal({
        userId,
        title,
        description: String(payload.description || 'Created via StudentHub AI (reviewed by user)').trim(),
        subjectId: mongoose.Types.ObjectId.isValid(payload.subjectId) ? payload.subjectId : null,
        planPeriod: ['daily', 'weekly', 'custom'].includes(payload.planPeriod) ? payload.planPeriod : 'weekly',
        priority: ['low', 'medium', 'high'].includes(payload.priority) ? payload.priority : 'medium',
        targetDate: payload.targetDate ? new Date(payload.targetDate) : new Date(Date.now() + 7 * 86400000),
        tasks: Array.isArray(payload.tasks)
          ? payload.tasks
              .filter((t) => t && String(t.title || '').trim())
              .map((t) => ({
                title: String(t.title).trim().slice(0, 180),
                priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
                status: 'pending',
                scheduledDate: t.dayOffset !== undefined
                  ? new Date(Date.now() + Number(t.dayOffset) * 86400000)
                  : new Date(),
                estimatedMinutes: Number(t.estimatedMinutes) || 45,
              }))
          : [],
      });
      await goal.save();
      return { entityKind: 'StudyGoal', entityId: goal._id, href: '/learning/planner', title: goal.title };
    }

    case 'create_study_task': {
      const taskTitle = String(payload.title || action.title || '').trim();
      if (!taskTitle) throw new Error('Study task title is required');

      let goal = null;
      if (payload.goalId && mongoose.Types.ObjectId.isValid(payload.goalId)) {
        goal = await StudyGoal.findOne({ _id: payload.goalId, userId });
      }
      if (!goal) {
        goal = await StudyGoal.findOne({ userId, status: 'active' }).sort({ updatedAt: -1 });
      }
      if (!goal) {
        goal = new StudyGoal({
          userId,
          title: payload.goalTitle || 'AI-Assisted Study Plan',
          planPeriod: 'weekly',
          tasks: [],
        });
      }

      const scheduledDate = payload.scheduledDate ? new Date(payload.scheduledDate) : new Date(Date.now() + 86400000);
      const reminder = await PersonalReminder.create({
        userId,
        title: `Study Task: ${taskTitle}`,
        description: `Goal: ${goal.title}`,
        category: 'study_session',
        dueAt: scheduledDate,
        linkedEntity: { kind: 'study_task', entityId: goal._id },
      });

      goal.tasks.push({
        title: taskTitle,
        priority: ['low', 'medium', 'high'].includes(payload.priority) ? payload.priority : 'medium',
        status: 'pending',
        scheduledDate,
        estimatedMinutes: Number(payload.estimatedMinutes) || 45,
        reminderId: reminder._id,
      });
      await goal.save();

      return { entityKind: 'StudyGoal', entityId: goal._id, href: '/learning/planner', title: taskTitle };
    }

    case 'save_workspace_note': {
      const title = String(payload.title || action.title || 'AI Study Notes Draft').trim();
      const rawContent = String(payload.content || '').trim();
      if (!rawContent) throw new Error('Note content is required');

      // Always create a brand-new WorkspaceNote (never overwrite existing student notes)
      const note = await WorkspaceNote.create({
        ownerId: userId,
        title: title.startsWith('[AI Draft]') ? title : `[AI Draft] ${title}`.slice(0, 220),
        content: rawContent.startsWith('<') ? rawContent : `<p>${rawContent.replace(/\n/g, '</p><p>')}</p>`,
        plainText: rawContent.replace(/<[^>]+>/g, ' ').slice(0, 90000),
        folder: String(payload.folder || 'AI Generated').trim(),
        tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 8) : ['ai-generated'],
        subjectId: mongoose.Types.ObjectId.isValid(payload.subjectId) ? payload.subjectId : null,
      });
      return { entityKind: 'WorkspaceNote', entityId: note._id, href: `/learning/notes?noteId=${note._id}`, title: note.title };
    }

    case 'create_flashcards': {
      const deckTitle = String(payload.title || action.title || 'AI Flashcards Deck').trim();
      const cards = Array.isArray(payload.cards)
        ? payload.cards
            .filter((c) => c && c.front && c.back)
            .slice(0, 30)
            .map((c, idx) => ({
              front: String(c.front).trim(),
              back: String(c.back).trim(),
              hint: String(c.hint || '').trim(),
              position: idx,
            }))
        : [];
      if (cards.length === 0) throw new Error('At least one flashcard is required');

      const deck = await FlashcardDeck.create({
        user_id: userId,
        title: deckTitle,
        description: 'AI-generated flashcards reviewed by student.',
        category: String(payload.category || 'Study Workspace').trim(),
        is_public: false,
        cards,
      });
      return { entityKind: 'FlashcardDeck', entityId: deck._id, href: '/learning/notes', title: deck.title, cardCount: cards.length };
    }

    case 'add_academic_task': {
      const title = String(payload.title || action.title || '').trim();
      if (!title) throw new Error('Academic task title is required');
      const dueAt = payload.dueAt ? new Date(payload.dueAt) : null;
      const task = new AcademicTask({
        userId,
        title,
        description: String(payload.description || '').trim(),
        taskType: ['assignment', 'lab', 'project', 'exam', 'quiz', 'presentation', 'reading'].includes(payload.taskType)
          ? payload.taskType
          : 'assignment',
        priority: ['low', 'medium', 'high'].includes(payload.priority) ? payload.priority : 'medium',
        dueAt,
        sourceLabel: 'student_entered',
        subjectId: mongoose.Types.ObjectId.isValid(payload.subjectId) ? payload.subjectId : null,
      });
      if (dueAt) {
        const rem = await PersonalReminder.create({
          userId,
          title: task.title,
          description: 'Student-entered academic task (confirmed from AI assistant)',
          category: 'assignment',
          dueAt,
          linkedEntity: { kind: 'academic_task', entityId: task._id },
        });
        task.reminderId = rem._id;
      }
      await task.save();
      return { entityKind: 'AcademicTask', entityId: task._id, href: '/learning/tasks', title: task.title };
    }

    case 'add_calendar_reminder': {
      const title = String(payload.title || action.title || '').trim();
      if (!title) throw new Error('Reminder title is required');
      const dueAt = payload.dueAt ? new Date(payload.dueAt) : new Date(Date.now() + 86400000);
      const reminder = await PersonalReminder.create({
        userId,
        title,
        description: String(payload.description || 'Added via StudentHub AI').trim(),
        category: payload.category || 'study_session',
        dueAt,
      });
      return { entityKind: 'PersonalReminder', entityId: reminder._id, href: '/calendar', title: reminder.title };
    }

    case 'draft_application_note': {
      const title = String(payload.title || action.title || 'Interview Prep Checklist').trim();
      const tasks = Array.isArray(payload.tasks)
        ? payload.tasks.map((t) => ({ title: String(t).trim().slice(0, 180) })).filter((t) => t.title)
        : [];
      const plan = await PreparationPlan.create({
        userId,
        title,
        category: String(payload.category || 'Interview Prep').trim(),
        description: String(payload.description || 'AI-assisted interview prep plan').trim(),
        tasks,
      });
      return { entityKind: 'PreparationPlan', entityId: plan._id, href: '/career/preparation', title: plan.title };
    }

    default:
      throw new Error(`Unsupported action type: ${action.actionType}`);
  }
}

module.exports = {
  executeConfirmedAction,
};
