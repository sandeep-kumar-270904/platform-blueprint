const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const attachConnectionListeners = () => {
  mongoose.connection.on('error', err => {
    console.error('MongoDB connection error:', err);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected. Attempting to reconnect...');
  });
};

const connectDB = async () => {
  try {
    let mongoUri = process.env.MONGO_URI;

    if (mongoUri) {
      const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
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
        if (!allowLocalDevFallback) {
          console.error(`Failed to connect to MongoDB (${err.message}).`);
          process.exit(1);
        }
        console.warn(`Primary MongoDB unavailable (${err.message}). Starting persistent local dev MongoDB...`);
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
    console.error(`Error connecting to MongoDB: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
