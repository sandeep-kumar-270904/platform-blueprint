import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { LearningSubNav } from '@/components/learning/LearningSubNav';
import { learningWorkspaceApi, SubjectItem } from '@/services/learningWorkspaceApi';
import { sanitizeUrl } from '@/lib/safeUrl';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Circle,
  Clock,
  ExternalLink,
  FileText,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

export const SubjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [subject, setSubject] = useState<SubjectItem | null>(null);
  const [notes, setNotes] = useState<any[]>([]);
  const [resources, setResources] = useState<any[]>([]);
  const [goals, setGoals] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [suggestedGroups, setSuggestedGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicChapter, setNewTopicChapter] = useState('');
  const [manualPct, setManualPct] = useState('');

  const loadDetail = async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const data = await learningWorkspaceApi.getSubject(id);
      setSubject(data.subject);
      setNotes(data.notes || []);
      setResources(data.resources || []);
      setGoals(data.goals || []);
      setTasks(data.tasks || []);
      setSuggestedGroups(data.suggestedGroups || []);
      setManualPct(
        data.subject?.manualProgressOverride !== null && data.subject?.manualProgressOverride !== undefined
          ? String(data.subject.manualProgressOverride)
          : ''
      );
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load subject workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !newTopicTitle.trim()) return;
    try {
      const res = await learningWorkspaceApi.addSubjectTopic(id, {
        title: newTopicTitle.trim(),
        chapter: newTopicChapter.trim(),
      });
      setSubject(res.subject);
      setNewTopicTitle('');
      setNewTopicChapter('');
      toast.success('Topic added');
    } catch {
      toast.error('Failed to add topic');
    }
  };

  const handleCycleTopicStatus = async (topic: any) => {
    if (!id) return;
    const nextStatus =
      topic.status === 'pending'
        ? 'in_progress'
        : topic.status === 'in_progress'
        ? 'completed'
        : 'pending';
    try {
      const res = await learningWorkspaceApi.updateSubjectTopic(id, topic._id, { status: nextStatus });
      setSubject(res.subject);
    } catch {
      toast.error('Failed to update topic status');
    }
  };

  const handleDeleteTopic = async (topicId: string) => {
    if (!id) return;
    try {
      const res = await learningWorkspaceApi.deleteSubjectTopic(id, topicId);
      setSubject(res.subject);
    } catch {
      toast.error('Failed to delete topic');
    }
  };

  const handleSaveManualProgress = async () => {
    if (!id) return;
    try {
      const val = manualPct.trim() === '' ? null : Math.min(100, Math.max(0, Number(manualPct)));
      const res = await learningWorkspaceApi.updateSubject(id, { manualProgressOverride: val });
      setSubject(res.subject);
      toast.success(val === null ? 'Reverted to calculated topic progress' : 'Saved user-entered progress');
    } catch {
      toast.error('Failed to update progress');
    }
  };

  const progress = subject?.progressSummary;
  const pct =
    progress?.manualProgressOverride !== null && progress?.manualProgressOverride !== undefined
      ? progress.manualProgressOverride
      : progress?.calculatedPercent || 0;

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-6xl">
        <LearningSubNav />

        <Button variant="ghost" size="sm" className="mb-4 -ml-2" asChild>
          <Link to="/learning/subjects"><ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Subjects</Link>
        </Button>

        {loading ? (
          <SkeletonList rows={4} />
        ) : error || !subject ? (
          <ErrorState title="Subject unavailable" description={error || 'Not found'} onRetry={loadDetail} />
        ) : (
          <div className="space-y-6">
            {/* Subject Header Card */}
            <Card className="border-slate-200/90 bg-white dark:bg-card shadow-xs">
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-2xl">{subject.name}</CardTitle>
                      {subject.code && <Badge variant="outline">{subject.code}</Badge>}
                      {subject.semester && <Badge variant="secondary">{subject.semester}</Badge>}
                      <Badge variant="outline" className="capitalize">{subject.courseType}</Badge>
                    </div>
                    {subject.instructor && (
                      <p className="text-sm text-muted-foreground mt-1">Instructor: {subject.instructor}</p>
                    )}
                    {subject.description && (
                      <CardDescription className="mt-2">{subject.description}</CardDescription>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => navigate(`/learning/notes?new=1&subjectId=${subject._id}`)}>
                      <Plus className="h-4 w-4 mr-1.5" /> Note for Subject
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate(`/learning/tasks?new=1&subjectId=${subject._id}`)}>
                      <CheckSquare className="h-4 w-4 mr-1.5" /> Add Task
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="border-t pt-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold">{pct}% Progress</span>
                      <span className="text-muted-foreground">
                        {progress?.progressSource === 'user_entered'
                          ? 'Source: User-entered override'
                          : `Calculated: ${progress?.completedTopics || 0} of ${progress?.totalTopics || 0} topics completed`}
                      </span>
                    </div>
                    <Progress value={pct} className="h-2.5" />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Label htmlFor="manual-pct" className="text-xs whitespace-nowrap">Manual %:</Label>
                    <Input
                      id="manual-pct"
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Auto"
                      value={manualPct}
                      onChange={(e) => setManualPct(e.target.value)}
                      className="w-20 h-8 text-xs"
                    />
                    <Button size="sm" variant="outline" onClick={handleSaveManualProgress}>Apply</Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Tabs defaultValue="topics" className="space-y-4">
              <TabsList className="flex flex-wrap h-auto">
                <TabsTrigger value="topics">Topics ({subject.topics.length})</TabsTrigger>
                <TabsTrigger value="notes">Linked Notes ({notes.length})</TabsTrigger>
                <TabsTrigger value="resources">Materials ({resources.length})</TabsTrigger>
                <TabsTrigger value="tasks">Tasks & Goals ({tasks.length + goals.length})</TabsTrigger>
                <TabsTrigger value="groups">Study Groups ({suggestedGroups.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="topics" className="space-y-4">
                <Card className="border-slate-200/90 bg-white dark:bg-card">
                  <CardHeader>
                    <CardTitle className="text-base">Topics & Chapters Checklist</CardTitle>
                    <CardDescription>Click a status button to cycle Pending → In Progress → Completed.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <form onSubmit={handleAddTopic} className="flex flex-col sm:flex-row gap-2">
                      <Input
                        placeholder="Add syllabus topic or chapter..."
                        value={newTopicTitle}
                        onChange={(e) => setNewTopicTitle(e.target.value)}
                        className="flex-1"
                      />
                      <Input
                        placeholder="Unit/Chapter (optional)"
                        value={newTopicChapter}
                        onChange={(e) => setNewTopicChapter(e.target.value)}
                        className="sm:w-44"
                      />
                      <Button type="submit" size="sm"><Plus className="h-4 w-4 mr-1" /> Add Topic</Button>
                    </form>

                    {subject.topics.length === 0 ? (
                      <EmptyState title="No topics listed" description="Add topics or syllabus chapters above to track completion." />
                    ) : (
                      <div className="space-y-2">
                        {subject.topics.map((t) => (
                          <div key={t._id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-3.5 py-2.5">
                            <button
                              type="button"
                              onClick={() => handleCycleTopicStatus(t)}
                              className="flex items-center gap-3 text-left flex-1 min-w-0"
                            >
                              {t.status === 'completed' ? (
                                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                              ) : t.status === 'in_progress' ? (
                                <Clock className="h-5 w-5 text-amber-500 shrink-0" />
                              ) : (
                                <Circle className="h-5 w-5 text-slate-400 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className={`text-sm font-medium truncate ${t.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                                  {t.title}
                                </p>
                                {t.chapter && <p className="text-xs text-muted-foreground">{t.chapter}</p>}
                              </div>
                            </button>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="capitalize text-xs">
                                {t.status.replace('_', ' ')}
                              </Badge>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleDeleteTopic(t._id)}
                                aria-label={`Remove ${t.title}`}
                              >
                                <Trash2 className="h-4 w-4 text-muted-foreground" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="notes">
                <Card className="border-slate-200/90 bg-white dark:bg-card">
                  <CardContent className="pt-6">
                    {notes.length === 0 ? (
                      <EmptyState
                        title="No linked notes"
                        description="Create a personal note associated with this subject."
                        actionLabel="Create Note"
                        onAction={() => navigate(`/learning/notes?new=1&subjectId=${subject._id}`)}
                      />
                    ) : (
                      <div className="space-y-2">
                        {notes.map((n) => (
                          <Link
                            key={n._id}
                            to={`/learning/notes?noteId=${n._id}`}
                            className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3 hover:bg-slate-50/70"
                          >
                            <div className="flex items-center gap-2.5">
                              <FileText className="h-4 w-4 text-primary" />
                              <div>
                                <p className="font-medium text-sm">{n.title}</p>
                                <p className="text-xs text-muted-foreground">{n.folder}</p>
                              </div>
                            </div>
                            <Badge variant="outline">Open</Badge>
                          </Link>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="resources">
                <Card className="border-slate-200/90 bg-white dark:bg-card">
                  <CardContent className="pt-6">
                    {resources.length === 0 ? (
                      <EmptyState
                        title="No linked resources"
                        description="Bookmark or save study materials tagged with this subject in Resources."
                        actionLabel="Open Resource Library"
                        onAction={() => navigate('/learning/resources')}
                      />
                    ) : (
                      <div className="space-y-2">
                        {resources.map((r) => {
                          const href = sanitizeUrl(r.url, { allowRelative: false });
                          return (
                            <div key={r._id} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3">
                              <div>
                                <p className="font-medium text-sm">{r.title}</p>
                                <p className="text-xs text-muted-foreground capitalize">{r.resourceType} · {r.collectionName}</p>
                              </div>
                              {href && (
                                <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-xs inline-flex items-center gap-1">
                                  Open <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="tasks">
                <Card className="border-slate-200/90 bg-white dark:bg-card">
                  <CardContent className="pt-6 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold mb-2">Study Goals ({goals.length})</h3>
                      {goals.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No study goals linked to this subject.</p>
                      ) : (
                        <div className="space-y-2">
                          {goals.map((g) => (
                            <Link key={g._id} to="/learning/planner" className="block rounded-lg border p-3 hover:bg-slate-50">
                              <p className="font-medium text-sm">{g.title}</p>
                              <p className="text-xs text-muted-foreground capitalize">{g.planPeriod} · {g.status}</p>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold mb-2">Assignments & Academic Tasks ({tasks.length})</h3>
                      {tasks.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No academic tasks linked to this subject.</p>
                      ) : (
                        <div className="space-y-2">
                          {tasks.map((t) => (
                            <Link key={t._id} to="/learning/tasks" className="flex items-center justify-between rounded-lg border p-3 hover:bg-slate-50">
                              <div>
                                <p className="font-medium text-sm">{t.title}</p>
                                <p className="text-xs text-muted-foreground capitalize">{t.taskType} · {t.status.replace('_', ' ')}</p>
                              </div>
                              <Badge variant="outline" className="text-[11px]">Student-entered</Badge>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="groups">
                <Card className="border-slate-200/90 bg-white dark:bg-card">
                  <CardContent className="pt-6">
                    {suggestedGroups.length === 0 ? (
                      <EmptyState
                        title="No study groups linked"
                        description="Explore StudentHub study groups to collaborate on this subject."
                        actionLabel="Browse Study Groups"
                        onAction={() => navigate('/study-groups')}
                      />
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {suggestedGroups.map((g) => (
                          <Link key={g._id} to={`/study-groups/${g._id}`} className="rounded-xl border p-3.5 hover:bg-slate-50 flex items-center justify-between">
                            <div>
                              <p className="font-medium text-sm">{g.name}</p>
                              <p className="text-xs text-muted-foreground">{g.category}</p>
                            </div>
                            <Users className="h-4 w-4 text-muted-foreground" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </main>
    </div>
  );
};

export default SubjectDetailPage;
