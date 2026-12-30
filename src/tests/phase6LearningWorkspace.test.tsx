import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import api from '@/lib/api';

import LearningWorkspacePage from '@/pages/LearningWorkspacePage';
import SubjectsPage from '@/pages/SubjectsPage';
import SubjectDetailPage from '@/pages/SubjectDetailPage';
import WorkspaceNotesPage from '@/pages/WorkspaceNotesPage';
import WorkspaceResourcesPage from '@/pages/WorkspaceResourcesPage';
import StudyPlannerPage from '@/pages/StudyPlannerPage';
import AcademicTasksPage from '@/pages/AcademicTasksPage';
import LearningProgressPage from '@/pages/LearningProgressPage';
import NotificationSettings from '@/pages/NotificationSettings';
import { LearningCommandSection } from '@/components/dashboard/LearningCommandSection';
import { GroupSharedNotes } from '@/components/study-groups/GroupSharedNotes';

const mockUser: any = {
  id: 'stu1',
  full_name: 'Alice Scholar',
  email: 'alice6@university.edu',
  role: 'student',
};

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockUser,
    token: 'test-token',
    loading: false,
    signOut: vi.fn(),
    signIn: vi.fn(),
    signUp: vi.fn(),
    fetchUser: vi.fn(),
  }),
}));

vi.mock('@/components/notifications/NotificationBell', () => ({
  NotificationBell: () => <button type="button">NotificationsMock</button>,
}));

function renderWithProviders(ui: React.ReactElement, route = '/learning') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

describe('Phase 6 Learning Workspace & Academic Productivity UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (!window.ResizeObserver) {
      window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as any;
    }
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: (k: string) => (k === 'token' ? 'test-token' : null),
        setItem: vi.fn(),
        removeItem: vi.fn(),
      },
      configurable: true,
    });
  });

  it('LearningWorkspacePage renders Continue Learning, Subjects, Notes, and Student-Entered deadlines', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        continueLearning: {
          recentSubject: { _id: 'sub1', name: 'Distributed Systems', progressSummary: { completedTopics: 1, totalTopics: 2 } },
          recentNote: { _id: 'n1', title: 'Raft Notes', folder: 'CS410' },
          recentResource: null,
        },
        subjects: [
          {
            _id: 'sub1',
            name: 'Distributed Systems',
            code: 'CS410',
            semester: 'Sem 7',
            courseType: 'academic',
            progressSummary: { calculatedPercent: 50, completedTopics: 1, totalTopics: 2, progressSource: 'calculated', manualProgressOverride: null },
          },
        ],
        recentNotes: [{ _id: 'n1', title: 'Raft Notes', folder: 'CS410', tags: ['raft'], isPinned: true }],
        savedResources: [],
        recentResources: [],
        todayStudyTasks: [{ _id: 'st1', title: 'Read Section 5', goalTitle: 'Master Raft', priority: 'high' }],
        pendingAssignments: [{ _id: 'at1', title: 'Raft Implementation Lab', taskType: 'lab', sourceLabel: 'student_entered' }],
        upcomingStudySessions: [],
        myStudyGroups: [{ _id: 'g1', name: 'Systems Cohort' }],
      },
    });

    renderWithProviders(<LearningWorkspacePage />, '/learning');

    await waitFor(() => expect(screen.getByText('Learning Workspace')).toBeTruthy());
    expect(screen.getAllByText('Distributed Systems').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Raft Notes').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Raft Implementation Lab')).toBeTruthy();
  });

  it('SubjectsPage & SubjectDetailPage display calculated vs user-entered progress', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/subjects/sub1') {
        return {
          data: {
            subject: {
              _id: 'sub1',
              name: 'Operating Systems',
              code: 'CS301',
              courseType: 'academic',
              topics: [{ _id: 't1', title: 'Virtual Memory', chapter: 'Unit 3', status: 'in_progress', order: 1 }],
              progressSummary: { calculatedPercent: 0, manualProgressOverride: 65, progressSource: 'user_entered', completedTopics: 0, totalTopics: 1 },
            },
            notes: [],
            resources: [],
            goals: [],
            tasks: [],
            suggestedGroups: [],
          },
        };
      }
      return {
        data: {
          subjects: [
            {
              _id: 'sub1',
              name: 'Operating Systems',
              code: 'CS301',
              courseType: 'academic',
              topics: [],
              progressSummary: { calculatedPercent: 0, manualProgressOverride: 65, progressSource: 'user_entered', completedTopics: 0, totalTopics: 1 },
            },
          ],
          semesters: ['Sem 5'],
        },
      };
    });

    renderWithProviders(<SubjectsPage />, '/learning/subjects');
    await waitFor(() => expect(screen.getByText('Operating Systems')).toBeTruthy());
    expect(screen.getByText('User-entered progress')).toBeTruthy();

    renderWithProviders(
      <Routes>
        <Route path="/learning/subjects/:id" element={<SubjectDetailPage />} />
      </Routes>,
      '/learning/subjects/sub1'
    );
    await waitFor(() => expect(screen.getByText('Virtual Memory')).toBeTruthy());
    expect(screen.getByText('Source: User-entered override')).toBeTruthy();
  });

  it('WorkspaceNotesPage renders private notes library with revision state & Study Group sharing controls', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/workspace-notes') {
        return {
          data: {
            notes: [
              {
                _id: 'n1',
                ownerId: 'stu1',
                title: 'Graph Algorithms Summary',
                content: '<h2>Dijkstra</h2><p>Shortest paths</p>',
                plainText: 'Dijkstra Shortest paths',
                folder: 'Algorithms',
                tags: ['graphs'],
                revision: 3,
                sharedWithGroups: [],
                attachments: [],
              },
            ],
            taxonomy: { folders: ['Algorithms'], collections: [], tags: ['graphs'] },
          },
        };
      }
      if (url === '/workspace-notes/n1') {
        return {
          data: {
            note: {
              _id: 'n1',
              ownerId: 'stu1',
              title: 'Graph Algorithms Summary',
              content: '<h2>Dijkstra</h2><p>Shortest paths</p>',
              plainText: 'Dijkstra Shortest paths',
              folder: 'Algorithms',
              tags: ['graphs'],
              revision: 3,
              sharedWithGroups: [],
              attachments: [],
            },
          },
        };
      }
      if (url === '/study-groups/dashboard/summary') {
        return { data: [{ _id: 'g1', name: 'DSA Group', category: 'Algorithms' }] };
      }
      return { data: { subjects: [], semesters: [] } };
    });

    renderWithProviders(<WorkspaceNotesPage />, '/learning/notes');
    await waitFor(() => expect(screen.getByDisplayValue('Graph Algorithms Summary')).toBeTruthy());
    expect(screen.getByText(/Saved · rev 3/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Share/i })).toBeTruthy();
  });

  it('WorkspaceResourcesPage, StudyPlannerPage, AcademicTasksPage & LearningProgressPage render honest workspace data', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/workspace-resources') {
        return {
          data: {
            resources: [{ _id: 'r1', title: 'MIT OCW Notes', resourceType: 'pdf', collectionName: 'Lectures', url: 'https://ocw.mit.edu', tags: ['os'], viewCount: 2 }],
            collections: ['Lectures'],
          },
        };
      }
      if (url === '/workspace-resources/catalog') {
        return { data: { youtubeResources: [], communityResources: [] } };
      }
      if (url === '/study-planner') {
        return {
          data: {
            goals: [{ _id: 'g1', title: 'Finish OS Lab', planPeriod: 'weekly', status: 'active', tasks: [{ _id: 't1', title: 'Implement Paging', status: 'pending' }], progressSummary: { totalTasks: 1, completedTasks: 0, calculatedPercent: 0 } }],
            tasks: [{ _id: 't1', title: 'Implement Paging', goalTitle: 'Finish OS Lab' }],
          },
        };
      }
      if (url === '/academic-tasks') {
        return {
          data: {
            tasks: [{ _id: 'at1', title: 'Database Midterm Prep', taskType: 'exam', priority: 'high', status: 'todo', sourceLabel: 'student_entered', subtasks: [] }],
          },
        };
      }
      if (url === '/learning-workspace/progress') {
        return {
          data: {
            calculatedProgress: { subjectsCount: 1, totalTopics: 4, completedTopics: 2, totalStudyTasks: 2, completedStudyTasks: 1, totalAcademicTasks: 1, completedAcademicTasks: 0 },
            autoRecordedActivity: { autoRecordedStudyMinutes: 30, resourcesSavedCount: 1, totalResourceViews: 2 },
            userEnteredProgress: { userLoggedStudyMinutes: 45, userLoggedSessionCount: 1, manualOverrideSubjectsCount: 0 },
            subjectBreakdown: [{ subjectId: 'sub1', name: 'DBMS', code: 'CS304', totalTopics: 4, completedTopics: 2, calculatedPercent: 50, manualProgressOverride: null }],
            sessionHistory: [{ _id: 's1', title: 'Normalization Practice', durationMinutes: 45, startedAt: new Date().toISOString(), recordSource: 'user_entered' }],
          },
        };
      }
      return { data: { subjects: [], semesters: [] } };
    });

    renderWithProviders(<WorkspaceResourcesPage />, '/learning/resources');
    await waitFor(() => expect(screen.getByText('MIT OCW Notes')).toBeTruthy());

    renderWithProviders(<StudyPlannerPage />, '/learning/planner');
    await waitFor(() => expect(screen.getAllByText('Finish OS Lab').length).toBeGreaterThanOrEqual(1));
    expect(screen.getByText('Study Session Timer')).toBeTruthy();

    renderWithProviders(<AcademicTasksPage />, '/learning/tasks');
    await waitFor(() => expect(screen.getByText('Database Midterm Prep')).toBeTruthy());
    expect(screen.getByText('Student-Entered')).toBeTruthy();

    renderWithProviders(<LearningProgressPage />, '/learning/progress');
    await waitFor(() => expect(screen.getByText('Calculated Progress')).toBeTruthy());
    expect(screen.getByText('Auto-Recorded Activity')).toBeTruthy();
    expect(screen.getByText('User-Entered Progress')).toBeTruthy();
  });

  it('Dashboard LearningCommandSection, StudyGroup GroupSharedNotes & NotificationSettings Phase 6 card render cleanly', async () => {
    renderWithProviders(
      <LearningCommandSection
        learning={{
          subjects: [{ _id: 's1', name: 'Algorithms', progressSummary: { calculatedPercent: 75, manualProgressOverride: null } }],
          recentNotes: [{ _id: 'n1', title: 'DP Tricks', folder: 'Prep' }],
          pendingAssignments: [{ _id: 'a1', title: 'Lab 2', taskType: 'lab' }],
          todayStudyTasks: [],
          savedResources: [],
        }}
      />
    );
    expect(screen.getByText('Learning Workspace & Study Hub')).toBeTruthy();
    expect(screen.getByText('Algorithms')).toBeTruthy();

    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        notes: [
          {
            _id: 'sn1',
            title: 'Shared Recursion Summary',
            content: '<p>Master Theorem</p><script>alert(1)</script>',
            plainText: 'Master Theorem',
            ownerId: { full_name: 'Bob Partner' },
            isSharedCopy: true,
          },
        ],
      },
    });
    renderWithProviders(<GroupSharedNotes groupId="g1" />);
    await waitFor(() => expect(screen.getByText('Shared Recursion Summary')).toBeTruthy());

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ preferences: { toggles: { phase6: { academic_deadlines: true } } } }),
    } as any);
    renderWithProviders(<NotificationSettings />, '/settings/notifications');
    await waitFor(() => expect(screen.getByText('Learning Workspace & Academic Productivity')).toBeTruthy());
  });
});
