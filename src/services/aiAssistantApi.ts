import api from '@/lib/api';

export interface AIToolMeta {
  id: string;
  name: string;
  category: string;
  description: string;
}

export interface AIProposedAction {
  _id?: string;
  actionType:
    | 'create_study_task'
    | 'save_workspace_note'
    | 'create_flashcards'
    | 'add_learning_goal'
    | 'add_academic_task'
    | 'add_calendar_reminder'
    | 'draft_application_note';
  title: string;
  description: string;
  payload: Record<string, any>;
  status: 'pending_confirmation' | 'confirmed' | 'dismissed' | 'failed';
  executedAt?: string | null;
  resultRef?: { entityKind?: string; entityId?: string; href?: string; title?: string } | null;
  errorMessage?: string;
}

export interface AIMessageItem {
  _id?: string;
  role: 'user' | 'assistant';
  content: string;
  isAIGenerated?: boolean;
  toolId?: string | null;
  structuredOutput?: any;
  proposedActions?: AIProposedAction[];
  contextSummary?: string;
  providerInfo?: {
    provider?: string;
    model?: string;
    tokenSource?: 'provider_reported' | 'estimated' | 'none';
    promptTokens?: number;
    completionTokens?: number;
  };
  createdAt?: string;
}

export interface AIConversationItem {
  _id: string;
  title: string;
  contextModule: 'general' | 'learning' | 'resources' | 'opportunities' | 'events' | 'classroom' | 'community' | 'documents';
  contextRef?: { entityKind?: string; entityId?: string; label?: string };
  allowContext: boolean;
  isArchived: boolean;
  lastMessageAt?: string;
  messageCount?: number;
  lastSnippet?: string;
  messages?: AIMessageItem[];
}

export interface AIDocumentItem {
  _id: string;
  originalName: string;
  mimeType: string;
  size: number;
  extractionStatus: 'completed' | 'failed' | 'unsupported';
  extractionError?: string;
  pageCount?: number;
  charCount?: number;
  lastSummary?: string;
  createdAt?: string;
}

export const aiAssistantApi = {
  getStatus: (contextModule = 'general') =>
    api.get('/ai-assistant/status', { params: { contextModule } }).then((r) => r.data),

  getConfig: () => api.get('/ai-assistant/config').then((r) => r.data),

  saveConfig: (payload: {
    scope: 'user' | 'platform';
    provider: 'gemini' | 'openai_compatible';
    model: string;
    endpointUrl?: string;
    apiKey?: string;
    isEnabled?: boolean;
    dailyLimitPerUser?: number;
    allowUserProvidedKeys?: boolean;
  }) => api.put('/ai-assistant/config', payload).then((r) => r.data),

  validateConfig: (payload: {
    scope: 'user' | 'platform';
    provider?: string;
    model?: string;
    endpointUrl?: string;
    apiKey?: string;
  }) => api.post('/ai-assistant/config/validate', payload).then((r) => r.data),

  deleteConfig: (scope: 'user' | 'platform' = 'user') =>
    api.delete('/ai-assistant/config', { params: { scope } }).then((r) => r.data),

  getUsage: () => api.get('/ai-assistant/usage').then((r) => r.data),

  getAdminUsage: () => api.get('/ai-assistant/admin/usage').then((r) => r.data),

  listDocuments: () =>
    api.get('/ai-assistant/documents').then((r) => r.data as { documents: AIDocumentItem[] }),

  uploadDocument: (file: File, subjectId?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (subjectId) fd.append('subjectId', subjectId);
    return api.post('/ai-assistant/documents/upload', fd).then((r) => r.data as { document: AIDocumentItem });
  },

  analyzeDocument: (id: string, payload: { mode: 'summary' | 'concepts' | 'quiz' | 'flashcards' | 'qa'; question?: string }) =>
    api.post(`/ai-assistant/documents/${id}/analyze`, payload).then((r) => r.data),

  deleteDocument: (id: string) =>
    api.delete(`/ai-assistant/documents/${id}`).then((r) => r.data),

  runTool: (payload: {
    toolId: string;
    input: Record<string, any>;
    allowContext?: boolean;
    contextModule?: string;
    contextRef?: Record<string, any>;
  }) => api.post('/ai-assistant/tools/run', payload).then((r) => r.data),

  listConversations: (params?: { search?: string; archived?: string }) =>
    api.get('/ai-assistant/conversations', { params }).then((r) => r.data as { conversations: AIConversationItem[] }),

  createConversation: (payload?: {
    title?: string;
    contextModule?: string;
    contextRef?: Record<string, any>;
    allowContext?: boolean;
  }) => api.post('/ai-assistant/conversations', payload || {}).then((r) => r.data as { conversation: AIConversationItem }),

  getConversation: (id: string) =>
    api.get(`/ai-assistant/conversations/${id}`).then((r) => r.data as { conversation: AIConversationItem }),

  updateConversation: (id: string, payload: Partial<AIConversationItem>) =>
    api.patch(`/ai-assistant/conversations/${id}`, payload).then((r) => r.data as { conversation: AIConversationItem }),

  deleteConversation: (id: string) =>
    api.delete(`/ai-assistant/conversations/${id}`).then((r) => r.data),

  sendMessage: (
    conversationId: string,
    payload: {
      message: string;
      allowContext?: boolean;
      contextModule?: string;
      contextRef?: Record<string, any>;
    }
  ) => api.post(`/ai-assistant/conversations/${conversationId}/messages`, payload).then((r) => r.data),

  confirmAction: (conversationId: string, actionId: string) =>
    api.post(`/ai-assistant/actions/${conversationId}/${actionId}/confirm`).then((r) => r.data),

  dismissAction: (conversationId: string, actionId: string) =>
    api.post(`/ai-assistant/actions/${conversationId}/${actionId}/dismiss`).then((r) => r.data),

  executeDraftAction: (payload: { actionType: string; title: string; payload: Record<string, any> }) =>
    api.post('/ai-assistant/actions/execute-draft', payload).then((r) => r.data),
};
