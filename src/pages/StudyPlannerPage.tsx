import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { LearningSubNav } from '@/components/learning/LearningSubNav';
import { learningWorkspaceApi, StudyGoalItem, StudyTaskItem, SubjectItem } from '@/services/learningWorkspaceApi';
import { Calendar, CheckCircle2, Circle, Pause, Play, Plus, Square, Timer, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export const StudyPlannerPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [goals, setGoals] = useState<StudyGoalItem[]>([]);
  const [tasks, setTasks] = useState<StudyTaskItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [view, setView] = useState<'all' | 'today' | 'week' | 'upcoming' | 'completed'>('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [goalOpen, setGoalOpen] = useState(searchParams.get('new') === 'goal');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalPeriod, setGoalPeriod] = useState<'daily' | 'weekly' | 'custom'>('weekly');
  const [goalSubjectId, setGoalSubjectId] = useState('none');
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [goalPriority, setGoalPriority] = useState<'low' | 'medium' | 'high'>('medium');

  const [newTaskInputs, setNewTaskInputs] = useState<Record<string, { title: string; date: string }>>({});

  // Real Focus Timer (records auto_recorded StudySessionLog when stopped)
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerTitle, setTimerTitle] = useState('Focused Study Block');
  const [timerSubjectId, setTimerSubjectId] = useState('none');
  const timerRef = useRef<number | null>(null);

  const loadPlanner = async () => {
    try {
      setLoading(true);
      const [planRes, subRes] = await Promise.all([
        learningWorkspaceApi.getPlanner({
          view,
          subjectId: subjectFilter !== 'all' ? subjectFilter : '',
        }),
        learningWorkspaceApi.listSubjects({ archived: 'false' }),
      ]);
      setGoals(planRes.goals || []);
      setTasks(planRes.tasks || []);
      setSubjects(subRes.subjects || []);
    } catch {
      toast.error('Failed to load study planner');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlanner();
  }, [view, subjectFilter]);

  useEffect(() => {
    if (timerRunning) {
      timerRef.current = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    } else if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [timerRunning]);

  const handleStopAndRecordTimer = async () => {
    setTimerRunning(false);
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    try {
      await learningWorkspaceApi.logStudySession({
        title: timerTitle.trim() || 'Focused Study Session',
        subjectId: timerSubjectId !== 'none' ? timerSubjectId : null,
        durationMinutes: mins,
        recordSource: 'auto_recorded',
      });
      toast.success(`Recorded ${mins} min study session`);
      setElapsedSeconds(0);
    } catch {
      toast.error('Failed to save study session');
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    try {
      await learningWorkspaceApi.createGoal({
        title: goalTitle.trim(),
        planPeriod: goalPeriod,
        subjectId: goalSubjectId !== 'none' ? goalSubjectId : null,
        targetDate: goalTargetDate || null,
        priority: goalPriority,
      });
      toast.success('Learning goal created');
      setGoalOpen(false);
      setSearchParams({});
      setGoalTitle('');
      setGoalTargetDate('');
      loadPlanner();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create goal');
    }
  };

  const handleAddTaskToGoal = async (goalId: string) => {
    const entry = newTaskInputs[goalId];
    if (!entry || !entry.title.trim()) return;
    try {
      await learningWorkspaceApi.addPlannerTask(goalId, {
        title: entry.title.trim(),
        scheduledDate: entry.date || null,
      });
      setNewTaskInputs((prev) => ({ ...prev, [goalId]: { title: '', date: '' } }));
      toast.success('Study task added & synced to Calendar');
      loadPlanner();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not add task');
    }
  };

  const handleToggleTask = async (goalId: string, task: StudyTaskItem) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    try {
      await learningWorkspaceApi.updatePlannerTask(goalId, task._id, { status: nextStatus });
      loadPlanner();
    } catch {
      toast.error('Failed to update task');
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    try {
      await learningWorkspaceApi.deleteGoal(goalId);
      toast.success('Goal removed');
      loadPlanner();
    } catch {
      toast.error('Failed to delete goal');
    }
  };

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(elapsedSeconds % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <SectionHeader
            title="Study Planner & Learning Goals"
            description="Daily and weekly learning plans synchronized with your unified StudentHub calendar."
          />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/calendar"><Calendar className="h-4 w-4 mr-1.5" /> View in Calendar</Link>
            </Button>
            <Button size="sm" onClick={() => setGoalOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> New Study Goal
            </Button>
          </div>
        </div>

        <LearningSubNav />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Goals & Tasks (Left 2 cols) */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'today', 'week', 'upcoming', 'completed'] as const).map((v) => (
                  <Button key={v} size="sm" variant={view === v ? 'default' : 'outline'} onClick={() => setView(v)} className="capitalize">
                    {v === 'week' ? 'This Week' : v}
                  </Button>
                ))}
              </div>
              <Select value={subjectFilter} onValueChange={setSubjectFilter}>
                <SelectTrigger className="w-44 h-9"><SelectValue placeholder="Subject" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Subjects</SelectItem>
                  {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {loading ? (
              <SkeletonList rows={3} />
            ) : goals.length === 0 ? (
              <EmptyState
                title="No study goals yet"
                description="Create a weekly or daily learning goal and break it down into scheduled tasks."
                actionLabel="Create First Goal"
                onAction={() => setGoalOpen(true)}
              />
            ) : (
              goals.map((g) => {
                const prog = g.progressSummary || { calculatedPercent: 0, totalTasks: 0, completedTasks: 0 };
                const draft = newTaskInputs[g._id] || { title: '', date: '' };
                return (
                  <Card key={g._id} className="border-slate-200/90 bg-white dark:bg-card">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <CardTitle className="text-base">{g.title}</CardTitle>
                            <Badge variant="outline" className="capitalize">{g.planPeriod}</Badge>
                            {g.subjectId && <Badge variant="secondary">{g.subjectId.name}</Badge>}
                            <Badge variant={g.status === 'completed' ? 'default' : 'outline'} className="capitalize">{g.status}</Badge>
                          </div>
                          {g.targetDate && (
                            <CardDescription className="mt-1">
                              Target date: {format(new Date(g.targetDate), 'MMM d, yyyy')}
                            </CardDescription>
                          )}
                        </div>
                        <Button size="icon" variant="ghost" onClick={() => handleDeleteGoal(g._id)} aria-label={`Delete ${g.title}`}>
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                      <div className="pt-2">
                        <div className="flex justify-between text-xs mb-1 text-muted-foreground">
                          <span>{prog.completedTasks}/{prog.totalTasks} tasks completed</span>
                          <span>{prog.calculatedPercent}%</span>
                        </div>
                        <Progress value={prog.calculatedPercent} className="h-1.5" />
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {(g.tasks || []).map((t) => (
                        <div key={t._id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(g._id, t)}
                            className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                          >
                            {t.status === 'completed' ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            ) : (
                              <Circle className="h-4 w-4 text-slate-400 shrink-0" />
                            )}
                            <span className={`text-sm truncate ${t.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                              {t.title}
                            </span>
                          </button>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {t.scheduledDate ? format(new Date(t.scheduledDate), 'MMM d') : 'Flexible'}
                          </span>
                        </div>
                      ))}

                      <div className="flex flex-col sm:flex-row gap-2 pt-2">
                        <Input
                          placeholder="Add study task to this goal..."
                          value={draft.title}
                          onChange={(e) => setNewTaskInputs((p) => ({ ...p, [g._id]: { ...draft, title: e.target.value } }))}
                          className="h-8 text-xs flex-1"
                        />
                        <Input
                          type="date"
                          value={draft.date}
                          onChange={(e) => setNewTaskInputs((p) => ({ ...p, [g._id]: { ...draft, date: e.target.value } }))}
                          className="h-8 text-xs sm:w-36"
                        />
                        <Button size="sm" variant="outline" onClick={() => handleAddTaskToGoal(g._id)}>
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>

          {/* Right Column: Study Session Timer + Filtered Task Agenda */}
          <div className="space-y-6">
            <Card className="border-slate-200/90 bg-white dark:bg-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Timer className="h-4 w-4 text-primary" /> Study Session Timer
                </CardTitle>
                <CardDescription>Elapsed study blocks are saved honestly as auto-recorded sessions.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-center py-4 rounded-xl bg-slate-50 border">
                  <p className="text-3xl font-mono font-bold tracking-tight">{mins}:{secs}</p>
                </div>
                <Input
                  value={timerTitle}
                  onChange={(e) => setTimerTitle(e.target.value)}
                  placeholder="What are you studying?"
                  className="text-sm"
                />
                <Select value={timerSubjectId} onValueChange={setTimerSubjectId}>
                  <SelectTrigger className="text-sm"><SelectValue placeholder="Subject (optional)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General Study</SelectItem>
                    {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <div className="flex gap-2">
                  <Button className="flex-1" size="sm" onClick={() => setTimerRunning((r) => !r)}>
                    {timerRunning ? <><Pause className="h-4 w-4 mr-1.5" /> Pause</> : <><Play className="h-4 w-4 mr-1.5" /> Start</>}
                  </Button>
                  <Button variant="outline" size="sm" disabled={elapsedSeconds === 0} onClick={handleStopAndRecordTimer}>
                    <Square className="h-4 w-4 mr-1.5" /> Save Log
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200/90 bg-white dark:bg-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Scheduled Agenda ({tasks.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-80 overflow-y-auto">
                {tasks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No tasks in this view filter.</p>
                ) : (
                  tasks.map((t) => (
                    <div key={t._id} className="rounded-lg border p-2.5 text-xs">
                      <p className="font-medium text-sm">{t.title}</p>
                      <p className="text-muted-foreground mt-0.5">
                        {t.goalTitle} {t.effectiveDate ? `· ${format(new Date(t.effectiveDate), 'MMM d')}` : ''}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <Dialog open={goalOpen} onOpenChange={(o) => { setGoalOpen(o); if (!o) setSearchParams({}); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Study Plan / Learning Goal</DialogTitle>
              <DialogDescription>Set a daily, weekly, or milestone study target.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateGoal} className="space-y-3">
              <div>
                <Label>Goal Title *</Label>
                <Input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="e.g. Complete Graph Theory Module" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Plan Period</Label>
                  <Select value={goalPeriod} onValueChange={(v: any) => setGoalPeriod(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily Plan</SelectItem>
                      <SelectItem value="weekly">Weekly Goal</SelectItem>
                      <SelectItem value="custom">Custom Milestone</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Priority</Label>
                  <Select value={goalPriority} onValueChange={(v: any) => setGoalPriority(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Subject (optional)</Label>
                  <Select value={goalSubjectId} onValueChange={setGoalSubjectId}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">General</SelectItem>
                      {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Target Date</Label>
                  <Input type="date" value={goalTargetDate} onChange={(e) => setGoalTargetDate(e.target.value)} />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setGoalOpen(false)}>Cancel</Button>
                <Button type="submit">Create Goal</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default StudyPlannerPage;
