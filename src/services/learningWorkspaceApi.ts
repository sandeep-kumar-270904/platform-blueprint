import api from '@/lib/api';

export interface SubjectTopic {
  _id: string;
  title: string;
  chapter?: string;
  description?: string;
  status: 'pending' | 'in_progress' | 'completed';
  order: number;
  completedAt?: string | null;
}

export interface SubjectProgressSummary {
  totalTopics: number;
  completedTopics: number;
  inProgressTopics?: number;
  pendingTopics?: number;
  calculatedPercent: number;
  manualProgressOverride: number | null;
  progressSource: 'user_entered' | 'calculated';
}

export interface SubjectItem {
  _id: string;
  name: string;
  code?: string;
  semester?: string;
  courseType: 'academic' | 'personal' | 'independent';
  instructor?: string;
  credits?: number | null;
  description?: string;
  accentColor?: string;
  topics: SubjectTopic[];
  studyGroupIds?: Array<{ _id: string; name: string; category?: string; privacy?: string }>;
  manualProgressOverride?: number | null;
  isArchived: boolean;
  lastAccessedAt?: string;
  progressSummary: SubjectProgressSummary;
}

export interface WorkspaceNoteItem {
  _id: string;
  ownerId: string | { _id: string; full_name?: string; username?: string; avatar_url?: string };
  title: string;
  content: string;
  plainText?: string;
  folder: string;
  collectionName?: string;
  tags: string[];
  subjectId?: { _id: string; name: string; code?: string; accentColor?: string } | null;
  topicId?: string | null;
  linkedResourceId?: { _id: string; title: string; url?: string; resourceType?: string } | null;
  linkedGoalId?: { _id: string; title: string } | null;
  isPinned: boolean;
  isBookmarked: boolean;
  isArchived: boolean;
  revision: number;
  lastEditedAt?: string;
  lastOpenedAt?: string;
  attachments?: Array<{ docId: string; originalName: string; mimeType: string; size: number }>;
  sharedWithGroups?: Array<{
    groupId: { _id: string; name: string; category?: string } | string;
    sharedAt: string;
  }>;
}

export interface WorkspaceResourceItem {
  _id: string;
  sourceKind: 'learning_resource' | 'community_resource' | 'personal_link' | 'uploaded_file';
  learningResourceId?: any;
  title: string;
  description?: string;
  url?: string;
  resourceType: 'pdf' | 'notes' | 'presentation' | 'video' | 'documentation' | 'website' | 'practice';
  subjectId?: { _id: string; name: string; code?: string; accentColor?: string } | null;
  topicName?: string;
  semester?: string;
  difficulty?: string;
  contributorName?: string;
  sourceLabel?: string;
  collectionName: string;
  tags: string[];
  isBookmarked: boolean;
  lastViewedAt?: string | null;
  viewCount: number;
}

export interface StudyTaskItem {
  _id: string;
  title: string;
  subjectId?: string | null;
  topicTitle?: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
  scheduledDate?: string | null;
  dueAt?: string | null;
  estimatedMinutes?: number | null;
  reminderId?: string | null;
  goalId?: string;
  goalTitle?: string;
  planPeriod?: string;
  subject?: { _id: string; name: string; code?: string; accentColor?: string } | null;
  effectiveDate?: string | null;
}

export interface StudyGoalItem {
  _id: string;
  title: string;
  description?: string;
  subjectId?: { _id: string; name: string; code?: string; accentColor?: string } | null;
  planPeriod: 'daily' | 'weekly' | 'custom';
  priority: 'low' | 'medium' | 'high';
  targetDate?: string | null;
  status: 'active' | 'paused' | 'completed' | 'archived';
  tasks: StudyTaskItem[];
  progressSummary?: {
    totalTasks: number;
    completedTasks: number;
    calculatedPercent: number;
  };
}

export interface AcademicTaskItem {
  _id: string;
  title: string;
  description?: string;
  taskType: 'assignment' | 'project' | 'lab' | 'exam' | 'quiz' | 'presentation' | 'reading';
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'in_progress' | 'submitted' | 'completed';
  dueAt?: string | null;
  sourceLabel: string;
  subjectId?: { _id: string; name: string; code?: string; semester?: string; accentColor?: string } | null;
  subtasks: Array<{ _id: string; title: string; completed: boolean }>;
  attachments?: Array<{ docId: string; originalName: string; mimeType: string; size: number }>;
  isArchived: boolean;
}

export const learningWorkspaceApi = {
  // Overview & Progress
  getOverview: () => api.get('/learning-workspace/overview').then((r) => r.data),
  getProgressAnalytics: () => api.get('/learning-workspace/progress').then((r) => r.data),

  // Subjects
  listSubjects: (params?: Record<string, string>) =>
    api.get('/subjects', { params }).then((r) => r.data as { subjects: SubjectItem[]; semesters: string[] }),
  createSubject: (payload: any) =>
    api.post('/subjects', payload).then((r) => r.data as { subject: SubjectItem }),
  getSubject: (id: string) => api.get(`/subjects/${id}`).then((r) => r.data),
  updateSubject: (id: string, payload: any) =>
    api.put(`/subjects/${id}`, payload).then((r) => r.data as { subject: SubjectItem }),
  archiveOrDeleteSubject: (id: string, permanent = false) =>
    api.delete(`/subjects/${id}`, { params: permanent ? { mode: 'permanent' } : {} }).then((r) => r.data),
  addSubjectTopic: (id: string, payload: any) =>
    api.post(`/subjects/${id}/topics`, payload).then((r) => r.data as { subject: SubjectItem }),
  updateSubjectTopic: (id: string, topicId: string, payload: any) =>
    api.patch(`/subjects/${id}/topics/${topicId}`, payload).then((r) => r.data as { subject: SubjectItem }),
  deleteSubjectTopic: (id: string, topicId: string) =>
    api.delete(`/subjects/${id}/topics/${topicId}`).then((r) => r.data as { subject: SubjectItem }),

  // Notes
  listNotes: (params?: Record<string, string>) =>
    api.get('/workspace-notes', { params }).then((r) => r.data),
  createNote: (payload: any) =>
    api.post('/workspace-notes', payload).then((r) => r.data as { note: WorkspaceNoteItem }),
  getNote: (id: string) =>
    api.get(`/workspace-notes/${id}`).then((r) => r.data as { note: WorkspaceNoteItem }),
  updateNote: (id: string, payload: any) =>
    api.put(`/workspace-notes/${id}`, payload).then((r) => r.data),
  archiveNote: (id: string) =>
    api.patch(`/workspace-notes/${id}/archive`).then((r) => r.data),
  restoreNote: (id: string) =>
    api.patch(`/workspace-notes/${id}/restore`).then((r) => r.data),
  deleteNote: (id: string) =>
    api.delete(`/workspace-notes/${id}`).then((r) => r.data),
  uploadNoteAttachment: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post(`/workspace-notes/${id}/attachments`, fd).then((r) => r.data);
  },
  downloadNoteAttachment: async (noteId: string, docId: string, fileName: string) => {
    const res = await api.get(`/workspace-notes/${noteId}/attachments/${docId}/download`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.URL.revokeObjectURL(url);
  },
  shareNoteWithGroup: (id: string, studyGroupId: string) =>
    api.post(`/workspace-notes/${id}/share`, { studyGroupId }).then((r) => r.data),
  unshareNoteWithGroup: (id: string, groupId: string) =>
    api.delete(`/workspace-notes/${id}/share/${groupId}`).then((r) => r.data),

  // Resources
  browseCatalog: (params?: Record<string, string>) =>
    api.get('/workspace-resources/catalog', { params }).then((r) => r.data),
  listResources: (params?: Record<string, string>) =>
    api.get('/workspace-resources', { params }).then((r) => r.data),
  saveResource: (payload: any) =>
    api.post('/workspace-resources', payload).then((r) => r.data),
  updateResource: (id: string, payload: any) =>
    api.patch(`/workspace-resources/${id}`, payload).then((r) => r.data),
  recordResourceView: (id: string) =>
    api.post(`/workspace-resources/${id}/view`).then((r) => r.data),
  deleteResource: (id: string) =>
    api.delete(`/workspace-resources/${id}`).then((r) => r.data),

  // Study Planner & Sessions
  getPlanner: (params?: Record<string, string>) =>
    api.get('/study-planner', { params }).then((r) => r.data as { goals: StudyGoalItem[]; tasks: StudyTaskItem[] }),
  createGoal: (payload: any) =>
    api.post('/study-planner/goals', payload).then((r) => r.data as { goal: StudyGoalItem }),
  updateGoal: (goalId: string, payload: any) =>
    api.patch(`/study-planner/goals/${goalId}`, payload).then((r) => r.data),
  deleteGoal: (goalId: string) =>
    api.delete(`/study-planner/goals/${goalId}`).then((r) => r.data),
  addPlannerTask: (goalId: string, payload: any) =>
    api.post(`/study-planner/goals/${goalId}/tasks`, payload).then((r) => r.data),
  updatePlannerTask: (goalId: string, taskId: string, payload: any) =>
    api.patch(`/study-planner/goals/${goalId}/tasks/${taskId}`, payload).then((r) => r.data),
  listStudySessions: () =>
    api.get('/study-planner/sessions').then((r) => r.data),
  logStudySession: (payload: any) =>
    api.post('/study-planner/sessions', payload).then((r) => r.data),

  // Academic Tasks
  listAcademicTasks: (params?: Record<string, string>) =>
    api.get('/academic-tasks', { params }).then((r) => r.data as { tasks: AcademicTaskItem[] }),
  createAcademicTask: (payload: any) =>
    api.post('/academic-tasks', payload).then((r) => r.data as { task: AcademicTaskItem }),
  updateAcademicTask: (id: string, payload: any) =>
    api.patch(`/academic-tasks/${id}`, payload).then((r) => r.data as { task: AcademicTaskItem }),
  deleteAcademicTask: (id: string) =>
    api.delete(`/academic-tasks/${id}`).then((r) => r.data),
  uploadAcademicTaskAttachment: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post(`/academic-tasks/${id}/attachments`, fd).then((r) => r.data);
  },
  downloadAcademicTaskAttachment: async (taskId: string, docId: string, fileName: string) => {
    const res = await api.get(`/academic-tasks/${taskId}/attachments/${docId}/download`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.URL.revokeObjectURL(url);
  },
};
