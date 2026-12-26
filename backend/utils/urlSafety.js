const dns = require('dns').promises;
const net = require('net');
const axios = require('axios');

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data'
]);

function isPrivateOrReservedIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 ("this" network)
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24 IETF protocol
  if (a === 192 && b === 0 && parts[2] === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && parts[2] === 100) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // 203.0.113.0/24 TEST-NET-3
  if (a >= 224) return true; // multicast & reserved 224.0.0.0/4+
  return false;
}

function isPrivateOrReservedIp(ip) {
  if (!ip || typeof ip !== 'string') return true;
  const clean = ip.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();

  if (net.isIPv4(clean)) {
    return isPrivateOrReservedIPv4(clean);
  }
  if (!net.isIPv6(clean)) {
    return true;
  }

  if (clean === '::' || clean === '::1') return true;
  // IPv4-mapped IPv6 addresses ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIPv4(mapped);
    }
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrReservedIPv4(ipv4);
      }
    }
    return true;
  }

  // Unique local fc00::/7, Link-local fe80::/10, Multicast ff00::/8
  if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
  if (clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
    return true;
  }
  if (clean.startsWith('ff')) return true;
  return false;
}

async function validatePublicHttpUrl(rawUrl, options = {}) {
  const { lookupFn = (hostname) => dns.lookup(hostname, { all: true }) } = options;

  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS protocols are permitted');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not permitted');
  }

  const hostname = (parsed.hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal') || hostname.endsWith('.localhost')) {
    throw new Error('Blocked internal or reserved hostname');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Blocked private or reserved IP address');
    }
    return parsed;
  }

  let resolved;
  try {
    resolved = await lookupFn(hostname);
  } catch {
    throw new Error('Failed to resolve hostname');
  }

  const records = Array.isArray(resolved) ? resolved : [resolved];
  if (records.length === 0) {
    throw new Error('Failed to resolve hostname');
  }
  for (const rec of records) {
    const addr = rec && typeof rec === 'object' ? rec.address : rec;
    if (isPrivateOrReservedIp(addr)) {
      throw new Error('Hostname resolves to a private or reserved IP address');
    }
  }

  return parsed;
}

async function safeFetchExternalHtml(rawUrl, options = {}) {
  const parsed = await validatePublicHttpUrl(rawUrl, options);
  const response = await axios.get(parsed.toString(), {
    headers: { 'User-Agent': 'StudentHub-LinkPreview/1.0' },
    timeout: 5000,
    maxRedirects: 0,
    maxContentLength: 2 * 1024 * 1024,
    maxBodyLength: 2 * 1024 * 1024,
    validateStatus: (status) => status >= 200 && status < 300
  });

  const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
  if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    throw new Error('Target URL did not return HTML content');
  }

  return response;
}

module.exports = {
  isPrivateOrReservedIp,
  validatePublicHttpUrl,
  safeFetchExternalHtml
};
