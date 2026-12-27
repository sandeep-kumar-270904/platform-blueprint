const DANGEROUS_PROTOCOL_RE = /^(javascript|data|vbscript):/i;
const SAFE_HTTP_RE = /^https?:/i;
const SAFE_MAILTO_RE = /^mailto:[^\s<>]+@[^\s<>]+\.[^\s<>]+$/i;
const SAFE_TEL_RE = /^tel:[+0-9()\s-]+$/i;

export interface SafeUrlOptions {
  allowMailto?: boolean;
  allowTel?: boolean;
  allowRelative?: boolean;
}

/**
 * Normalizes a URL string by removing ASCII control characters and whitespace
 * before protocol inspection to prevent control-character scheme bypasses.
 */
function stripControlChars(input: string): string {
  return Array.from(input.trim())
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code > 31 && code !== 127 && !/\s/.test(ch);
    })
    .join('');
}

/**
 * Validates user- or API-supplied URLs and blocks javascript:, data:, and vbscript: URIs.
 * Returns a trimmed safe URL string or null if unsafe/invalid.
 */
export function sanitizeUrl(
  rawUrl?: string | null,
  options: SafeUrlOptions = {}
): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const normalized = stripControlChars(trimmed);
  if (!normalized || DANGEROUS_PROTOCOL_RE.test(normalized)) {
    return null;
  }

  const { allowMailto = false, allowTel = false, allowRelative = true } = options;

  if (allowRelative && ((normalized.startsWith('/') && !normalized.startsWith('//')) || normalized.startsWith('#'))) {
    return trimmed;
  }

  if (allowMailto && SAFE_MAILTO_RE.test(normalized)) {
    return normalized;
  }

  if (allowTel && SAFE_TEL_RE.test(normalized)) {
    return normalized;
  }

  if (SAFE_HTTP_RE.test(normalized)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Returns a safe href attribute value, falling back to '#' when unsafe or missing.
 */
export function safeHref(
  rawUrl?: string | null,
  options: SafeUrlOptions = { allowRelative: true, allowMailto: true }
): string {
  return sanitizeUrl(rawUrl, { allowRelative: true, ...options }) || '#';
}

/**
 * Validates a URL and opens it safely in a new tab with noopener,noreferrer.
 */
export function safeOpenExternal(
  rawUrl?: string | null,
  options: SafeUrlOptions = { allowRelative: true }
): boolean {
  const safe = sanitizeUrl(rawUrl, options);
  if (!safe) return false;
  window.open(safe, '_blank', 'noopener,noreferrer');
  return true;
}
