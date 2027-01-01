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

const attachConnectionListeners = () => {
  mongoose.connection.on('error', err => {
    logger.error('MongoDB connection error', { error: logger.redactSensitiveText(err?.message || 'unknown') });
  });

  mongoose.connection.on('disconnected', () => {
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

module.exports = connectDB;
