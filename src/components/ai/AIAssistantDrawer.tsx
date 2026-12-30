import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { aiAssistantApi, AIConversationItem } from '@/services/aiAssistantApi';
import { ActionProposalCard, AIGeneratedBadge, SafeAIText } from '@/components/ai/AIMessageRenderer';
import { ExternalLink, Loader2, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

export interface AIQuickDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contextModule?: string;
  contextLabel?: string;
  initialPrompt?: string;
}

export const AIAssistantDrawer: React.FC<AIQuickDrawerProps> = ({
  open,
  onOpenChange,
  contextModule = 'general',
  contextLabel = '',
  initialPrompt = '',
}) => {
  const [allowContext, setAllowContext] = useState(false);
  const [input, setInput] = useState(initialPrompt);
  const [conv, setConv] = useState<AIConversationItem | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;

    try {
      setLoading(true);
      let convId = conv?._id;
      if (!convId) {
        const created = await aiAssistantApi.createConversation({
          title: text.slice(0, 60),
          contextModule,
          allowContext,
        });
        convId = created.conversation._id;
      }
      setInput('');
      const res = await aiAssistantApi.sendMessage(convId, {
        message: text,
        allowContext,
        contextModule,
      });
      setConv(res.conversation);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'AI Assistant unavailable');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md flex flex-col p-0">
        <SheetHeader className="px-5 py-4 border-b text-left space-y-2">
          <div className="flex items-center justify-between gap-2 pr-6">
            <SheetTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-primary" /> StudentHub AI Quick Helper
            </SheetTitle>
            <Button size="sm" variant="outline" className="h-7 text-xs" asChild onClick={() => onOpenChange(false)}>
              <Link to={`/ai?context=${encodeURIComponent(contextModule)}`}>
                Full Workspace <ExternalLink className="h-3 w-3 ml-1" />
              </Link>
            </Button>
          </div>
          <SheetDescription className="text-xs">
            Context: <span className="capitalize font-medium text-foreground">{contextLabel || contextModule}</span>
          </SheetDescription>
          <div className="flex items-center gap-2 text-xs pt-1">
            <Switch checked={allowContext} onCheckedChange={setAllowContext} id="drawer-allow-ctx" />
            <Label htmlFor="drawer-allow-ctx" className="cursor-pointer flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Allow reading this module&apos;s authorized data
            </Label>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {!conv || (conv.messages || []).length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <Badge variant="outline">AI-Generated Responses</Badge>
              <p className="text-xs text-muted-foreground">
                Ask for quick topic explanations, study plans, note summaries, or schedule checks without leaving this page.
              </p>
            </div>
          ) : (
            (conv.messages || []).map((m, idx) => (
              <div
                key={m._id || idx}
                className={`rounded-xl p-3 text-sm space-y-1.5 ${
                  m.role === 'user' ? 'bg-slate-900 text-white ml-6' : 'bg-slate-50 border mr-4'
                }`}
              >
                {m.role === 'assistant' && <AIGeneratedBadge model={m.providerInfo?.model} />}
                <SafeAIText content={m.content} />
                {(m.proposedActions || []).map((act) => (
                  <ActionProposalCard
                    key={act._id}
                    action={act}
                    onConfirm={async () => {
                      if (!act._id || !conv) return;
                      const res = await aiAssistantApi.confirmAction(conv._id, act._id);
                      setConv(res.conversation);
                      toast.success('Confirmed and saved to StudentHub');
                    }}
                  />
                ))}
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking...
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="p-4 border-t flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask StudentHub AI..."
            disabled={loading}
          />
          <Button type="submit" size="icon" disabled={loading || !input.trim()} aria-label="Send message">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
};
