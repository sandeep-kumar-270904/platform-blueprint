import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import api from '@/lib/api';

import OpportunitiesHub from '@/pages/OpportunitiesHub';
import OpportunityDetail from '@/pages/OpportunityDetail';
import CareerApplicationsPage from '@/pages/CareerApplicationsPage';
import CareerProfilePage from '@/pages/CareerProfilePage';
import PlacementDrivesPage from '@/pages/PlacementDrivesPage';
import CareerPreparationPage from '@/pages/CareerPreparationPage';
import InterviewExperiencesPage from '@/pages/InterviewExperiencesPage';
import NotificationSettings from '@/pages/NotificationSettings';
import { CareerCommandSection } from '@/components/dashboard/CareerCommandSection';

const mockUser: any = {
  id: 'stu1',
  full_name: 'Asha Student',
  email: 'asha@university.edu',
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

function renderWithProviders(ui: React.ReactElement, route = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

describe('Phase 5 Opportunities, Placements & Career UI Ecosystem', () => {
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

  it('OpportunitiesHub renders main career navigation tabs and verified opportunity listings', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        opportunities: [
          {
            _id: 'opp1',
            title: 'Software Engineer Intern',
            company: { name: 'Acme Systems', verified: true },
            location: 'Bengaluru',
            workMode: 'hybrid',
            jobType: 'internship',
            skills: ['TypeScript', 'React'],
            verification: { level: 'verified_organization' },
            eligibility: { state: 'appears_eligible', label: 'Appears Eligible', reasons: ['Matches 2 listed skills'] },
            createdAt: new Date().toISOString(),
            applicationDeadline: new Date(Date.now() + 86400000).toISOString(),
          },
        ],
        total: 1,
        totalPages: 1,
      },
    } as any);

    renderWithProviders(<OpportunitiesHub />, '/opportunities');

    await waitFor(() => {
      expect(screen.getByText('Software Engineer Intern')).toBeTruthy();
    });
    expect(screen.getByText('Discover')).toBeTruthy();
    expect(screen.getByText('Campus Placements')).toBeTruthy();
    expect(screen.getByText('My Applications')).toBeTruthy();
    expect(screen.getByText('Preparation')).toBeTruthy();
    expect(screen.getByText('Appears Eligible')).toBeTruthy();
  });

  it('OpportunityDetail renders eligibility breakdown and application workflow controls', async () => {
    vi.spyOn(api, 'get').mockImplementation((url: string) => {
      if (url.startsWith('/opportunities/opp1')) {
        return Promise.resolve({
          data: {
            opportunity: {
              _id: 'opp1',
              title: 'Backend Developer Intern',
              company: { name: 'CloudScale' },
              location: 'Remote',
              workMode: 'remote',
              jobType: 'internship',
              description: 'Build reliable APIs.',
              requiredSkills: ['Node.js'],
              preferredSkills: ['Docker'],
              selectionProcess: ['Online Coding', 'Technical Interview'],
              applyMode: 'in-app',
              status: 'published',
              verification: { level: 'official_source_linked', officialSourceUrl: 'https://cloudscale.example' },
              questions: [],
            },
            eligibility: {
              state: 'possibly_eligible',
              label: 'Possibly Eligible',
              matchingSkills: ['Node.js'],
              missingSkills: [],
              missingProfileFields: ['cgpa'],
              criteriaBreakdown: [{ criterion: 'Minimum CGPA', status: 'unknown', detail: 'Requires >= 7.5' }],
            },
            isSaved: false,
            similarOpportunities: [],
          },
        } as any);
      }
      return Promise.resolve({ data: { files: [] } } as any);
    });

    renderWithProviders(
      <Routes>
        <Route path="/opportunities/:id" element={<OpportunityDetail />} />
      </Routes>,
      '/opportunities/opp1'
    );

    await waitFor(() => {
      expect(screen.getByText('Backend Developer Intern')).toBeTruthy();
    });
    expect(screen.getByText('Apply via StudentHub')).toBeTruthy();
    expect(screen.getByText('Possibly Eligible')).toBeTruthy();
    expect(screen.getByText(/Missing profile fields: cgpa/i)).toBeTruthy();
  });

  it('CareerProfilePage renders completion checklist without fake percentage and private resume versions', async () => {
    vi.spyOn(api, 'get').mockImplementation((url: string) => {
      if (url === '/career-profile/me') {
        return Promise.resolve({
          data: {
            profile: { headline: 'CS Undergrad', skills: ['React'], visibility: 'private', recruiterAccess: {} },
            completion: {
              completedCount: 3,
              totalChecks: 7,
              checks: [
                { key: 'skills', label: 'Skills & technical stack', completed: true },
                { key: 'resume', label: 'Resume available (uploaded file or builder version)', completed: false },
              ],
            },
          },
        } as any);
      }
      if (url === '/resumes/files') {
        return Promise.resolve({
          data: {
            files: [
              { _id: 'f1', versionLabel: 'Full Stack Developer', originalName: 'cv.pdf', size: 20480, isPreferred: true },
            ],
          },
        } as any);
      }
      return Promise.resolve({ data: {} } as any);
    });

    renderWithProviders(<CareerProfilePage />, '/career/profile');

    await waitFor(() => {
      expect(screen.getByText('Profile Checklist (3 of 7)')).toBeTruthy();
    });
    expect(screen.getByText('Full Stack Developer')).toBeTruthy();
  });

  it('CareerApplicationsPage, PlacementDrivesPage, CareerPreparationPage, and InterviewExperiencesPage render cleanly', async () => {
    vi.spyOn(api, 'get').mockImplementation((url: string) => {
      if (url === '/applications') {
        return Promise.resolve({
          data: {
            applications: [
              {
                _id: 'a1',
                manualRole: 'SWE Intern',
                manualCompany: 'Stripe',
                status: 'interview',
                applicationSource: 'external',
                updatedAt: new Date().toISOString(),
                statusHistory: [{ note: 'Applied externally', status: 'applied', changedAt: new Date().toISOString() }],
              },
            ],
          },
        } as any);
      }
      if (url === '/placement-drives') {
        return Promise.resolve({
          data: {
            drives: [
              {
                _id: 'd1',
                company: 'DataCore',
                role: 'Graduate Analyst',
                location: 'On Campus',
                status: 'open',
                description: 'Structured placement drive.',
                applicationDeadline: new Date(Date.now() + 86400000).toISOString(),
                rounds: [{ roundNumber: 1, name: 'Test', stageType: 'aptitude_test', status: 'active' }],
              },
            ],
          },
        } as any);
      }
      if (url === '/preparation-plans/categories') {
        return Promise.resolve({ data: { categories: ['DSA', 'SQL and DBMS'], integrations: { resources: [], studyGroups: [], communities: [], classrooms: [] } } } as any);
      }
      if (url === '/preparation-plans') {
        return Promise.resolve({
          data: { plans: [{ _id: 'p1', title: 'SQL Practice', category: 'SQL and DBMS', tasks: [{ _id: 't1', title: 'Joins drill', completed: false }] }] },
        } as any);
      }
      if (url === '/interview-experiences') {
        return Promise.resolve({
          data: {
            experiences: [
              {
                _id: 'e1',
                companyName: 'Acme Systems',
                role: 'Intern',
                recruitmentType: 'internship',
                title: 'System Design + DSA',
                outcome: 'Offered',
                isAnonymous: true,
                topicsCovered: ['Caching'],
                questionsAsked: ['Design LRU Cache'],
              },
            ],
          },
        } as any);
      }
      return Promise.resolve({ data: {} } as any);
    });

    const r1 = renderWithProviders(<CareerApplicationsPage />, '/opportunities/applications');
    await waitFor(() => expect(screen.getByText('SWE Intern')).toBeTruthy());
    r1.unmount();

    const r2 = renderWithProviders(<PlacementDrivesPage />, '/placement/drives');
    await waitFor(() => expect(screen.getByText('DataCore — Graduate Analyst')).toBeTruthy());
    r2.unmount();

    const r3 = renderWithProviders(<CareerPreparationPage />, '/career/preparation');
    await waitFor(() => expect(screen.getByText('SQL Practice')).toBeTruthy());
    r3.unmount();

    renderWithProviders(<InterviewExperiencesPage />, '/career/interview-experiences');
    await waitFor(() => expect(screen.getByText('User-Submitted Experience')).toBeTruthy());
    expect(screen.getByText(/Anonymous Contributor/)).toBeTruthy();
  });

  it('NotificationSettings renders Phase 5 career notification toggles and CareerCommandSection renders dashboard widgets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ preferences: { toggles: { phase5: { interview_reminder: true } } } }),
      })
    );

    const sView = renderWithProviders(<NotificationSettings />, '/settings/notifications');
    await waitFor(() => {
      expect(screen.getByText('Opportunities, Placements & Career Alerts')).toBeTruthy();
    });
    const toggle = screen.getByLabelText('Interview Reminders (24h)');
    expect(toggle).toBeTruthy();
    fireEvent.click(toggle);
    sView.unmount();

    renderWithProviders(
      <CareerCommandSection
        career={{
          recommendedOpportunities: [
            { _id: 'o1', title: 'Frontend Intern', company: { name: 'Pixel Studio' }, location: 'Remote', eligibility: { state: 'appears_eligible', label: 'Appears Eligible' } },
          ],
          applicationsSummary: { activeCount: 2, totalCount: 3, stageCounts: {}, upcomingAssessments: [], upcomingInterviews: [], recentUpdates: [] },
          placementDrives: [],
          profileCompletion: { missingItems: ['Projects / Experience'], hasResume: true, resumesCount: 1, skillsCount: 4, projectsCount: 0, visibility: 'private' },
          preparationProgress: { activePlansCount: 1, totalTasks: 4, completedTasks: 2, recentPlans: [] },
          alumniMentorship: { suggestions: [], pendingRequestsCount: 1, acceptedConnectionsCount: 2 },
          careerReminders: [],
        }}
      />
    );
    expect(screen.getByText('Frontend Intern')).toBeTruthy();
    expect(screen.getByText('2 of 4 checklist items completed')).toBeTruthy();
    expect(screen.getByText(/Missing: Projects \/ Experience/i)).toBeTruthy();
  });
});
