import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { LearningSubNav } from '@/components/learning/LearningSubNav';
import { learningWorkspaceApi, SubjectItem } from '@/services/learningWorkspaceApi';
import { BarChart3, Clock, Plus } from 'lucide-react';
import { toast } from 'sonner';

export const LearningProgressPage: React.FC = () => {
  const [analytics, setAnalytics] = useState<any>(null);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [logTitle, setLogTitle] = useState('');
  const [logSubjectId, setLogSubjectId] = useState('none');
  const [logMinutes, setLogMinutes] = useState('45');

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);
      const [progRes, subRes] = await Promise.all([
        learningWorkspaceApi.getProgressAnalytics(),
        learningWorkspaceApi.listSubjects({ archived: 'false' }),
      ]);
      setAnalytics(progRes);
      setSubjects(subRes.subjects || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load learning analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const handleLogManualSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logTitle.trim()) return;
    try {
      await learningWorkspaceApi.logStudySession({
        title: logTitle.trim(),
        subjectId: logSubjectId !== 'none' ? logSubjectId : null,
        durationMinutes: Number(logMinutes) || 30,
        recordSource: 'user_entered',
      });
      toast.success('User-entered study session logged');
      setLogTitle('');
      loadAnalytics();
    } catch {
      toast.error('Failed to log study session');
    }
  };

  const calc = analytics?.calculatedProgress || {};
  const auto = analytics?.autoRecordedActivity || {};
  const manual = analytics?.userEnteredProgress || {};
  const breakdown = analytics?.subjectBreakdown || [];
  const sessions = analytics?.sessionHistory || [];

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-6xl">
        <SectionHeader
          title="Learning Progress & Honest Analytics"
          description="Clear separation of calculated completion counts, automatic platform activity, and self-logged study time."
          className="mb-6"
        />

        <LearningSubNav />

        {loading ? (
          <SkeletonList rows={4} />
        ) : error ? (
          <ErrorState title="Analytics unavailable" description={error} onRetry={loadAnalytics} />
        ) : (
          <div className="space-y-6">
            {/* Three Honest Metric Buckets */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="border-slate-200/90 bg-white dark:bg-card">
                <CardHeader className="pb-2">
                  <Badge variant="outline" className="w-fit mb-1">Calculated Progress</Badge>
                  <CardTitle className="text-lg">
                    {calc.completedTopics || 0} / {calc.totalTopics || 0} Topics
                  </CardTitle>
                  <CardDescription>Computed directly from subject checklists & tasks</CardDescription>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground space-y-1">
                  <p>Active subjects: {calc.subjectsCount || 0}</p>
                  <p>Study tasks done: {calc.completedStudyTasks || 0} / {calc.totalStudyTasks || 0}</p>
                  <p>Academic tasks done: {calc.completedAcademicTasks || 0} / {calc.totalAcademicTasks || 0}</p>
                </CardContent>
              </Card>

              <Card className="border-slate-200/90 bg-white dark:bg-card">
                <CardHeader className="pb-2">
                  <Badge variant="secondary" className="w-fit mb-1">Auto-Recorded Activity</Badge>
                  <CardTitle className="text-lg">{auto.autoRecordedStudyMinutes || 0} Timer Min</CardTitle>
                  <CardDescription>Recorded from study timer & material opens</CardDescription>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground space-y-1">
                  <p>Saved materials: {auto.resourcesSavedCount || 0}</p>
                  <p>Total material views: {auto.totalResourceViews || 0}</p>
                </CardContent>
              </Card>

              <Card className="border-slate-200/90 bg-white dark:bg-card">
                <CardHeader className="pb-2">
                  <Badge variant="outline" className="w-fit mb-1">User-Entered Progress</Badge>
                  <CardTitle className="text-lg">{manual.userLoggedStudyMinutes || 0} Logged Min</CardTitle>
                  <CardDescription>Manual session logs & manual subject overrides</CardDescription>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground space-y-1">
                  <p>Manual logs recorded: {manual.userLoggedSessionCount || 0}</p>
                  <p>Subjects using manual %: {manual.manualOverrideSubjectsCount || 0}</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Subject Progress Breakdown */}
              <Card className="lg:col-span-2 border-slate-200/90 bg-white dark:bg-card">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" /> Subject-by-Subject Progress
                  </CardTitle>
                  <CardDescription>Each bar specifies whether it comes from topic completion or manual override.</CardDescription>
                </CardHeader>
                <CardContent>
                  {breakdown.length === 0 ? (
                    <EmptyState title="No subjects tracked yet" description="Create a subject in Subjects to track progress." />
                  ) : (
                    <div className="space-y-4">
                      {breakdown.map((b: any) => {
                        const pct = b.manualProgressOverride !== null ? b.manualProgressOverride : b.calculatedPercent;
                        return (
                          <div key={b.subjectId} className="space-y-1.5">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-medium">{b.name} {b.code ? `(${b.code})` : ''}</span>
                              <span className="text-xs text-muted-foreground">
                                {pct}% · {b.manualProgressOverride !== null ? 'User-entered' : `${b.completedTopics}/${b.totalTopics} topics`}
                              </span>
                            </div>
                            <Progress value={pct} className="h-2" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Log User-Entered Study Session */}
              <Card className="border-slate-200/90 bg-white dark:bg-card h-fit">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="h-4 w-4 text-primary" /> Log Study Session
                  </CardTitle>
                  <CardDescription>Record offline study blocks explicitly labeled as user-entered.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleLogManualSession} className="space-y-3">
                    <div>
                      <Label>Session Focus *</Label>
                      <Input value={logTitle} onChange={(e) => setLogTitle(e.target.value)} placeholder="e.g. Solved Graph Practice Set" required />
                    </div>
                    <div>
                      <Label>Subject (optional)</Label>
                      <Select value={logSubjectId} onValueChange={setLogSubjectId}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">General</SelectItem>
                          {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Duration (minutes)</Label>
                      <Input type="number" min={1} max={720} value={logMinutes} onChange={(e) => setLogMinutes(e.target.value)} />
                    </div>
                    <Button type="submit" size="sm" className="w-full"><Plus className="h-4 w-4 mr-1.5" /> Record Study Time</Button>
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* Session History */}
            <Card className="border-slate-200/90 bg-white dark:bg-card">
              <CardHeader>
                <CardTitle className="text-base">Recent Study Session Logs</CardTitle>
              </CardHeader>
              <CardContent>
                {sessions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No study sessions logged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {sessions.map((s: any) => (
                      <div key={s._id} className="flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm">
                        <div>
                          <p className="font-medium">{s.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {s.subjectId?.name || 'General'} · {format(new Date(s.startedAt), 'MMM d, h:mm a')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={s.recordSource === 'auto_recorded' ? 'secondary' : 'outline'}>
                            {s.recordSource === 'auto_recorded' ? 'Auto-recorded' : 'User-entered'}
                          </Badge>
                          <span className="font-medium">{s.durationMinutes} min</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
};

export default LearningProgressPage;
