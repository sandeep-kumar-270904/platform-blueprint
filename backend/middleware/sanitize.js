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
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        newObj[key] = sanitize(obj[key]);
      }
    }
    return newObj;
  }
  return obj;
};

const sanitizeMiddleware = (req, _res, next) => {
  if (req.body) req.body = sanitize(req.body);
  if (req.query) req.query = sanitize(req.query);
  if (req.params) req.params = sanitize(req.params);
  next();
};

module.exports = sanitizeMiddleware;
