import React from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckSquare,
  FileText,
  FolderKanban,
  GraduationCap,
  Plus,
} from 'lucide-react';

export const LearningCommandSection: React.FC<{ learning?: any }> = ({ learning }) => {
  const subjects = learning?.subjects || [];
  const recentNotes = learning?.recentNotes || [];
  const todayStudyTasks = learning?.todayStudyTasks || [];
  const pendingAssignments = learning?.pendingAssignments || [];
  const savedResources = learning?.savedResources || [];

  const hasContent =
    subjects.length > 0 ||
    recentNotes.length > 0 ||
    todayStudyTasks.length > 0 ||
    pendingAssignments.length > 0 ||
    savedResources.length > 0;

  return (
    <div className="rounded-[24px] bg-white dark:bg-card border border-slate-100 dark:border-white/10 p-5 sm:p-6 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.06)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Learning Workspace &amp; Study Hub
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Subjects, personal notes, study goals, saved materials, and student-entered academic deadlines
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" className="rounded-full h-8 text-xs" asChild>
            <Link to="/learning/notes?new=1"><Plus className="h-3.5 w-3.5 mr-1" /> New Note</Link>
          </Button>
          <Button size="sm" variant="ghost" className="rounded-full h-8 text-xs" asChild>
            <Link to="/learning">Open Workspace <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link>
          </Button>
        </div>
      </div>

      {!hasContent ? (
        <EmptyState
          icon={GraduationCap}
          title="Start building your Learning Workspace"
          description="Add semester subjects, write structured notes, bookmark study materials, and organize daily study tasks."
          actionLabel="Open Learning Workspace"
          onAction={() => { window.location.assign('/learning'); }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Subjects & Progress */}
          <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <FolderKanban className="h-3.5 w-3.5 text-blue-600" /> Subjects ({subjects.length})
              </span>
              <Link to="/learning/subjects" className="text-xs font-medium text-primary hover:underline">Manage</Link>
            </div>
            {subjects.length === 0 ? (
              <p className="text-xs text-muted-foreground">No subjects created yet.</p>
            ) : (
              <div className="space-y-2.5">
                {subjects.slice(0, 3).map((s: any) => {
                  const p = s.progressSummary || {};
                  const pct = p.manualProgressOverride !== null && p.manualProgressOverride !== undefined
                    ? p.manualProgressOverride
                    : p.calculatedPercent || 0;
                  return (
                    <Link key={s._id} to={`/learning/subjects/${s._id}`} className="block group">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium truncate group-hover:text-primary">{s.name}</span>
                        <span className="text-muted-foreground">{pct}%</span>
                      </div>
                      <Progress value={pct} className="h-1.5" />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notes & Study Goals */}
          <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-emerald-600" /> Recent Notes
              </span>
              <Link to="/learning/notes" className="text-xs font-medium text-primary hover:underline">All Notes</Link>
            </div>
            {recentNotes.length === 0 ? (
              <p className="text-xs text-muted-foreground">No notes yet.</p>
            ) : (
              <div className="space-y-2">
                {recentNotes.slice(0, 3).map((n: any) => (
                  <Link
                    key={n._id}
                    to={`/learning/notes?noteId=${n._id}`}
                    className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 px-2.5 py-2 hover:bg-slate-50"
                  >
                    <span className="font-medium truncate">{n.title}</span>
                    <Badge variant="outline" className="text-[10px] shrink-0">{n.folder || 'General'}</Badge>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Today's Plan & Academic Tasks */}
          <div className="rounded-2xl border border-slate-100 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <CheckSquare className="h-3.5 w-3.5 text-rose-600" /> Deadlines &amp; Study Tasks
              </span>
              <Link to="/learning/tasks" className="text-xs font-medium text-primary hover:underline">Tasks</Link>
            </div>
            {pendingAssignments.length === 0 && todayStudyTasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">No urgent deadlines or tasks.</p>
            ) : (
              <div className="space-y-2">
                {pendingAssignments.slice(0, 2).map((t: any) => (
                  <Link
                    key={t._id}
                    to="/learning/tasks"
                    className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 px-2.5 py-2 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{t.title}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {t.dueAt ? format(new Date(t.dueAt), 'MMM d') : 'Student-entered'}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px] capitalize shrink-0">{t.taskType}</Badge>
                  </Link>
                ))}
                {todayStudyTasks.slice(0, 2).map((st: any) => (
                  <Link
                    key={st._id}
                    to="/learning/planner"
                    className="flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-100 px-2.5 py-2 hover:bg-slate-50"
                  >
                    <span className="font-medium truncate">{st.title}</span>
                    <CalendarClock className="h-3.5 w-3.5 text-primary shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
