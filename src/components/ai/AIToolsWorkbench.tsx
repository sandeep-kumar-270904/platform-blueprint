import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { aiAssistantApi, AIProposedAction, AIToolMeta } from '@/services/aiAssistantApi';
import { ActionProposalCard, AIGeneratedBadge, SafeAIText, StructuredToolOutputView } from '@/components/ai/AIMessageRenderer';
import { Loader2, Play, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

interface AIToolsWorkbenchProps {
  tools: AIToolMeta[];
  providerConfigured: boolean;
  defaultContextModule?: string;
}

export const AIToolsWorkbench: React.FC<AIToolsWorkbenchProps> = ({
  tools,
  providerConfigured,
  defaultContextModule = 'learning',
}) => {
  const [selectedToolId, setSelectedToolId] = useState<string>(tools[0]?.id || 'topic_explainer');
  const [topic, setTopic] = useState('');
  const [content, setContent] = useState('');
  const [level, setLevel] = useState('intermediate');
  const [count, setCount] = useState('5');
  const [timeframe, setTimeframe] = useState('7-day');
  const [difficultTopics, setDifficultTopics] = useState('');
  const [allowContext, setAllowContext] = useState(false);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [proposals, setProposals] = useState<AIProposedAction[]>([]);
  const [actionBusyIdx, setActionBusyIdx] = useState<number | null>(null);

  const currentTool = tools.find((t) => t.id === selectedToolId) || tools[0];

  const handleRunTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() && !content.trim()) {
      toast.error('Provide a topic, question, or study material first.');
      return;
    }

    try {
      setRunning(true);
      setResult(null);
      const data = await aiAssistantApi.runTool({
        toolId: selectedToolId,
        allowContext,
        contextModule: defaultContextModule,
        input: {
          topic: topic.trim(),
          question: topic.trim(),
          role: topic.trim(),
          purpose: topic.trim(),
          content: content.trim(),
          code: content.trim(),
          jobDescription: content.trim(),
          level,
          count: Number(count) || 5,
          timeframe,
          difficultTopics: difficultTopics.trim(),
        },
      });
      setResult(data);
      setProposals(data.proposedActions || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'AI tool execution failed');
    } finally {
      setRunning(false);
    }
  };

  const handleConfirmProposal = async (idx: number) => {
    const action = proposals[idx];
    if (!action) return;
    try {
      setActionBusyIdx(idx);
      const res = await aiAssistantApi.executeDraftAction({
        actionType: action.actionType,
        title: action.title,
        payload: action.payload,
      });
      setProposals((prev) =>
        prev.map((p, i) => (i === idx ? { ...p, status: 'confirmed', resultRef: res.result } : p))
      );
      toast.success(`Saved: ${res.result?.title || 'Action executed'}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Action failed');
    } finally {
      setActionBusyIdx(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left Tool Selector */}
      <Card className="lg:col-span-4 border-slate-200/90 bg-white dark:bg-card h-fit">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Student AI Tools ({tools.length})</CardTitle>
          <CardDescription>Structured generators and study utilities built on shared safety controls.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1.5 max-h-[65vh] overflow-y-auto">
          {tools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => {
                setSelectedToolId(tool.id);
                setResult(null);
                setProposals([]);
              }}
              className={`w-full text-left rounded-xl border px-3 py-2.5 transition-colors ${
                selectedToolId === tool.id
                  ? 'border-primary bg-primary/5'
                  : 'border-slate-200/80 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-sm">{tool.name}</span>
                <Badge variant="outline" className="text-[10px]">{tool.category}</Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{tool.description}</p>
            </button>
          ))}
        </CardContent>
      </Card>

      {/* Right Workbench Form & Output */}
      <Card className="lg:col-span-8 border-slate-200/90 bg-white dark:bg-card">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">{currentTool?.name || 'AI Student Tool'}</CardTitle>
              <CardDescription>{currentTool?.description}</CardDescription>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <Switch checked={allowContext} onCheckedChange={setAllowContext} id="tool-context-toggle" />
              <Label htmlFor="tool-context-toggle" className="cursor-pointer">Use my {defaultContextModule} context</Label>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleRunTool} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="tool-topic">
                  {selectedToolId === 'interview_prep'
                    ? 'Target Role / Company *'
                    : selectedToolId === 'message_drafter'
                    ? 'Message Purpose *'
                    : 'Topic, Subject, or Question *'}
                </Label>
                <Input
                  id="tool-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Dynamic Programming on Trees, DBMS Normalization..."
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Depth / Level</Label>
                  <Select value={level} onValueChange={setLevel}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="beginner">Beginner</SelectItem>
                      <SelectItem value="intermediate">Intermediate</SelectItem>
                      <SelectItem value="exam-ready">Exam-Ready</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {(selectedToolId === 'quiz_generator' || selectedToolId === 'flashcard_generator') && (
                  <div>
                    <Label>Item Count</Label>
                    <Input type="number" min={2} max={10} value={count} onChange={(e) => setCount(e.target.value)} />
                  </div>
                )}
                {(selectedToolId === 'study_plan_generator' || selectedToolId === 'revision_assistant') && (
                  <div>
                    <Label>Timeframe</Label>
                    <Input value={timeframe} onChange={(e) => setTimeframe(e.target.value)} placeholder="7-day" />
                  </div>
                )}
              </div>
            </div>

            {(selectedToolId === 'revision_assistant' || selectedToolId === 'study_plan_generator') && (
              <div>
                <Label>Topics Marked Difficult (optional)</Label>
                <Input
                  value={difficultTopics}
                  onChange={(e) => setDifficultTopics(e.target.value)}
                  placeholder="e.g. B+ Trees, Two-Phase Commit"
                />
              </div>
            )}

            <div>
              <Label htmlFor="tool-content">
                {selectedToolId === 'code_explainer'
                  ? 'Paste Code Snippet'
                  : selectedToolId === 'job_analyzer'
                  ? 'Paste Job Description'
                  : 'Source Material / Notes / Resume Excerpt (optional)'}
              </Label>
              <Textarea
                id="tool-content"
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Paste notes, job posting, code snippet, or extra details..."
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              {!providerConfigured && (
                <span className="text-xs text-amber-700">
                  Configure a valid AI key in Settings tab to run live generations.
                </span>
              )}
              <Button type="submit" disabled={running} className="ml-auto">
                {running ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Play className="h-4 w-4 mr-1.5" />}
                {running ? 'Generating...' : `Run ${currentTool?.name || 'Tool'}`}
              </Button>
            </div>
          </form>

          {result && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                <AIGeneratedBadge model={result.providerInfo?.model} tokenSource={result.providerInfo?.tokenSource} />
                {result.contextUsed && (
                  <Badge variant="outline" className="text-[10px]">Context: {result.contextUsed}</Badge>
                )}
              </div>

              {result.structuredOutput ? (
                <StructuredToolOutputView structured={result.structuredOutput} />
              ) : (
                <SafeAIText content={result.content} />
              )}

              {proposals.length > 0 && (
                <div className="space-y-2 pt-3 border-t">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" /> Save or Apply to StudentHub (Confirmation Required)
                  </p>
                  {proposals.map((act, idx) => (
                    <ActionProposalCard
                      key={idx}
                      action={act}
                      busy={actionBusyIdx === idx}
                      onConfirm={() => handleConfirmProposal(idx)}
                      onDismiss={() => setProposals((p) => p.map((x, i) => (i === idx ? { ...x, status: 'dismissed' } : x)))}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
