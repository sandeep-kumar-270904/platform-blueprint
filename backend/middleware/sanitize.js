let domPurifyInstance = null;
let sanitizeHtmlFn = null;

try {
  const createDOMPurify = require('dompurify');
  const { JSDOM } = require('jsdom');
  const window = new JSDOM('').window;
  domPurifyInstance = createDOMPurify(window);
} catch {
  try {
    sanitizeHtmlFn = require('sanitize-html');
  } catch {
    sanitizeHtmlFn = null;
  }
}

function stripDangerousMarkupFallback(value) {
  let cleaned = String(value);
  cleaned = cleaned.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  cleaned = cleaned.replace(/<\/?(?:script|iframe|object|embed|svg|style)\b[^>]*>/gi, '');
  cleaned = cleaned.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  cleaned = cleaned.replace(/\b(?:javascript|vbscript):/gi, '');
  cleaned = cleaned.replace(/<img\b[^>]*>/gi, '');
  return cleaned;
}

const sanitizeString = (value) => {
  if (domPurifyInstance) {
    return domPurifyInstance.sanitize(value);
  }
  if (sanitizeHtmlFn) {
    return sanitizeHtmlFn(value);
  }
  return stripDangerousMarkupFallback(value);
};

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const sanitize = (obj) => {
  if (typeof obj === 'string') {
    return sanitizeString(obj);
  }
  if (Array.isArray(obj)) {
    return obj.map((v) => sanitize(v));
  }
  if (obj !== null && typeof obj === 'object') {
    const newObj = {};
    for (const key in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
      // Block NoSQL operator injection ($gt, $ne, $where, etc.), dotted operators, and prototype pollution keys
      if (FORBIDDEN_OBJECT_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        continue;
      }
      newObj[key] = sanitize(obj[key]);
    }
    return newObj;
  }
  return obj;
};

const sanitizeMiddleware = (req, _res, next) => {
  if (req.body && !Buffer.isBuffer(req.body)) {
    req.body = sanitize(req.body);
  }
  if (req.query) {
    const sanitizedQuery = sanitize(req.query);
    try {
      Object.defineProperty(req, 'query', {
        value: sanitizedQuery,
        configurable: true,
        enumerable: true,
        writable: true,
      });
    } catch {
      // Fallback for mocked request objects
      req.query = sanitizedQuery;
    }
  }
  if (req.params) {
    const sanitizedParams = sanitize(req.params);
    try {
      req.params = sanitizedParams;
    } catch {
      // ignore if read-only in custom harnesses
    }
  }
  next();
};

module.exports = sanitizeMiddleware;
