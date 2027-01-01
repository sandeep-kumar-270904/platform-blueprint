const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const logger = require('./utils/logger');

const envFile = process.env.NODE_ENV === 'production' ? '.env.production' :
                process.env.NODE_ENV === 'staging' ? '.env.staging' : '.env';
const envPath = path.resolve(__dirname, envFile);
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, quiet: true });
}

const SLOW_QUERY_THRESHOLD_MS = Number(process.env.DB_SLOW_QUERY_MS) || 250;
const MAX_SLOW_QUERY_SAMPLES = 20;

const dbTelemetry = {
  maxPoolSize: 100,
  connectionErrors: 0,
  disconnectEvents: 0,
  slowQueries: [],
  slowQueryMonitorInstalled: false,
};

function recordSlowQuery(collectionName, operation, durationMs) {
  dbTelemetry.slowQueries.unshift({
    collection: String(collectionName || 'unknown'),
    operation: String(operation || 'query'),
    durationMs: Number(durationMs.toFixed(1)),
    recordedAt: new Date().toISOString(),
  });
  if (dbTelemetry.slowQueries.length > MAX_SLOW_QUERY_SAMPLES) {
    dbTelemetry.slowQueries.length = MAX_SLOW_QUERY_SAMPLES;
  }
  logger.warn('[DB Slow Query]', { collection: collectionName, operation, durationMs: Number(durationMs.toFixed(1)) });
}

function installSlowQueryMonitor() {
  if (dbTelemetry.slowQueryMonitorInstalled) return;
  dbTelemetry.slowQueryMonitorInstalled = true;
  mongoose.plugin((schema) => {
    for (const op of ['find', 'findOne', 'countDocuments', 'aggregate']) {
      schema.pre(op, function () {
        this._shQueryStartMs = performance.now();
      });
      schema.post(op, function () {
        if (this._shQueryStartMs !== undefined) {
          const elapsed = performance.now() - this._shQueryStartMs;
          if (elapsed >= SLOW_QUERY_THRESHOLD_MS) {
            const col = this.mongooseCollection?.collectionName || this.model?.collection?.name || 'unknown';
            recordSlowQuery(col, op, elapsed);
          }
        }
      });
    }
  });
}

function getDatabaseTelemetry() {
  return {
    readyState: mongoose.connection.readyState,
    maxPoolSize: dbTelemetry.maxPoolSize,
    connectionErrors: dbTelemetry.connectionErrors,
    disconnectEvents: dbTelemetry.disconnectEvents,
    slowQueryThresholdMs: SLOW_QUERY_THRESHOLD_MS,
    recentSlowQueries: dbTelemetry.slowQueries.slice(0, 10),
  };
}

const attachConnectionListeners = () => {
  mongoose.connection.on('error', err => {
    dbTelemetry.connectionErrors += 1;
    logger.error('MongoDB connection error', { error: logger.redactSensitiveText(err?.message || 'unknown') });
  });

  mongoose.connection.on('disconnected', () => {
    dbTelemetry.disconnectEvents += 1;
    logger.warn('MongoDB disconnected. Attempting to reconnect...');
  });
};

const isPlaceholderMongoUri = (uri) => {
  if (!uri || typeof uri !== 'string') return true;
  const trimmed = uri.trim();
  if (!trimmed) return true;
  return /<[^>]+>|replace_with_/i.test(trimmed);
};

const connectDB = async () => {
  installSlowQueryMonitor();
  try {
    let mongoUri = process.env.MONGO_URI;
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';

    if (isProd && isPlaceholderMongoUri(mongoUri)) {
      console.error('MONGO_URI is missing or contains placeholder values in deployed environment.');
      process.exit(1);
    }

    if (mongoUri && !isPlaceholderMongoUri(mongoUri)) {
      const allowLocalDevFallback = !isProd && process.env.ALLOW_LOCAL_DEV_DB !== 'false';
      try {
        console.log('Attempting to connect to MongoDB...');
        const conn = await mongoose.connect(mongoUri, {
          family: 4,
          serverSelectionTimeoutMS: allowLocalDevFallback ? 2500 : 5000,
          socketTimeoutMS: 45000,
          maxPoolSize: 100 // Connection pooling
        });
        console.log(`MongoDB Connected: ${conn.connection.host}`);
        attachConnectionListeners();
        return;
      } catch (err) {
        const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
        const allowLocalDevFallback = !isProd && process.env.ALLOW_LOCAL_DEV_DB !== 'false';
        const safeErr = logger.redactSensitiveText(err?.message || 'connection failed');
        if (!allowLocalDevFallback) {
          logger.error(`Failed to connect to MongoDB (${safeErr}).`);
          process.exit(1);
        }
        logger.warn(`Primary MongoDB unavailable (${safeErr}). Starting persistent local dev MongoDB...`);
      }
    } else if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
      console.error('MONGO_URI is required in deployed environments.');
      process.exit(1);
    }

    const dbPath = path.join(__dirname, '.local-mongodb');
    fs.mkdirSync(dbPath, { recursive: true });
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const mongoServer = await MongoMemoryServer.create({
      instance: {
        dbPath,
        storageEngine: 'wiredTiger',
      },
    });
    const localUri = mongoServer.getUri();
    const conn = await mongoose.connect(localUri, {
      family: 4,
      socketTimeoutMS: 45000,
      maxPoolSize: 50,
    });
    console.log(`MongoDB (Persistent Local Dev) Connected: ${conn.connection.host} (${dbPath})`);
    attachConnectionListeners();
  } catch (error) {
    logger.error(`Error connecting to MongoDB: ${logger.redactSensitiveText(error?.message || 'unknown')}`);
    process.exit(1);
  }
};

connectDB.getDatabaseTelemetry = getDatabaseTelemetry;
connectDB.installSlowQueryMonitor = installSlowQueryMonitor;
module.exports = connectDB;
