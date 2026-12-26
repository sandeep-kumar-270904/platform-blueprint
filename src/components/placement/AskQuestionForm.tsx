import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, AlertCircle, FileCode2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/api';
import { toast } from 'sonner';

export function AskQuestionForm({ onSuccess }: { onSuccess?: () => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('DSA');
  const [company, setCompany] = useState('');
  const [similarQuestions, setSimilarQuestions] = useState<Array<{ _id: string; title: string }>>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const trimmed = title.trim();
    if (trimmed.length < 6) {
      setSimilarQuestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const keyword = trimmed.split(/\s+/)[0];
        const res = await api.get('/qa/questions', { params: { search: keyword } });
        const matches = Array.isArray(res.data) ? res.data.slice(0, 3) : [];
        setSimilarQuestions(matches);
      } catch {
        // Non-blocking duplicate hint
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [title]);

  const insertSnippet = (snippet: string) => {
    setBody((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${snippet}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast.error('Title and description are required.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/qa/questions', {
        title: title.trim(),
        body: body.trim(),
        category,
        company: company.trim() || undefined,
      });
      toast.success('Question posted!');
      setTitle('');
      setBody('');
      setCompany('');
      onSuccess?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to post question.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold mb-2">Ask a Question</h2>
        <p className="text-muted-foreground">Be as specific as possible. Include code snippets if necessary.</p>
      </div>

      <div className="space-y-4">
        <div className="space-y-2 relative">
          <Label htmlFor="q-title">Title <span className="text-red-500" aria-hidden="true">*</span></Label>
          <Input
            id="q-title"
            placeholder="e.g. How to approach DP on grids in Amazon OA?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        {similarQuestions.length > 0 && (
          <div className="bg-muted/50 p-4 rounded-lg border">
            <h4 className="font-medium text-sm flex items-center gap-2 mb-2">
              <Search className="w-4 h-4 text-primary" /> Similar questions already exist:
            </h4>
            <ul className="space-y-2">
              {similarQuestions.map(q => (
                <li key={q._id}>
                  <Link to={`/placement/doubt-solving/${q._id}`} className="text-sm text-primary hover:underline">
                    {q.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="q-desc">Description <span className="text-red-500" aria-hidden="true">*</span></Label>
          <div className="bg-muted p-2 rounded-t-md border border-b-0 flex gap-2">
            <Button type="button" variant="ghost" size="sm" className="h-8" onClick={() => insertSnippet('```\n// code here\n```')}>
              <FileCode2 className="w-4 h-4 mr-2" /> Code Block
            </Button>
            <Button type="button" variant="ghost" size="sm" className="h-8" aria-label="Bold Text" onClick={() => insertSnippet('**bold text**')}>
              <strong>B</strong>
            </Button>
            <Button type="button" variant="ghost" size="sm" className="h-8" aria-label="Italic Text" onClick={() => insertSnippet('*italic text*')}>
              <em>I</em>
            </Button>
          </div>
          <Textarea
            id="q-desc"
            placeholder="Provide context, constraints, and what you have tried so far..."
            className="min-h-[200px] rounded-t-none resize-y font-mono text-sm"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Select Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DSA">DSA</SelectItem>
                <SelectItem value="Interview Prep">Interview Prep</SelectItem>
                <SelectItem value="Resume">Resume</SelectItem>
                <SelectItem value="Company-specific">Company-specific</SelectItem>
                <SelectItem value="General">General</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="q-company">Company Tag (Optional)</Label>
            <Input
              id="q-company"
              placeholder="e.g. Amazon, Google"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>
        </div>

        <div className="bg-yellow-500/10 border border-yellow-500/20 text-yellow-700 dark:text-yellow-400 p-3 rounded-md flex gap-2 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p>Make sure you have searched for duplicates before posting. Low-effort questions may be removed by moderators.</p>
        </div>

        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onSuccess}>Cancel</Button>
          <Button type="submit" disabled={submitting || !title.trim() || !body.trim()}>
            {submitting ? 'Posting...' : 'Post Question'}
          </Button>
        </div>
      </div>
    </form>
  );
}
