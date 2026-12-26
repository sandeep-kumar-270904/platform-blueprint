import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { sanitizeHtml } from '@/utils/sanitizeHtml';
import { AlumniKnowledgePage } from '@/pages/AlumniKnowledgePage';

vi.mock('@/components/layout/Header', () => ({
  Header: () => <div data-testid="header-mock" />,
}));

describe('Phase 4 Frontend XSS Protections', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    const storageMock = {
      getItem: () => 'test-token',
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
    };
    vi.stubGlobal('localStorage', storageMock);
    Object.defineProperty(window, 'localStorage', { value: storageMock, configurable: true });
  });

  it('PH1-SEC-05: sanitizeHtml strips scripts, event handlers, and javascript: URIs while keeping safe markup', () => {
    const dirty =
      '<p>Hello <strong>Alumni</strong></p>' +
      '<script>window.__xss = true;</script>' +
      '<img src="https://example.com/a.png" onerror="alert(1)" />' +
      '<a href="javascript:alert(2)" target="_blank">Bad Link</a>' +
      '<a href="https://studenthub.edu" target="_blank">Good Link</a>' +
      '<iframe src="https://evil.example"></iframe>';

    const clean = sanitizeHtml(dirty);
    expect(clean).toContain('<p>Hello <strong>Alumni</strong></p>');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('<iframe');
    expect(clean).toContain('href="https://studenthub.edu"');
    expect(clean).toContain('rel="noopener noreferrer"');
  });

  it('PH1-SEC-05: AlumniKnowledgePage renders sanitized post HTML without executable handlers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            _id: 'post-1',
            content: '<p>Study DSA daily</p><img src="x" onerror="window.__pwned=1"><script>window.__pwned=2</script>',
            createdAt: '2026-01-01T00:00:00.000Z',
            like_count: 3,
            comment_count: 1,
            user_id: { full_name: 'Alice Alumni', avatar_url: '' },
          },
        ],
      } as unknown as Response)
    );

    const { container } = render(
      <MemoryRouter>
        <AlumniKnowledgePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Alice Alumni')).toBeTruthy();
      expect(screen.getByText('Study DSA daily')).toBeTruthy();
    });

    expect(container.innerHTML).toContain('Study DSA daily');
    expect(container.innerHTML).not.toContain('<script');
    expect(container.innerHTML).not.toContain('onerror');
  });
});
