import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { aiAssistantApi, AIConversationItem, AIToolMeta } from '@/services/aiAssistantApi';
import { ActionProposalCard, AIGeneratedBadge, SafeAIText } from '@/components/ai/AIMessageRenderer';
import { AIToolsWorkbench } from '@/components/ai/AIToolsWorkbench';
import { AIDocumentWorkbench } from '@/components/ai/AIDocumentWorkbench';
import { AIUsageAndSettingsPanel } from '@/components/ai/AIUsageAndSettingsPanel';
import {
  AlertTriangle,
  Archive,
  Edit2,
  Loader2,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

const CONTEXT_MODULES = [
  { id: 'general', label: 'General Study' },
  { id: 'learning', label: 'Learning Workspace' },
  { id: 'resources', label: 'Resources Library' },
  { id: 'opportunities', label: 'Opportunities & Career' },
  { id: 'events', label: 'Events & Calendar' },
  { id: 'classroom', label: 'Virtual Classrooms' },
  { id: 'community', label: 'Communities & Groups' },
  { id: 'documents', label: 'Uploaded PDFs' },
];

export const AIAssistantPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'chat';
  const initialContext = searchParams.get('context') || 'general';
  const initialConvId = searchParams.get('conversationId');

  const [activeTab, setActiveTab] = useState(initialTab);
  const [providerStatus, setProviderStatus] = useState<any>(null);
  const [tools, setTools] = useState<AIToolMeta[]>([]);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>([]);

  const [conversations, setConversations] = useState<AIConversationItem[]>([]);
  const [selectedConv, setSelectedConv] = useState<AIConversationItem | null>(null);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [contextModule, setContextModule] = useState(initialContext);
  const [allowContext, setAllowContext] = useState(false);
  const [messageInput, setMessageInput] = useState(searchParams.get('prompt') || '');
  const [sending, setSending] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const loadStatus = useCallback(async (mod = contextModule) => {
    try {
      const st = await aiAssistantApi.getStatus(mod);
      setProviderStatus(st.providerStatus);
      setTools(st.tools || []);
      setSuggestedPrompts(st.suggestedPrompts || []);
    } catch {
      // non-blocking
    }
  }, [contextModule]);

  const loadConversations = useCallback(async () => {
    try {
      setLoadingConvs(true);
      const res = await aiAssistantApi.listConversations({
        search: searchText,
        archived: showArchived ? 'true' : 'false',
      });
      const list = res.conversations || [];
      setConversations(list);

      const targetId = initialConvId || selectedConv?._id;
      if (targetId && list.some((c) => c._id === targetId)) {
        const full = await aiAssistantApi.getConversation(targetId);
        setSelectedConv(full.conversation);
        setContextModule(full.conversation.contextModule || 'general');
        setAllowContext(Boolean(full.conversation.allowContext));
      } else if (!selectedConv && list.length > 0) {
        const full = await aiAssistantApi.getConversation(list[0]._id);
        setSelectedConv(full.conversation);
      }
    } catch {
      toast.error('Failed to load AI conversations');
    } finally {
      setLoadingConvs(false);
    }
  }, [searchText, showArchived]);

  useEffect(() => {
    loadStatus(contextModule);
  }, [contextModule, loadStatus]);

  useEffect(() => {
    loadConversations();
  }, [showArchived]);

  const handleNewConversation = async () => {
    try {
      const res = await aiAssistantApi.createConversation({
        contextModule,
        allowContext,
      });
      setSelectedConv(res.conversation);
      setConversations((prev) => [res.conversation, ...prev]);
    } catch {
      toast.error('Failed to start conversation');
    }
  };

  const handleSelectConversation = async (id: string) => {
    try {
      const full = await aiAssistantApi.getConversation(id);
      setSelectedConv(full.conversation);
      setContextModule(full.conversation.contextModule || 'general');
      setAllowContext(Boolean(full.conversation.allowContext));
    } catch {
      toast.error('Could not load conversation');
    }
  };

  const handleRenameSubmit = async (id: string) => {
    if (!renameText.trim()) return;
    try {
      const res = await aiAssistantApi.updateConversation(id, { title: renameText.trim() });
      setRenamingId(null);
      if (selectedConv?._id === id) setSelectedConv((prev) => (prev ? { ...prev, title: res.conversation.title } : null));
      loadConversations();
    } catch {
      toast.error('Rename failed');
    }
  };

  const handleArchiveToggle = async (c: AIConversationItem) => {
    try {
      await aiAssistantApi.updateConversation(c._id, { isArchived: !c.isArchived });
      if (selectedConv?._id === c._id) setSelectedConv(null);
      loadConversations();
    } catch {
      toast.error('Failed to update conversation');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await aiAssistantApi.deleteConversation(id);
      if (selectedConv?._id === id) setSelectedConv(null);
      toast.success('Conversation deleted');
      loadConversations();
    } catch {
      toast.error('Failed to delete conversation');
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const textToSend = (overrideText !== undefined ? overrideText : messageInput).trim();
    if (!textToSend) return;

    try {
      setSending(true);
      let convId = selectedConv?._id;
      if (!convId) {
        const created = await aiAssistantApi.createConversation({
          contextModule,
          allowContext,
        });
        convId = created.conversation._id;
        setSelectedConv(created.conversation);
      }

      if (overrideText === undefined) setMessageInput('');
      const res = await aiAssistantApi.sendMessage(convId, {
        message: textToSend,
        allowContext,
        contextModule,
      });
      setSelectedConv(res.conversation);
      loadConversations();
      loadStatus(contextModule);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to generate AI response');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmAction = async (actionId: string) => {
    if (!selectedConv) return;
    try {
      setActionBusyId(actionId);
      const res = await aiAssistantApi.confirmAction(selectedConv._id, actionId);
      setSelectedConv(res.conversation);
      toast.success(`Saved to StudentHub: ${res.result?.title || 'Action completed'}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Action execution failed');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDismissAction = async (actionId: string) => {
    if (!selectedConv) return;
    const res = await aiAssistantApi.dismissAction(selectedConv._id, actionId);
    setSelectedConv(res.conversation);
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-7xl">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <SectionHeader
            title="StudentHub AI Assistant"
            description="Context-aware study assistant, student tools, private PDF intelligence, and permission-gated StudentHub actions."
          />
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={providerStatus?.configured ? 'secondary' : 'outline'} className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {providerStatus?.configured
                ? `${providerStatus.provider} · ${providerStatus.model}`
                : 'Provider key not configured'}
            </Badge>
            <Button size="sm" onClick={() => { setActiveTab('chat'); handleNewConversation(); }}>
              <Plus className="h-4 w-4 mr-1.5" /> New Conversation
            </Button>
          </div>
        </div>

        {providerStatus && !providerStatus.configured && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Live AI responses require an active API key in server environment or in <strong>Usage &amp; Settings</strong>.
              </span>
            </div>
            <Button size="sm" variant="outline" onClick={() => setActiveTab('settings')}>
              Configure Provider
            </Button>
          </div>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
          <TabsList className="bg-white border p-1 rounded-xl">
            <TabsTrigger value="chat">Assistant Chat</TabsTrigger>
            <TabsTrigger value="tools">Student Tools ({tools.length || 14})</TabsTrigger>
            <TabsTrigger value="documents">PDF &amp; Documents</TabsTrigger>
            <TabsTrigger value="settings">Usage &amp; Settings</TabsTrigger>
          </TabsList>

          <TabsContent value="chat">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Conversation Sidebar */}
              <Card className="lg:col-span-4 border-slate-200/90 bg-white dark:bg-card h-fit">
                <CardHeader className="pb-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">Conversations</CardTitle>
                    <Button size="sm" variant="ghost" onClick={() => setShowArchived((v) => !v)}>
                      {showArchived ? 'Active' : 'Archived'}
                    </Button>
                  </div>
                  <div className="relative">
                    <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                    <Input
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && loadConversations()}
                      placeholder="Search chat history..."
                      className="pl-9 h-9"
                    />
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 max-h-[62vh] overflow-y-auto">
                  {loadingConvs ? (
                    <SkeletonList rows={4} />
                  ) : conversations.length === 0 ? (
                    <EmptyState
                      title="No conversations yet"
                      description="Start a new study or career conversation."
                      actionLabel="Start Chat"
                      onAction={handleNewConversation}
                    />
                  ) : (
                    conversations.map((c) => (
                      <div
                        key={c._id}
                        className={`rounded-xl border p-3 transition-colors ${
                          selectedConv?._id === c._id ? 'border-primary bg-primary/5' : 'border-slate-200/80 hover:bg-slate-50/70'
                        }`}
                      >
                        {renamingId === c._id ? (
                          <div className="flex gap-1.5">
                            <Input
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                              className="h-7 text-xs"
                              autoFocus
                            />
                            <Button size="sm" className="h-7 text-xs" onClick={() => handleRenameSubmit(c._id)}>Save</Button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectConversation(c._id)}
                              className="text-left flex-1 min-w-0"
                            >
                              <p className="font-medium text-sm truncate">{c.title}</p>
                              <p className="text-[11px] text-muted-foreground mt-0.5 capitalize">
                                {c.contextModule} · {c.lastMessageAt ? format(new Date(c.lastMessageAt), 'MMM d') : ''}
                              </p>
                            </button>
                            <div className="flex items-center shrink-0">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={() => { setRenamingId(c._id); setRenameText(c.title); }}
                                aria-label="Rename conversation"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={() => handleArchiveToggle(c)}
                                aria-label={c.isArchived ? 'Restore conversation' : 'Archive conversation'}
                              >
                                {c.isArchived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-rose-600"
                                onClick={() => handleDeleteConversation(c._id)}
                                aria-label="Delete conversation"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {/* Center Conversation Thread */}
              <Card className="lg:col-span-8 border-slate-200/90 bg-white dark:bg-card flex flex-col min-h-[68vh]">
                <CardHeader className="border-b pb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Select value={contextModule} onValueChange={setContextModule}>
                      <SelectTrigger className="w-48 h-8 text-xs">
                        <SelectValue placeholder="Module Context" />
                      </SelectTrigger>
                      <SelectContent>
                        {CONTEXT_MODULES.map((m) => (
                          <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="flex items-center gap-2 text-xs px-2.5 py-1 rounded-lg border bg-slate-50">
                      <Switch checked={allowContext} onCheckedChange={setAllowContext} id="chat-allow-ctx" />
                      <Label htmlFor="chat-allow-ctx" className="cursor-pointer flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                        Allow context access
                      </Label>
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    AI outputs are labeled and never execute changes without confirmation.
                  </span>
                </CardHeader>

                <CardContent className="flex-1 flex flex-col justify-between p-4 gap-4">
                  <div className="space-y-4 overflow-y-auto max-h-[50vh] pr-1">
                    {(!selectedConv || (selectedConv.messages || []).length === 0) ? (
                      <div className="py-6 space-y-5">
                        <div className="text-center space-y-1">
                          <MessageSquare className="h-8 w-8 mx-auto text-primary/70" />
                          <h3 className="font-semibold text-base">Ask StudentHub AI</h3>
                          <p className="text-xs text-muted-foreground max-w-md mx-auto">
                            Choose a suggested prompt or ask any study, notes, career, schedule, or coding question.
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {suggestedPrompts.map((p, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => handleSendMessage(p)}
                              className="text-left rounded-xl border border-slate-200/80 p-3 text-xs hover:border-primary/40 hover:bg-slate-50/80 transition-colors"
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      (selectedConv.messages || []).map((msg, idx) => (
                        <div key={msg._id || idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`rounded-2xl px-4 py-3 max-w-[88%] space-y-2 ${
                              msg.role === 'user'
                                ? 'bg-slate-900 text-white dark:bg-primary dark:text-primary-foreground'
                                : 'bg-slate-50 border border-slate-200/80 text-slate-900 dark:bg-muted dark:text-foreground'
                            }`}
                          >
                            {msg.role === 'assistant' && (
                              <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200/60">
                                <AIGeneratedBadge
                                  model={msg.providerInfo?.model}
                                  tokenSource={msg.providerInfo?.tokenSource}
                                />
                                {msg.contextSummary && (
                                  <span className="text-[10px] text-muted-foreground">{msg.contextSummary}</span>
                                )}
                              </div>
                            )}

                            <SafeAIText content={msg.content} />

                            {msg.proposedActions && msg.proposedActions.length > 0 && (
                              <div className="space-y-2 pt-2">
                                {msg.proposedActions.map((act) => (
                                  <ActionProposalCard
                                    key={act._id}
                                    action={act}
                                    busy={actionBusyId === act._id}
                                    onConfirm={() => act._id && handleConfirmAction(act._id)}
                                    onDismiss={() => act._id && handleDismissAction(act._id)}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                    {sending && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground px-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating AI response...
                      </div>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendMessage();
                    }}
                    className="flex gap-2 pt-3 border-t"
                  >
                    <Input
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      placeholder="Ask a question, summarize notes, or plan a study session..."
                      disabled={sending}
                    />
                    <Button type="submit" disabled={sending || !messageInput.trim()}>
                      <Send className="h-4 w-4 mr-1.5" /> Send
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="tools">
            <AIToolsWorkbench
              tools={tools}
              providerConfigured={Boolean(providerStatus?.configured)}
              defaultContextModule={contextModule}
            />
          </TabsContent>

          <TabsContent value="documents">
            <AIDocumentWorkbench />
          </TabsContent>

          <TabsContent value="settings">
            <AIUsageAndSettingsPanel onStatusRefresh={() => loadStatus(contextModule)} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default AIAssistantPage;
