const express = require('express');
const rateLimit = require('express-rate-limit');
const logger = require('../utils/logger');
const { recordClientError } = require('../middleware/requestContext');

const router = express.Router();

const clientErrorLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many client error reports' },
});

// POST /api/monitoring/client-error
// Accepts strictly sanitized, non-PII browser crash telemetry from ErrorBoundary.
router.post('/client-error', clientErrorLimiter, (req, res) => {
  const route = typeof req.body?.route === 'string' ? req.body.route : '/';
  const name = typeof req.body?.name === 'string' ? req.body.name : 'Error';
  const message = typeof req.body?.message === 'string' ? req.body.message : 'Unexpected client exception';
  const componentHint = typeof req.body?.componentHint === 'string' ? req.body.componentHint : null;

  const safeMessage = logger.redactSensitiveText(message).slice(0, 200);
  const safeRoute = String(route).split('?')[0].slice(0, 120);

  recordClientError({
    route: safeRoute,
    name: String(name).slice(0, 60),
    message: safeMessage,
    componentHint,
  });

  logger.warn('Frontend client exception reported', {
    requestId: req.id,
    route: safeRoute,
    name: String(name).slice(0, 60),
    message: safeMessage,
  });

  res.status(202).json({ accepted: true, requestId: req.id || null });
});

module.exports = router;
