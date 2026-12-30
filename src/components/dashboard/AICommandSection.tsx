import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAppShell } from '@/components/layout/AppShell';
import { ArrowRight, BookOpen, FileText, MessageSquare, Send, Sparkles, Wrench } from 'lucide-react';

export const AICommandSection: React.FC<{ ai?: any }> = ({ ai }) => {
  const navigate = useNavigate();
  const { openAssistant } = useAppShell();
  const [quickPrompt, setQuickPrompt] = useState('');

  const recentConversations = ai?.recentConversations || [];
  const recentDocuments = ai?.recentDocuments || [];
  const aiGeneratedNotes = ai?.aiGeneratedNotes || [];
  const suggestedPrompts = ai?.suggestedPrompts || [
    'Summarize my recent notes into key exam takeaways.',
    'Build a 7-day study plan for my pending deadlines.',
  ];

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickPrompt.trim();
    if (!q) {
      openAssistant({ contextModule: 'learning', contextLabel: 'Command Center' });
      return;
    }
    navigate(`/ai?context=learning&prompt=${encodeURIComponent(q)}`);
  };

  return (
    <div className="rounded-[24px] bg-white dark:bg-card border border-slate-100 dark:border-white/10 p-5 sm:p-6 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.06)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-slate-900/5 text-slate-800 dark:bg-primary/15 dark:text-primary flex items-center justify-center">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                StudentHub AI Assistant
              </h2>
              <Badge variant="outline" className="text-[10px]">
                {ai?.todayCalls ?? 0}/{ai?.dailyLimit ?? 40} today
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ask questions, generate study tools, or analyze PDFs with explicit context control
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" className="rounded-full h-8 text-xs" asChild>
            <Link to="/ai?tab=tools"><Wrench className="h-3.5 w-3.5 mr-1" /> Student Tools</Link>
          </Button>
          <Button size="sm" variant="outline" className="rounded-full h-8 text-xs" asChild>
            <Link to="/ai?tab=documents"><FileText className="h-3.5 w-3.5 mr-1" /> PDF Analysis</Link>
          </Button>
          <Button size="sm" variant="ghost" className="rounded-full h-8 text-xs" asChild>
            <Link to="/ai">Open AI Workspace <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link>
          </Button>
        </div>
      </div>

      <form onSubmit={handleAskSubmit} className="flex gap-2">
        <Input
          value={quickPrompt}
          onChange={(e) => setQuickPrompt(e.target.value)}
          placeholder="Ask StudentHub AI about topics, notes, resumes, opportunities, or upcoming events..."
          className="h-9 text-sm"
        />
        <Button type="submit" size="sm" className="h-9 px-4 shrink-0">
          <Send className="h-3.5 w-3.5 mr-1.5" /> Ask AI
        </Button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Recent AI Conversations */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-primary" /> Continue Assistance
            </span>
            <Link to="/ai" className="text-xs font-medium text-primary hover:underline">History</Link>
          </div>
          {recentConversations.length === 0 ? (
            <p className="text-xs text-muted-foreground">No AI chats yet. Start with a prompt above.</p>
          ) : (
            <div className="space-y-1.5">
              {recentConversations.slice(0, 3).map((c: any) => (
                <Link
                  key={c._id}
                  to={`/ai?conversationId=${c._id}`}
                  className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 px-2.5 py-2 hover:bg-slate-50"
                >
                  <span className="font-medium truncate">{c.title}</span>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {c.lastMessageAt ? formatDistanceToNow(new Date(c.lastMessageAt), { addSuffix: true }) : ''}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Suggested Context Prompts */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-4 space-y-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> Suggested Prompts
          </span>
          <div className="space-y-1.5">
            {suggestedPrompts.slice(0, 3).map((p: string, idx: number) => (
              <Link
                key={idx}
                to={`/ai?context=learning&prompt=${encodeURIComponent(p)}`}
                className="block text-xs rounded-lg border border-slate-100 px-2.5 py-2 hover:bg-slate-50 truncate"
              >
                {p}
              </Link>
            ))}
          </div>
        </div>

        {/* AI Materials & Analyzed PDFs */}
        <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-4 space-y-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-emerald-600" /> AI Study Materials
          </span>
          {recentDocuments.length === 0 && aiGeneratedNotes.length === 0 ? (
            <EmptyState
              title="No AI study artifacts yet"
              description="Upload a PDF or save AI-generated notes/flashcards cleanly after reviewing."
            />
          ) : (
            <div className="space-y-1.5">
              {aiGeneratedNotes.slice(0, 2).map((n: any) => (
                <Link
                  key={n._id}
                  to={`/learning/notes?noteId=${n._id}`}
                  className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 px-2.5 py-2 hover:bg-slate-50"
                >
                  <span className="font-medium truncate">{n.title}</span>
                  <Badge variant="outline" className="text-[10px]">Note</Badge>
                </Link>
              ))}
              {recentDocuments.slice(0, 2).map((d: any) => (
                <Link
                  key={d._id}
                  to="/ai?tab=documents"
                  className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 px-2.5 py-2 hover:bg-slate-50"
                >
                  <span className="font-medium truncate">{d.originalName}</span>
                  <Badge variant="secondary" className="text-[10px]">PDF</Badge>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
