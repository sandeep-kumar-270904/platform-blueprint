import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  BookOpen,
  CalendarClock,
  CheckSquare,
  FileText,
  FolderKanban,
  GraduationCap,
  LineChart,
} from 'lucide-react';

const TABS = [
  { label: 'Workspace', href: '/learning', icon: GraduationCap, exact: true },
  { label: 'Subjects', href: '/learning/subjects', icon: FolderKanban },
  { label: 'Notes Library', href: '/learning/notes', icon: FileText },
  { label: 'Resources', href: '/learning/resources', icon: BookOpen },
  { label: 'Study Planner', href: '/learning/planner', icon: CalendarClock },
  { label: 'Academic Tasks', href: '/learning/tasks', icon: CheckSquare },
  { label: 'Progress', href: '/learning/progress', icon: LineChart },
];

export const LearningSubNav: React.FC = () => {
  const { pathname } = useLocation();

  return (
    <div className="mb-6 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = tab.exact
          ? pathname === '/learning' || pathname === '/learning/workspace'
          : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            to={tab.href}
            className={cn(
              'inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors border',
              active
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-primary dark:text-primary-foreground dark:border-primary shadow-xs'
                : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-100/80 hover:text-slate-900 dark:bg-card dark:text-muted-foreground dark:border-border dark:hover:text-foreground'
            )}
          >
            <Icon className="h-4 w-4" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </div>
  );
};
