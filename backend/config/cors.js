const LOCAL_ALLOWED_ORIGINS = [
  'http://localhost:8080',
  'http://localhost:8081',
  'http://localhost:5173',
  'http://127.0.0.1:8080',
  'http://127.0.0.1:5173'
];

function getConfiguredFrontendOrigin() {
  const raw = process.env.FRONTEND_URL;
  return raw ? raw.trim().replace(/\/$/, '') : null;
}

function isOriginAllowed(origin) {
  // Allow same-origin / non-browser requests when no Origin header is sent
  if (!origin) return true;

  const cleanOrigin = origin.replace(/\/$/, '');
  const configuredOrigin = getConfiguredFrontendOrigin();

  if (configuredOrigin && cleanOrigin === configuredOrigin) {
    return true;
  }

  if (process.env.NODE_ENV !== 'production') {
    if (LOCAL_ALLOWED_ORIGINS.includes(cleanOrigin)) {
      return true;
    }
    if (/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/.test(cleanOrigin)) {
      return true;
    }
  }

  return false;
}

const corsOriginValidator = (origin, callback) => {
  if (isOriginAllowed(origin)) {
    return callback(null, true);
  }
  return callback(new Error('Not allowed by CORS'));
};

module.exports = {
  isOriginAllowed,
  corsOriginValidator
};
