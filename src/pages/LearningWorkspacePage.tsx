import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { LearningSubNav } from '@/components/learning/LearningSubNav';
import { learningWorkspaceApi } from '@/services/learningWorkspaceApi';
import { sanitizeUrl } from '@/lib/safeUrl';
import { useAppShell } from '@/components/layout/AppShell';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  ExternalLink,
  FileText,
  FolderKanban,
  GraduationCap,
  LineChart,
  Pin,
  Plus,
  Sparkles,
  Timer,
  Users,
  Video,
} from 'lucide-react';

export const LearningWorkspacePage: React.FC = () => {
  const navigate = useNavigate();
  const { openAssistant } = useAppShell();
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await learningWorkspaceApi.getOverview();
      setOverview(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load learning workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const subjects = overview?.subjects || [];
  const recentNotes = overview?.recentNotes || [];
  const savedResources = overview?.savedResources || [];
  const recentResources = overview?.recentResources || [];
  const todayStudyTasks = overview?.todayStudyTasks || [];
  const pendingAssignments = overview?.pendingAssignments || [];
  const upcomingStudySessions = overview?.upcomingStudySessions || [];
  const myStudyGroups = overview?.myStudyGroups || [];
  const continueLearning = overview?.continueLearning || {};

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-7xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
          <SectionHeader
            title="Learning Workspace"
            description="Your central academic hub for subjects, personal notes, study materials, study goals, and deadlines."
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => navigate('/learning/notes?new=1')}>
              <Plus className="h-4 w-4 mr-1.5" /> Create Note
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/learning/subjects?new=1')}>
              <FolderKanban className="h-4 w-4 mr-1.5" /> Add Subject
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/learning/planner?new=goal')}>
              <CalendarClock className="h-4 w-4 mr-1.5" /> Study Goal
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/learning/tasks?new=1')}>
              <CheckSquare className="h-4 w-4 mr-1.5" /> Academic Task
            </Button>
            <Button size="sm" variant="outline" onClick={() => openAssistant({ contextModule: 'learning', contextLabel: 'Learning Workspace' })}>
              <Sparkles className="h-4 w-4 mr-1.5 text-primary" /> Ask AI
            </Button>
          </div>
        </div>

        <LearningSubNav />

        {loading ? (
          <SkeletonList rows={4} />
        ) : error ? (
          <ErrorState title="Workspace unavailable" description={error} onRetry={loadOverview} />
        ) : (
          <div className="space-y-6">
            {/* Continue Learning Strip */}
            {(continueLearning.recentSubject || continueLearning.recentNote || continueLearning.recentResource) && (
              <Card className="border-slate-200/90 bg-white dark:bg-card shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" /> Continue Learning
                  </CardTitle>
                  <CardDescription>Resume where you last worked in your workspace.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {continueLearning.recentSubject && (
                    <Link
                      to={`/learning/subjects/${continueLearning.recentSubject._id}`}
                      className="rounded-xl border border-slate-200/80 p-3.5 hover:border-primary/40 hover:bg-slate-50/70 transition-colors flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Subject</p>
                        <p className="font-semibold text-sm truncate mt-0.5">{continueLearning.recentSubject.name}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {continueLearning.recentSubject.progressSummary?.completedTopics || 0}/
                          {continueLearning.recentSubject.progressSummary?.totalTopics || 0} topics
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </Link>
                  )}

                  {continueLearning.recentNote && (
                    <Link
                      to={`/learning/notes?noteId=${continueLearning.recentNote._id}`}
                      className="rounded-xl border border-slate-200/80 p-3.5 hover:border-primary/40 hover:bg-slate-50/70 transition-colors flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Recent Note</p>
                        <p className="font-semibold text-sm truncate mt-0.5">{continueLearning.recentNote.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Folder: {continueLearning.recentNote.folder || 'General'}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </Link>
                  )}

                  {continueLearning.recentResource && (
                    <Link
                      to="/learning/resources"
                      className="rounded-xl border border-slate-200/80 p-3.5 hover:border-primary/40 hover:bg-slate-50/70 transition-colors flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Recent Material</p>
                        <p className="font-semibold text-sm truncate mt-0.5">{continueLearning.recentResource.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 capitalize">
                          {continueLearning.recentResource.resourceType}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </Link>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 2 cols */}
              <div className="lg:col-span-2 space-y-6">
                {/* Subjects Overview */}
                <Card className="border-slate-200/90 bg-white dark:bg-card shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <FolderKanban className="h-4 w-4 text-blue-600" /> Active Subjects & Courses
                      </CardTitle>
                      <CardDescription>Organized coursework and independent learning tracks.</CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" asChild>
                      <Link to="/learning/subjects">Manage all <ArrowRight className="ml-1 h-3.5 w-3.5" /></Link>
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {subjects.length === 0 ? (
                      <EmptyState
                        title="No subjects yet"
                        description="Create a semester subject or personal course to organize topics, notes, and deadlines."
                        actionLabel="Create First Subject"
                        onAction={() => navigate('/learning/subjects?new=1')}
                      />
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {subjects.slice(0, 6).map((sub: any) => {
                          const summary = sub.progressSummary || {};
                          const pct =
                            summary.manualProgressOverride !== null && summary.manualProgressOverride !== undefined
                              ? summary.manualProgressOverride
                              : summary.calculatedPercent || 0;
                          return (
                            <Link
                              key={sub._id}
                              to={`/learning/subjects/${sub._id}`}
                              className="rounded-xl border border-slate-200/80 p-4 hover:border-slate-300 hover:bg-slate-50/60 transition-colors block"
                            >
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm truncate">{sub.name}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {[sub.code, sub.semester, sub.courseType].filter(Boolean).join(' · ')}
                                  </p>
                                </div>
                                <Badge variant="outline" className="text-[11px] shrink-0">
                                  {summary.progressSource === 'user_entered' ? 'Manual' : `${summary.completedTopics || 0}/${summary.totalTopics || 0}`}
                                </Badge>
                              </div>
                              <Progress value={pct} className="h-1.5" />
                              <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                                <span>{pct}% complete</span>
                                <span>{summary.progressSource === 'user_entered' ? 'Manual override' : 'Topic progress'}</span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Recently Opened Notes */}
                <Card className="border-slate-200/90 bg-white dark:bg-card shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <FileText className="h-4 w-4 text-emerald-600" /> Personal Notes Library
                      </CardTitle>
                      <CardDescription>Private by default unless explicitly shared with a study group.</CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" asChild>
                      <Link to="/learning/notes">Open notes <ArrowRight className="ml-1 h-3.5 w-3.5" /></Link>
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {recentNotes.length === 0 ? (
                      <EmptyState
                        title="No personal notes yet"
                        description="Write structured study notes linked to your subjects, topics, and goals."
                        actionLabel="Write a Note"
                        onAction={() => navigate('/learning/notes?new=1')}
                      />
                    ) : (
                      <div className="space-y-2">
                        {recentNotes.map((note: any) => (
                          <Link
                            key={note._id}
                            to={`/learning/notes?noteId=${note._id}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-3.5 py-2.5 hover:bg-slate-50/70 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                {note.isPinned && <Pin className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                                <p className="text-sm font-medium truncate">{note.title}</p>
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                {[note.folder, note.subjectId?.name, ...(note.tags || []).slice(0, 2)].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                            <span className="text-xs text-muted-foreground shrink-0">
                              {note.lastEditedAt ? format(new Date(note.lastEditedAt), 'MMM d') : ''}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Saved & Recent Study Resources */}
                <Card className="border-slate-200/90 bg-white dark:bg-card shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-violet-600" /> Study Resources & Materials
                      </CardTitle>
                      <CardDescription>Bookmarked YouTube tutorials, PDFs, docs, and personal links.</CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" asChild>
                      <Link to="/learning/resources">Browse library <ArrowRight className="ml-1 h-3.5 w-3.5" /></Link>
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {savedResources.length === 0 && recentResources.length === 0 ? (
                      <EmptyState
                        title="No saved study resources"
                        description="Save helpful videos, docs, or lecture slides into subject collections."
                        actionLabel="Add or Browse Materials"
                        onAction={() => navigate('/learning/resources')}
                      />
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(savedResources.length > 0 ? savedResources : recentResources).slice(0, 4).map((res: any) => {
                          const href = sanitizeUrl(res.url, { allowRelative: false });
                          return (
                            <div key={res._id} className="rounded-xl border border-slate-200/80 p-3 flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{res.title}</p>
                                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                  {res.collectionName || 'General'} · <span className="capitalize">{res.resourceType}</span>
                                </p>
                              </div>
                              {href && (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-muted-foreground hover:text-primary shrink-0 p-1"
                                  aria-label={`Open ${res.title}`}
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Right Column */}
              <div className="space-y-6">
                {/* Today's Study Plan */}
                <Card className="border-slate-200/90 bg-white dark:bg-card shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <CalendarClock className="h-4 w-4 text-primary" /> Today's Study Tasks
                    </CardTitle>
                    <Link to="/learning/planner" className="text-xs font-medium text-primary hover:underline">
                      Planner
                    </Link>
                  </CardHeader>
                  <CardContent>
                    {todayStudyTasks.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No study tasks scheduled for today.</p>
                    ) : (
                      <div className="space-y-2">
                        {todayStudyTasks.map((t: any) => (
                          <div key={t._id} className="rounded-lg border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{t.title}</p>
                              <p className="text-xs text-muted-foreground truncate">{t.goalTitle}</p>
                            </div>
                            <Badge variant="outline" className="text-[10px] capitalize">{t.priority}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="mt-3 pt-3 border-t flex gap-2">
                      <Button size="sm" variant="outline" className="w-full" asChild>
                        <Link to="/learning/planner"><Timer className="h-3.5 w-3.5 mr-1.5" /> Study Timer & Goals</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Pending Assignments & Exams */}
                <Card className="border-slate-200/90 bg-white dark:bg-card shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between pb-3">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <CheckSquare className="h-4 w-4 text-rose-600" /> Academic Deadlines
                      </CardTitle>
                      <CardDescription>Student-entered assignments, labs & exams</CardDescription>
                    </div>
                    <Link to="/learning/tasks" className="text-xs font-medium text-primary hover:underline">
                      All tasks
                    </Link>
                  </CardHeader>
                  <CardContent>
                    {pendingAssignments.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No pending assignments or exams.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingAssignments.slice(0, 5).map((task: any) => (
                          <Link
                            key={task._id}
                            to="/learning/tasks"
                            className="block rounded-lg border border-slate-200/80 px-3 py-2 hover:bg-slate-50/70 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-medium truncate">{task.title}</p>
                              <Badge variant="secondary" className="text-[10px] capitalize shrink-0">{task.taskType}</Badge>
                            </div>
                            <div className="flex items-center justify-between mt-1 text-xs text-muted-foreground">
                              <span>{task.dueAt ? format(new Date(task.dueAt), 'MMM d, h:mm a') : 'No due date'}</span>
                              <span>Student-entered</span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Study Groups & Classrooms Integration */}
                <Card className="border-slate-200/90 bg-white dark:bg-card shadow-xs">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Users className="h-4 w-4 text-indigo-600" /> Connected Collaboration
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {upcomingStudySessions.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Upcoming Live Sessions</p>
                        {upcomingStudySessions.slice(0, 3).map((sess: any) => (
                          <Link
                            key={sess._id}
                            to={sess.href}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 px-3 py-2 text-sm hover:bg-slate-50/70"
                          >
                            <span className="truncate font-medium">{sess.title}</span>
                            <Video className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          </Link>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">My Study Groups</p>
                      {myStudyGroups.length === 0 ? (
                        <p className="text-xs text-muted-foreground">Join a study group to share workspace notes safely.</p>
                      ) : (
                        myStudyGroups.slice(0, 3).map((g: any) => (
                          <Link
                            key={g._id}
                            to={`/study-groups/${g._id}`}
                            className="flex items-center justify-between rounded-lg border border-slate-200/80 px-3 py-2 text-sm hover:bg-slate-50/70"
                          >
                            <span className="truncate font-medium">{g.name}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          </Link>
                        ))
                      )}
                    </div>

                    <div className="pt-2 flex flex-col gap-1.5">
                      <Button variant="outline" size="sm" asChild>
                        <Link to="/calendar"><Calendar className="h-3.5 w-3.5 mr-1.5" /> Open Unified Calendar</Link>
                      </Button>
                      <Button variant="outline" size="sm" asChild>
                        <Link to="/learning/progress"><LineChart className="h-3.5 w-3.5 mr-1.5" /> View Learning Progress</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default LearningWorkspacePage;
