import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import api from '@/lib/api';

import AIAssistantPage from '@/pages/AIAssistantPage';
import { AIAssistantDrawer } from '@/components/ai/AIAssistantDrawer';
import { AICommandSection } from '@/components/dashboard/AICommandSection';
import { SafeAIText } from '@/components/ai/AIMessageRenderer';
import NotificationSettings from '@/pages/NotificationSettings';

const mockUser: any = {
  id: 'stu1',
  full_name: 'Alice Scholar',
  email: 'alice7@university.edu',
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

function renderWithProviders(ui: React.ReactElement, route = '/ai') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

describe('Phase 7 StudentHub AI Assistant & Intelligence UI', () => {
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

  it('AIAssistantPage renders conversations, permission opt-in, AI badge, and confirmed action flow', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/ai-assistant/status') {
        return {
          data: {
            providerStatus: { configured: true, provider: 'gemini', model: 'gemini-2.5-flash', keySource: 'env', dailyLimitPerUser: 40 },
            tools: [
              { id: 'topic_explainer', name: 'Topic Explainer', category: 'Learning', description: 'Break down topics' },
              { id: 'quiz_generator', name: 'Quiz Generator', category: 'Practice', description: 'Practice quizzes' },
            ],
            suggestedPrompts: ['Summarize my recent notes'],
            usage: { todayCalls: 2, dailyLimit: 40, remainingToday: 38 },
          },
        };
      }
      if (url === '/ai-assistant/conversations') {
        return {
          data: {
            conversations: [{ _id: 'c1', title: 'CS401 Exam Prep', contextModule: 'learning', allowContext: true, isArchived: false }],
          },
        };
      }
      if (url === '/ai-assistant/conversations/c1') {
        return {
          data: {
            conversation: {
              _id: 'c1',
              title: 'CS401 Exam Prep',
              contextModule: 'learning',
              allowContext: true,
              isArchived: false,
              messages: [
                { _id: 'm1', role: 'user', content: 'Make a study task' },
                {
                  _id: 'm2',
                  role: 'assistant',
                  content: 'Here is your study recommendation.',
                  isAIGenerated: true,
                  providerInfo: { model: 'gemini-2.5-flash', tokenSource: 'provider_reported' },
                  proposedActions: [
                    {
                      _id: 'act1',
                      actionType: 'create_study_task',
                      title: 'Study Dijkstra Algorithm',
                      description: 'Add 45 min task',
                      status: 'pending_confirmation',
                      payload: { title: 'Study Dijkstra Algorithm' },
                    },
                  ],
                },
              ],
            },
          },
        };
      }
      return { data: {} };
    });

    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({
      data: {
        executed: true,
        result: { title: 'Study Dijkstra Algorithm', href: '/learning/planner' },
        conversation: {
          _id: 'c1',
          title: 'CS401 Exam Prep',
          contextModule: 'learning',
          allowContext: true,
          messages: [
            { _id: 'm1', role: 'user', content: 'Make a study task' },
            {
              _id: 'm2',
              role: 'assistant',
              content: 'Here is your study recommendation.',
              isAIGenerated: true,
              proposedActions: [{ _id: 'act1', title: 'Study Dijkstra Algorithm', status: 'confirmed', resultRef: { href: '/learning/planner' } }],
            },
          ],
        },
      },
    });

    renderWithProviders(<AIAssistantPage />, '/ai');

    await waitFor(() => expect(screen.getByText('StudentHub AI Assistant')).toBeTruthy());
    expect(screen.getByText('CS401 Exam Prep')).toBeTruthy();
    expect(screen.getByText('Study Dijkstra Algorithm')).toBeTruthy();
    expect(screen.getByLabelText(/Allow context access/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Confirm & Save/i }));
    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/ai-assistant/actions/c1/act1/confirm'));
    expect(screen.getByText('Saved to StudentHub')).toBeTruthy();
  });

  it('SafeAIText renders adversarial HTML/script payloads harmlessly as plain text', () => {
    const { container } = render(
      <SafeAIText content={'Result: <script>window.__xss=1</script><img src=x onerror="alert(1)">'} />
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(/Result:/)).toBeTruthy();
  });

  it('Dashboard AICommandSection, Quick Drawer & NotificationSettings Phase 7 consent card render cleanly', async () => {
    renderWithProviders(
      <AICommandSection
        ai={{
          todayCalls: 3,
          dailyLimit: 40,
          recentConversations: [{ _id: 'c1', title: 'OS Memory Paging Q&A' }],
          suggestedPrompts: ['Explain Virtual Memory'],
          recentDocuments: [{ _id: 'd1', originalName: 'os_slides.pdf' }],
          aiGeneratedNotes: [],
        }}
      />
    );
    expect(screen.getByText('3/40 today')).toBeTruthy();
    expect(screen.getByText('OS Memory Paging Q&A')).toBeTruthy();
    expect(screen.getByText('os_slides.pdf')).toBeTruthy();

    renderWithProviders(
      <AIAssistantDrawer open={true} onOpenChange={vi.fn()} contextModule="opportunities" contextLabel="SWE Intern" />
    );
    expect(screen.getByText('StudentHub AI Quick Helper')).toBeTruthy();
    expect(screen.getByText('SWE Intern')).toBeTruthy();

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ preferences: { toggles: { phase7: { ai_study_reminders: false, ai_document_analysis: true } } } }),
    } as any);
    global.fetch = fetchMock;
    renderWithProviders(<NotificationSettings />, '/settings/notifications');
    await waitFor(() => expect(screen.getByText('AI Assistant & Smart Study Alerts')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Save Preferences/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/settings/notifications'), expect.objectContaining({ method: 'PUT' })));
    const putCall = fetchMock.mock.calls.find((c) => c[1]?.method === 'PUT');
    const sentBody = JSON.parse(putCall?.[1]?.body || '{}');
    expect(sentBody.preferences?.toggles?.phase6).toBeTruthy();
    expect(sentBody.preferences?.toggles?.phase7).toBeTruthy();
  });
});
