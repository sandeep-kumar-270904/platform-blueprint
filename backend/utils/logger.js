const fs = require('fs');
const path = require('path');
const winston = require('winston');

const { combine, timestamp, printf, errors, json } = winston.format;

function redactSensitiveText(input) {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
    .replace(/(mongodb(?:\+srv)?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1[REDACTED]:[REDACTED]@')
    .replace(/\bAIza[0-9A-Za-z_-]{32,}\b/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/\b(?:sk|rk|pk)_(?:live|test)_[0-9A-Za-z]{16,}\b/g, '[REDACTED_STRIPE_KEY]')
    .replace(/([A-Za-z0-9._%+-])([A-Za-z0-9._%+-]*)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***@$3');
}

const logsDir = path.join(__dirname, '..', 'logs');
try {
  fs.mkdirSync(logsDir, { recursive: true });
} catch {
  // Read-only filesystems fall back to Console stdout/stderr transport cleanly
}

// Standard console format for dev
const consoleFormat = combine(
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ level, message, timestamp, stack, ...meta }) => {
    let msg = `${timestamp} [${level.toUpperCase()}]: ${message}`;
    if (Object.keys(meta).length) {
      msg += ` ${JSON.stringify(meta)}`;
    }
    if (stack) {
      msg += `\n${stack}`;
    }
    return msg;
  })
);

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(
    timestamp(),
    errors({ stack: true }),
    json()
  ),
  defaultMeta: { service: 'student-hub-backend' },
  transports: [
    new winston.transports.File({ filename: path.join(logsDir, 'error.log'), level: 'error' }),
    new winston.transports.File({ filename: path.join(logsDir, 'combined.log') })
  ]
});

// Emit structured JSON logs to stdout in production for PaaS log drains (Render/Railway),
// and readable formatted logs in non-production environments.
if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
  logger.add(new winston.transports.Console({
    format: combine(timestamp(), errors({ stack: true }), json())
  }));
} else {
  logger.add(new winston.transports.Console({
    format: consoleFormat
  }));
}

logger.redactSensitiveText = redactSensitiveText;
module.exports = logger;
