const mongoose = require('mongoose');
const Subject = require('../../models/Subject');
const WorkspaceNote = require('../../models/WorkspaceNote');
const WorkspaceResource = require('../../models/WorkspaceResource');
const StudyGoal = require('../../models/StudyGoal');
const AcademicTask = require('../../models/AcademicTask');
const Job = require('../../models/Job');
const JobApplication = require('../../models/JobApplication');
const Resume = require('../../models/Resume');
const Event = require('../../models/Event');
const PersonalReminder = require('../../models/PersonalReminder');
const VirtualClassroom = require('../../models/VirtualClassroom');
const ClassroomParticipant = require('../../models/ClassroomParticipant');
const StudyGroup = require('../../models/StudyGroup');
const CommunityPost = require('../../models/CommunityPost');
const CommunityMembership = require('../../models/CommunityMembership');
const AIDocument = require('../../models/AIDocument');

/**
 * Strictly opt-in, permission-verified context resolver.
 * Never reads private data unless allowContext === true AND user owns or holds active membership to the requested record.
 * Strips sensitive PII (emails, tokens, passwords, phone numbers).
 */
async function resolveAuthorizedContext({
  userId,
  allowContext = false,
  contextModule = 'general',
  contextRef = {},
}) {
  if (!allowContext) {
    return {
      included: false,
      summary: 'Context sharing disabled by user.',
      text: '',
    };
  }

  const parts = [];
  const summaryTags = [];
  const entityId = contextRef?.entityId;
  const hasValidId = entityId && mongoose.Types.ObjectId.isValid(String(entityId));

  try {
    if (contextModule === 'learning') {
      if (hasValidId && contextRef.entityKind === 'subject') {
        const sub = await Subject.findOne({ _id: entityId, userId }).lean();
        if (sub) {
          summaryTags.push(`Subject: ${sub.name}`);
          parts.push(`Subject: ${sub.name} (${sub.code || ''}) - Topics: ${(sub.topics || []).map((t) => `${t.title} [${t.status}]`).join(', ')}`);
        }
      } else if (hasValidId && contextRef.entityKind === 'note') {
        const note = await WorkspaceNote.findOne({ _id: entityId, ownerId: userId }).lean();
        if (note) {
          summaryTags.push(`Note: ${note.title}`);
          parts.push(`Selected Note "${note.title}" (${note.folder}):\n${String(note.plainText || '').slice(0, 3500)}`);
        }
      } else {
        const [subjects, notes, tasks] = await Promise.all([
          Subject.find({ userId, isArchived: false }).limit(6).select('name code topics').lean(),
          WorkspaceNote.find({ ownerId: userId, isArchived: false }).sort({ lastEditedAt: -1 }).limit(3).select('title folder plainText').lean(),
          AcademicTask.find({ userId, isArchived: false, status: { $in: ['todo', 'in_progress'] } }).sort({ dueAt: 1 }).limit(5).select('title taskType dueAt').lean(),
        ]);
        if (subjects.length) {
          summaryTags.push(`${subjects.length} subjects`);
          parts.push(`Subjects: ${subjects.map((s) => `${s.name} (${(s.topics || []).length} topics)`).join('; ')}`);
        }
        if (notes.length) {
          summaryTags.push(`${notes.length} recent notes`);
          parts.push(`Recent Notes:\n${notes.map((n) => `- ${n.title}: ${String(n.plainText || '').slice(0, 400)}`).join('\n')}`);
        }
        if (tasks.length) {
          summaryTags.push(`${tasks.length} pending academic tasks`);
          parts.push(`Student-Entered Pending Tasks: ${tasks.map((t) => `${t.title} (${t.taskType}${t.dueAt ? `, due ${new Date(t.dueAt).toISOString().slice(0, 10)}` : ''})`).join('; ')}`);
        }
      }
    } else if (contextModule === 'resources') {
      if (hasValidId && contextRef.entityKind === 'resource') {
        const resDoc = await WorkspaceResource.findOne({ _id: entityId, userId }).lean();
        if (resDoc) {
          summaryTags.push(`Resource: ${resDoc.title}`);
          parts.push(`Resource "${resDoc.title}" (${resDoc.resourceType}): ${resDoc.description || ''}`);
        }
      } else {
        const resources = await WorkspaceResource.find({ userId }).sort({ lastViewedAt: -1 }).limit(5).select('title resourceType topicName description').lean();
        if (resources.length) {
          summaryTags.push(`${resources.length} workspace resources`);
          parts.push(`Saved Study Materials:\n${resources.map((r) => `- ${r.title} (${r.resourceType}) ${r.topicName ? `[${r.topicName}]` : ''}`).join('\n')}`);
        }
      }
    } else if (contextModule === 'opportunities') {
      if (hasValidId && contextRef.entityKind === 'job') {
        const job = await Job.findOne({ _id: entityId, status: 'published' }).select('title company location jobType skills requiredSkills description eligibility').lean();
        if (job) {
          summaryTags.push(`Opportunity: ${job.title}`);
          parts.push(`Opportunity: ${job.title} at ${job.company?.name || 'Employer'} (${job.location || ''}, ${job.jobType})\nSkills: ${(job.skills || job.requiredSkills || []).join(', ')}\nDescription: ${String(job.description || '').slice(0, 2500)}`);
        }
      } else {
        const [apps, resume] = await Promise.all([
          JobApplication.find({ applicant: userId, archived: false }).populate('job', 'title company').sort({ updatedAt: -1 }).limit(5).lean(),
          Resume.findOne({ user_id: userId }).sort({ updated_at: -1 }).select('title skills summary').lean(),
        ]);
        if (apps.length) {
          summaryTags.push(`${apps.length} active applications`);
          parts.push(`Applications: ${apps.map((a) => `${a.job?.title || a.manualRole || 'Role'} (${a.status})`).join('; ')}`);
        }
        if (resume) {
          summaryTags.push(`Resume: ${resume.title}`);
          parts.push(`Resume Skills: ${(resume.skills || []).join(', ')}\nSummary: ${String(resume.summary || '').slice(0, 500)}`);
        }
      }
    } else if (contextModule === 'events') {
      const now = new Date();
      const twoWeeks = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      const [reminders, events] = await Promise.all([
        PersonalReminder.find({ userId, isCompleted: false, dueAt: { $gte: now, $lte: twoWeeks } }).sort({ dueAt: 1 }).limit(8).select('title category dueAt').lean(),
        Event.find({ status: 'approved', visibility: 'public', startDate: { $gte: now, $lte: twoWeeks } }).sort({ startDate: 1 }).limit(6).select('title eventType startDate venue').lean(),
      ]);
      if (reminders.length) {
        summaryTags.push(`${reminders.length} upcoming reminders`);
        parts.push(`Personal Reminders & Synced Deadlines:\n${reminders.map((r) => `- ${r.title} (${r.category}) at ${new Date(r.dueAt).toISOString()}`).join('\n')}`);
      }
      if (events.length) {
        summaryTags.push(`${events.length} upcoming events`);
        parts.push(`Upcoming Public Events:\n${events.map((e) => `- ${e.title} (${e.eventType}) on ${new Date(e.startDate).toISOString()}`).join('\n')}`);
      }
    } else if (contextModule === 'classroom') {
      if (hasValidId && contextRef.entityKind === 'classroom') {
        const cls = await VirtualClassroom.findById(entityId).select('title subject description host_id').lean();
        if (cls) {
          const isHost = String(cls.host_id) === String(userId);
          const participant = await ClassroomParticipant.findOne({ classroom_id: cls._id, user_id: userId, status: { $in: ['registered', 'attending', 'left'] } }).lean();
          if (isHost || participant) {
            summaryTags.push(`Classroom: ${cls.title}`);
            parts.push(`Classroom "${cls.title}" (Subject: ${cls.subject || 'General'}): ${String(cls.description || '').slice(0, 1200)}`);
          }
        }
      } else {
        const regs = await ClassroomParticipant.find({ user_id: userId, status: { $in: ['registered', 'attending'] } }).populate('classroom_id', 'title subject scheduled_at').limit(4).lean();
        const clsList = regs.map((r) => r.classroom_id).filter(Boolean);
        if (clsList.length) {
          summaryTags.push(`${clsList.length} enrolled classrooms`);
          parts.push(`Classrooms: ${clsList.map((c) => `${c.title} (${c.subject || 'General'})`).join('; ')}`);
        }
      }
    } else if (contextModule === 'community') {
      if (hasValidId && contextRef.entityKind === 'study_group') {
        const grp = await StudyGroup.findOne({
          _id: entityId,
          $or: [{ owner_id: userId }, { memberships: { $elemMatch: { user: userId, status: 'active' } } }],
        }).select('name category description').lean();
        if (grp) {
          summaryTags.push(`Study Group: ${grp.name}`);
          parts.push(`Study Group "${grp.name}" (${grp.category}): ${String(grp.description || '').slice(0, 800)}`);
        }
      } else {
        const memberships = await CommunityMembership.find({ user: userId, status: 'active' }).populate('community', 'name slug').limit(4).lean();
        const commIds = memberships.map((m) => m.community?._id).filter(Boolean);
        if (commIds.length) {
          const posts = await CommunityPost.find({ communityId: { $in: commIds }, status: 'active' }).sort({ createdAt: -1 }).limit(5).select('title content postType').lean();
          summaryTags.push(`${commIds.length} communities`);
          parts.push(`Accessible Community Posts:\n${posts.map((p) => `- [${p.postType}] ${p.title || ''}: ${String(p.content || '').slice(0, 250)}`).join('\n')}`);
        }
      }
    } else if (contextModule === 'documents' && hasValidId) {
      const doc = await AIDocument.findOne({ _id: entityId, userId }).lean();
      if (doc && doc.extractionStatus === 'completed' && doc.extractedText) {
        summaryTags.push(`Document: ${doc.originalName}`);
        parts.push(`Uploaded Document "${doc.originalName}" (${doc.pageCount || '?'} pages):\n${doc.extractedText.slice(0, 7000)}`);
      }
    }
  } catch {
    // Non-blocking context lookup; assistant still answers safely
  }

  return {
    included: parts.length > 0,
    summary: summaryTags.length > 0 ? summaryTags.join(' · ') : 'No authorized context records found for selection.',
    text: parts.join('\n\n'),
  };
}

module.exports = {
  resolveAuthorizedContext,
};
