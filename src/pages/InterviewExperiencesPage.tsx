import React, { useState, useEffect, useCallback } from 'react';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { Flag, MessageSquarePlus, Search } from 'lucide-react';
import { toast } from 'sonner';

export const InterviewExperiencesPage: React.FC = () => {
  const { user } = useAuth();
  const [experiences, setExperiences] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [submitOpen, setSubmitOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [role, setRole] = useState('');
  const [recruitmentType, setRecruitmentType] = useState('internship');
  const [title, setTitle] = useState('');
  const [outcome, setOutcome] = useState('Shared Advice');
  const [topicsCsv, setTopicsCsv] = useState('');
  const [questionsLines, setQuestionsLines] = useState('');
  const [summary, setSummary] = useState('');
  const [advice, setAdvice] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);

  const loadExperiences = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/interview-experiences', {
        params: { search, recruitmentType },
      });
      setExperiences(res.data?.experiences || []);
    } catch {
      setExperiences([]);
    } finally {
      setLoading(false);
    }
  }, [search, recruitmentType]);

  useEffect(() => {
    loadExperiences();
  }, [loadExperiences]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !role.trim() || !title.trim()) {
      toast.error('Company, role, and title are required');
      return;
    }
    try {
      await api.post('/interview-experiences', {
        companyName: companyName.trim(),
        role: role.trim(),
        recruitmentType,
        title: title.trim(),
        outcome,
        topicsCovered: topicsCsv.split(',').map((s) => s.trim()).filter(Boolean),
        questionsAsked: questionsLines.split('\n').map((s) => s.trim()).filter(Boolean),
        summary: summary.trim(),
        advice: advice.trim(),
        isAnonymous,
      });
      toast.success(user?.role === 'admin' ? 'Experience published!' : 'Submitted for moderation review.');
      setSubmitOpen(false);
      setCompanyName('');
      setRole('');
      setTitle('');
      setSummary('');
      setAdvice('');
      loadExperiences();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Submission failed');
    }
  };

  const handleReport = async (id: string) => {
    try {
      await api.post(`/interview-experiences/${id}/report`, { reason: 'Flagged by community member' });
      toast.success('Reported for moderation review');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not report');
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6">
        <SectionHeader
          as="h1"
          eyebrow="Peer Knowledge Sharing"
          title="Interview Experiences"
          description="User-submitted interview rounds, topics, questions, and advice. Contributions are moderated and not official company policy."
          breadcrumbs={[
            { label: 'Opportunities', href: '/opportunities' },
            { label: 'Interview Experiences' },
          ]}
          actions={
            user && (
              <Button size="sm" onClick={() => setSubmitOpen(true)} className="gap-1.5">
                <MessageSquarePlus className="h-3.5 w-3.5" /> Share Experience
              </Button>
            )
          }
        />

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
            <Input placeholder="Search by company, role, or topic..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Recruitment Types</SelectItem>
              <SelectItem value="internship">Internship</SelectItem>
              <SelectItem value="full-time">Full-Time</SelectItem>
              <SelectItem value="campus-placement">Campus Placement</SelectItem>
              <SelectItem value="off-campus">Off-Campus</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <SkeletonList rows={3} />
        ) : experiences.length === 0 ? (
          <EmptyState
            icon={MessageSquarePlus}
            title="No approved interview experiences found"
            description="Contribute your own interview journey anonymously or attributed to help peers prepare."
            actionLabel={user ? 'Share Experience' : undefined}
            onAction={user ? () => setSubmitOpen(true) : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {experiences.map((exp) => (
              <Card key={exp._id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap gap-1.5 mb-1">
                        <Badge variant="outline" className="text-[10px]">User-Submitted Experience</Badge>
                        <Badge variant="secondary" className="text-[10px] capitalize">{exp.recruitmentType}</Badge>
                        <Badge variant="outline" className="text-[10px]">{exp.outcome}</Badge>
                      </div>
                      <CardTitle className="text-base">{exp.title}</CardTitle>
                      <CardDescription>
                        {exp.companyName} · {exp.role} · By {exp.isAnonymous ? 'Anonymous Contributor' : exp.author?.full_name || 'Member'}
                      </CardDescription>
                    </div>
                    {user && (
                      <Button variant="ghost" size="icon" aria-label="Report experience" onClick={() => handleReport(exp._id)}>
                        <Flag className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  {exp.summary && <p className="text-foreground">{exp.summary}</p>}
                  {exp.topicsCovered?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {exp.topicsCovered.map((t: string) => <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>)}
                    </div>
                  )}
                  {exp.questionsAsked?.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5">
                      {exp.questionsAsked.slice(0, 3).map((q: string, idx: number) => <li key={idx}>{q}</li>)}
                    </ul>
                  )}
                  {exp.advice && <p className="italic">Advice: {exp.advice}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>

      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Share Interview Experience</DialogTitle>
            <DialogDescription>Do not include private interviewer names or confidential company NDA details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Company *</Label><Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required /></div>
              <div className="space-y-1"><Label>Role *</Label><Input value={role} onChange={(e) => setRole(e.target.value)} required /></div>
              <div className="space-y-1">
                <Label>Recruitment Type</Label>
                <Select value={recruitmentType} onValueChange={setRecruitmentType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="internship">Internship</SelectItem>
                    <SelectItem value="full-time">Full-Time</SelectItem>
                    <SelectItem value="campus-placement">Campus Placement</SelectItem>
                    <SelectItem value="off-campus">Off-Campus</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Outcome</Label>
                <Select value={outcome} onValueChange={setOutcome}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Offered">Offered</SelectItem>
                    <SelectItem value="Rejected">Rejected</SelectItem>
                    <SelectItem value="Waitlisted">Waitlisted</SelectItem>
                    <SelectItem value="In Progress">In Progress</SelectItem>
                    <SelectItem value="Shared Advice">Shared Advice</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label>Headline *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. SWE Intern 2-Round Interview Breakdown" /></div>
            <div className="space-y-1"><Label>Topics Covered (CSV)</Label><Input value={topicsCsv} onChange={(e) => setTopicsCsv(e.target.value)} placeholder="Trees, SQL Joins, REST APIs" /></div>
            <div className="space-y-1"><Label>Questions Remembered (one per line)</Label><Textarea rows={2} value={questionsLines} onChange={(e) => setQuestionsLines(e.target.value)} /></div>
            <div className="space-y-1"><Label>Experience Summary</Label><Textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} /></div>
            <div className="space-y-1"><Label>Advice for Students</Label><Textarea rows={2} value={advice} onChange={(e) => setAdvice(e.target.value)} /></div>
            <div className="flex items-center justify-between pt-1">
              <Label htmlFor="exp-anon">Post anonymously</Label>
              <Switch id="exp-anon" checked={isAnonymous} onCheckedChange={setIsAnonymous} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubmitOpen(false)}>Cancel</Button>
              <Button type="submit">Submit Experience</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default InterviewExperiencesPage;
