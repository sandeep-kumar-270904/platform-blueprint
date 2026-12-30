import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Header } from '@/components/layout/Header';
import { SectionHeader } from '@/components/ui/section-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonList } from '@/components/ui/skeleton';
import { LearningSubNav } from '@/components/learning/LearningSubNav';
import { AcademicTaskItem, learningWorkspaceApi, SubjectItem } from '@/services/learningWorkspaceApi';
import { Calendar, Download, Paperclip, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export const AcademicTasksPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState<AcademicTaskItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [view, setView] = useState<'all' | 'upcoming' | 'overdue' | 'completed'>('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [title, setTitle] = useState('');
  const [taskType, setTaskType] = useState<'assignment' | 'project' | 'lab' | 'exam' | 'quiz' | 'presentation' | 'reading'>('assignment');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [subjectId, setSubjectId] = useState(searchParams.get('subjectId') || 'none');
  const [dueAt, setDueAt] = useState('');
  const [description, setDescription] = useState('');

  const loadTasks = async () => {
    try {
      setLoading(true);
      const [tasksRes, subRes] = await Promise.all([
        learningWorkspaceApi.listAcademicTasks({
          view,
          subjectId: subjectFilter !== 'all' ? subjectFilter : '',
        }),
        learningWorkspaceApi.listSubjects({ archived: 'false' }),
      ]);
      setTasks(tasksRes.tasks || []);
      setSubjects(subRes.subjects || []);
    } catch {
      toast.error('Failed to load academic tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [view, subjectFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await learningWorkspaceApi.createAcademicTask({
        title: title.trim(),
        taskType,
        priority,
        subjectId: subjectId !== 'none' ? subjectId : null,
        dueAt: dueAt || null,
        description: description.trim(),
      });
      toast.success('Academic task added & synced to Calendar');
      setCreateOpen(false);
      setSearchParams({});
      setTitle('');
      setDescription('');
      setDueAt('');
      loadTasks();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create task');
    }
  };

  const handleStatusChange = async (taskId: string, status: string) => {
    try {
      await learningWorkspaceApi.updateAcademicTask(taskId, { status });
      loadTasks();
    } catch {
      toast.error('Could not update task status');
    }
  };

  const handleUploadAttachment = async (taskId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await learningWorkspaceApi.uploadAcademicTaskAttachment(taskId, file);
      toast.success('Attached supporting material');
      loadTasks();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Upload failed');
    } finally {
      e.target.value = '';
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      await learningWorkspaceApi.deleteAcademicTask(taskId);
      toast.success('Task removed');
      loadTasks();
    } catch {
      toast.error('Failed to delete task');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-background">
      <Header />
      <main id="main-content" className="container mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <SectionHeader
            title="Academic Tasks, Assignments & Exams"
            description="Track student-entered coursework, labs, projects, and exam milestones synced with your Calendar."
          />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/calendar"><Calendar className="h-4 w-4 mr-1.5" /> Open Calendar</Link>
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> Add Task / Exam
            </Button>
          </div>
        </div>

        <LearningSubNav />

        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'upcoming', 'overdue', 'completed'] as const).map((v) => (
              <Button key={v} size="sm" variant={view === v ? 'default' : 'outline'} onClick={() => setView(v)} className="capitalize">
                {v}
              </Button>
            ))}
          </div>
          <Select value={subjectFilter} onValueChange={setSubjectFilter}>
            <SelectTrigger className="w-48 h-9"><SelectValue placeholder="Subject" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Subjects</SelectItem>
              {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <SkeletonList rows={4} />
        ) : tasks.length === 0 ? (
          <EmptyState
            title="No academic tasks found"
            description="Add assignments, lab submissions, projects, or exam dates to keep everything organized."
            actionLabel="Add Academic Task"
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const isOverdue =
                task.dueAt &&
                new Date(task.dueAt).getTime() < Date.now() &&
                !['submitted', 'completed'].includes(task.status);
              return (
                <Card key={task._id} className="border-slate-200/90 bg-white dark:bg-card">
                  <CardContent className="pt-4 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-base">{task.title}</h3>
                        <Badge variant="outline" className="capitalize">{task.taskType}</Badge>
                        <Badge variant={task.priority === 'high' ? 'destructive' : 'secondary'} className="capitalize">
                          {task.priority}
                        </Badge>
                        {task.subjectId && <Badge variant="secondary">{task.subjectId.name}</Badge>}
                        <Badge variant="outline" className="text-[11px]">Student-Entered</Badge>
                        {isOverdue && <Badge variant="destructive">Overdue</Badge>}
                      </div>
                      {task.description && <p className="text-sm text-muted-foreground">{task.description}</p>}
                      <p className="text-xs text-muted-foreground">
                        {task.dueAt ? `Due: ${format(new Date(task.dueAt), 'MMM d, yyyy · h:mm a')}` : 'No due date set'}
                      </p>

                      {task.attachments && task.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {task.attachments.map((att) => (
                            <Button
                              key={att.docId}
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => learningWorkspaceApi.downloadAcademicTaskAttachment(task._id, att.docId, att.originalName)}
                            >
                              <Download className="h-3 w-3 mr-1" /> {att.originalName}
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Select value={task.status} onValueChange={(v) => handleStatusChange(task._id, v)}>
                        <SelectTrigger className="w-36 h-8 text-xs capitalize"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="todo">To Do</SelectItem>
                          <SelectItem value="in_progress">In Progress</SelectItem>
                          <SelectItem value="submitted">Submitted</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                        </SelectContent>
                      </Select>
                      <label className="inline-flex items-center gap-1 px-2.5 h-8 rounded-md text-xs border cursor-pointer hover:bg-slate-50">
                        <Paperclip className="h-3.5 w-3.5" /> Attach
                        <input type="file" className="hidden" onChange={(e) => handleUploadAttachment(task._id, e)} />
                      </label>
                      <Button size="icon" variant="ghost" onClick={() => handleDelete(task._id)} aria-label={`Delete ${task.title}`}>
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (!o) setSearchParams({}); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Academic Task, Assignment, or Exam</DialogTitle>
              <DialogDescription>Dates are student-entered and automatically appear in your unified Calendar.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <Label>Task Title *</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. DBMS Lab Assignment 3" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Type</Label>
                  <Select value={taskType} onValueChange={(v: any) => setTaskType(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="assignment">Assignment</SelectItem>
                      <SelectItem value="lab">Lab Work</SelectItem>
                      <SelectItem value="project">Project Milestone</SelectItem>
                      <SelectItem value="exam">Exam Prep</SelectItem>
                      <SelectItem value="quiz">Quiz Prep</SelectItem>
                      <SelectItem value="presentation">Presentation</SelectItem>
                      <SelectItem value="reading">Reading</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Priority</Label>
                  <Select value={priority} onValueChange={(v: any) => setPriority(v)}>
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
                  <Select value={subjectId} onValueChange={setSubjectId}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned</SelectItem>
                      {subjects.map((s) => <SelectItem key={s._id} value={s._id}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Due Date & Time</Label>
                  <Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
                </div>
              </div>
              <div>
                <Label>Instructions / Notes</Label>
                <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Submission format, rubric notes..." />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                <Button type="submit">Add Task</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default AcademicTasksPage;
