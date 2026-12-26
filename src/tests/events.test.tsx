import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Events from '@/pages/Events';

vi.mock('@/components/layout/Header', () => ({
  Header: () => <div data-testid="mock-header" />,
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'stu-1', role: 'student' }, loading: false }),
}));

const mockUpdate = vi.fn();

vi.mock('@/hooks/useEvents', () => ({
  useEvents: () => ({
    events: [
      {
        _id: 'ev-1',
        id: 'ev-1',
        title: 'Campus Systems Hackathon',
        description: '48-hour systems challenge',
        eventType: 'hackathon',
        bannerImage: null,
        tags: [],
        createdAt: new Date().toISOString(),
        registrationRequired: true,
        registrationDeadline: null,
        startDate: new Date(Date.now() + 86400000).toISOString(),
        endDate: new Date(Date.now() + 172800000).toISOString(),
        startTime: '09:00',
        endTime: '18:00',
        venue: 'Main Innovation Center',
        hostName: 'CS Society',
        isVirtual: false,
        status: 'approved',
        lifecycleStatus: 'upcoming',
        registrationCount: 25,
        capacity: 100,
      },
      {
        _id: 'ev-2',
        id: 'ev-2',
        title: 'Cloud Architecture Workshop',
        description: 'Hands-on Kubernetes lab',
        eventType: 'workshop',
        bannerImage: null,
        tags: [],
        createdAt: new Date().toISOString(),
        registrationRequired: true,
        registrationDeadline: null,
        startDate: new Date(Date.now() + 259200000).toISOString(),
        endDate: new Date(Date.now() + 259200000).toISOString(),
        startTime: '14:00',
        endTime: '16:00',
        venue: 'Online',
        hostName: 'Cloud Guild',
        isVirtual: true,
        status: 'approved',
        lifecycleStatus: 'upcoming',
        registrationCount: 15,
        capacity: 50,
      },
    ],
    thisWeekEvents: [],
    myRegistrations: new Set<string>(),
    myBookmarks: new Set<string>(),
    pagination: { total: 2, page: 1, pages: 1 },
    loading: false,
    error: null,
    status: 'ready',
    register: vi.fn(),
    cancel: vi.fn(),
    createEvent: vi.fn(),
    toggleBookmark: vi.fn(),
    refetch: mockUpdate,
  }),
}));

describe('Events Dashboard UI & Filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders live events from useEvents and updates search filter state', async () => {
    render(
      <MemoryRouter initialEntries={['/events']}>
        <Events />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Campus Systems Hackathon')).toBeTruthy();
      expect(screen.getByText('Cloud Architecture Workshop')).toBeTruthy();
    });

    const searchInput = screen.getByPlaceholderText(/search/i);
    fireEvent.change(searchInput, { target: { value: 'Cloud' } });
    expect((searchInput as HTMLInputElement).value).toBe('Cloud');
  });
});
