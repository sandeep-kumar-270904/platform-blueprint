import { describe, it, expect, vi, afterEach } from 'vitest';
import { sanitizeUrl, safeHref, safeOpenExternal } from '@/lib/safeUrl';
import { sanitizeHtml } from '@/utils/sanitizeHtml';

describe('XSS & Self-XSS Defense-in-Depth Controls', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks javascript:, data:, vbscript:, control-char obfuscated, and protocol-relative URLs', () => {
    expect(sanitizeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeUrl('  \tj\na\rv\0ascript:alert(1)')).toBeNull();
    expect(sanitizeUrl('DATA:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeUrl('data:image/svg+xml,<svg onload=alert(1)>')).toBeNull();
    expect(sanitizeUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeUrl('//attacker.example/steal')).toBeNull();

    expect(safeHref('javascript:void(0)')).toBe('#');
    expect(safeHref('https://studenthub.edu/events?id=1')).toBe('https://studenthub.edu/events?id=1');
    expect(safeHref('/notes/123')).toBe('/notes/123');
    expect(sanitizeUrl('mailto:support@studenthub.edu', { allowMailto: true })).toBe(
      'mailto:support@studenthub.edu'
    );
    expect(sanitizeUrl('tel:+15551234567', { allowTel: true, allowRelative: false })).toBe(
      'tel:+15551234567'
    );
  });

  it('safeOpenExternal opens validated URLs with noopener,noreferrer and refuses unsafe URIs', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    expect(safeOpenExternal('javascript:alert(document.cookie)')).toBe(false);
    expect(openSpy).not.toHaveBeenCalled();

    expect(safeOpenExternal('https://example.com/resource', { allowRelative: false })).toBe(true);
    expect(openSpy).toHaveBeenCalledWith(
      'https://example.com/resource',
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('sanitizeHtml strips scripts, event handlers, javascript: links, and data: URIs', () => {
    const dirty =
      '<p>Hello</p><script>alert(1)</script><img src="data:image/svg+xml,<svg onload=alert(1)>" onerror="alert(2)"><a href="javascript:alert(3)" target="_blank">Click</a>';
    const clean = sanitizeHtml(dirty);

    expect(clean).toContain('<p>Hello</p>');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('data:image/svg+xml');
    expect(clean).toContain('rel="noopener noreferrer"');
  });
});
