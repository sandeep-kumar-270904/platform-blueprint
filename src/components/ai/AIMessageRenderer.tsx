import React from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AIProposedAction } from '@/services/aiAssistantApi';
import { Check, CheckCircle2, ExternalLink, Sparkles, X, AlertCircle } from 'lucide-react';

/**
 * Pure-JSX safe formatter for AI text & fenced code blocks.
 * Never uses dangerouslySetInnerHTML so prompt-injected model output cannot execute scripts or inject HTML.
 */
export const SafeAIText: React.FC<{ content: string }> = ({ content }) => {
  const segments = String(content || '').split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed break-words">
      {segments.map((seg, idx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={idx}
              className="rounded-lg bg-slate-950 text-slate-100 p-3 text-xs font-mono overflow-x-auto border border-slate-800"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }

        const lines = seg.split('\n');
        return (
          <div key={idx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;
              if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
                return (
                  <h4 key={lIdx} className="font-semibold text-slate-900 dark:text-white pt-1">
                    {trimmed.replace(/^#{2,3}\s+/, '')}
                  </h4>
                );
              }
              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" />
                    <span>{trimmed.slice(2)}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{trimmed}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
};

export const StructuredToolOutputView: React.FC<{ structured: any }> = ({ structured }) => {
  if (!structured || typeof structured !== 'object') return null;

  if (Array.isArray(structured.questions)) {
    return (
      <div className="space-y-3 mt-3">
        {structured.questions.map((q: any, i: number) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/70 dark:bg-card p-3 space-y-2">
            <p className="font-medium text-sm">
              {i + 1}. {q.question}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {(q.options || []).map((opt: string, oi: number) => (
                <div
                  key={oi}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                    oi === q.correctIndex
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-medium'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  {String.fromCharCode(65 + oi)}. {opt}
                </div>
              ))}
            </div>
            {q.explanation && <p className="text-xs text-muted-foreground">Explanation: {q.explanation}</p>}
          </div>
        ))}
      </div>
    );
  }

  if (Array.isArray(structured.cards)) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
        {structured.cards.map((c: any, i: number) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white dark:bg-card p-3 space-y-1.5">
            <p className="text-xs font-semibold text-primary">Card {i + 1}</p>
            <p className="text-sm font-medium">{c.front}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300 pt-1 border-t">{c.back}</p>
            {c.hint && <p className="text-[11px] text-muted-foreground italic">Hint: {c.hint}</p>}
          </div>
        ))}
      </div>
    );
  }

  if (Array.isArray(structured.tasks)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 mt-3 space-y-2">
        <p className="font-semibold text-sm">{structured.goalTitle || 'Proposed Study Schedule'}</p>
        {structured.summary && <p className="text-xs text-muted-foreground">{structured.summary}</p>}
        <div className="space-y-1.5">
          {structured.tasks.map((t: any, i: number) => (
            <div key={i} className="flex items-center justify-between gap-2 rounded-lg bg-white border px-2.5 py-1.5 text-xs">
              <span className="font-medium">{t.title}</span>
              <span className="text-muted-foreground shrink-0">{t.estimatedMinutes || 45} min</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (Array.isArray(structured.requiredSkills)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 mt-3 space-y-2 text-xs">
        {structured.roleSummary && <p className="text-sm font-medium">{structured.roleSummary}</p>}
        <div className="flex flex-wrap gap-1.5">
          {structured.requiredSkills.map((s: string, i: number) => (
            <Badge key={i} variant="secondary">{s}</Badge>
          ))}
        </div>
        {Array.isArray(structured.eligibilityRequirements) && structured.eligibilityRequirements.length > 0 && (
          <div>
            <p className="font-semibold mb-1">Eligibility Requirements</p>
            <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
              {structured.eligibilityRequirements.map((req: string, i: number) => <li key={i}>{req}</li>)}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return null;
};

export const ActionProposalCard: React.FC<{
  action: AIProposedAction;
  busy?: boolean;
  onConfirm?: () => void;
  onDismiss?: () => void;
}> = ({ action, busy = false, onConfirm, onDismiss }) => {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/90 dark:bg-card p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="outline" className="text-[10px]">Review Required</Badge>
            <span className="text-xs font-semibold text-slate-900 dark:text-white">{action.title}</span>
          </div>
          {action.description && <p className="text-xs text-muted-foreground">{action.description}</p>}
        </div>
      </div>

      {action.status === 'pending_confirmation' && (
        <div className="flex items-center gap-2 pt-1">
          <Button size="sm" className="h-7 text-xs" disabled={busy} onClick={onConfirm}>
            <Check className="h-3.5 w-3.5 mr-1" /> Confirm &amp; Save
          </Button>
          {onDismiss && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={busy} onClick={onDismiss}>
              <X className="h-3.5 w-3.5 mr-1" /> Dismiss
            </Button>
          )}
        </div>
      )}

      {action.status === 'confirmed' && (
        <div className="flex items-center justify-between text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
          <span className="inline-flex items-center gap-1 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" /> Saved to StudentHub
          </span>
          {action.resultRef?.href && (
            <Link to={action.resultRef.href} className="inline-flex items-center gap-1 font-medium hover:underline">
              Open <ExternalLink className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}

      {action.status === 'failed' && (
        <div className="flex items-center gap-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{action.errorMessage || 'Action could not be completed'}</span>
        </div>
      )}

      {action.status === 'dismissed' && (
        <p className="text-[11px] text-muted-foreground">Dismissed by user</p>
      )}
    </div>
  );
};

export const AIGeneratedBadge: React.FC<{ model?: string; tokenSource?: string }> = ({ model, tokenSource }) => (
  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
    <Sparkles className="h-3 w-3 text-primary" />
    AI-Generated {model ? `· ${model}` : ''}
    {tokenSource === 'provider_reported' ? ' · Verified usage' : ''}
  </span>
);
