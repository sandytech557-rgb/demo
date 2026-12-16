import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordDbConnectionFailure } from './utils/metrics.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let memoryServer = null;
let listenersAttached = false;

function attachDbListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('error', (err) => {
    recordDbConnectionFailure();
    console.error('[DB] Connection error:', err?.message || 'unknown');
  });
  mongoose.connection.on('disconnected', () => {
    globalThis.__hacksphereDbPromise = null;
    console.warn('[DB] MongoDB disconnected. Will reconnect on next request/retry.');
  });
  mongoose.connection.on('reconnected', () => {
    console.log('[DB] MongoDB connection re-established.');
  });
}

function maskMongoUri(uri) {
  return uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
}

export function isServerlessEnv() {
  return Boolean(
    process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.NETLIFY ||
      process.env.SERVERLESS === 'true'
  );
}

export function isMongoThrottledError(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  const code = err.code;
  return (
    code === 16500 ||
    code === 429 ||
    msg.includes('too many requests') ||
    msg.includes('throttl') ||
    msg.includes('maxtimems') ||
    msg.includes('timed out') ||
    msg.includes('server selection') ||
    msg.includes('pool cleared')
  );
}

export function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve(mongoose.connection);
  }

  if (globalThis.__hacksphereDbPromise) {
    return globalThis.__hacksphereDbPromise;
  }

  const serverless = isServerlessEnv();
  const poolOpts = {
    maxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE) || (serverless ? 5 : 50),
    minPoolSize: Number(process.env.MONGO_MIN_POOL_SIZE) || (serverless ? 0 : 10),
    maxIdleTimeMS: serverless ? 15000 : 30000,
    socketTimeoutMS: 45000,
    serverSelectionTimeoutMS: 10000,
  };

  const mongoUri = (process.env.MONGODB_URI || process.env.MONGO_URI || '').trim();
  const allowLocalFallback = process.env.ALLOW_LOCAL_FALLBACK === 'true';

  const connPromise = (async () => {
    try {
      attachDbListeners();
      if (mongoUri) {
        if (mongoUri.includes('<YOUR_NEW_PASSWORD>') || mongoUri.includes('<YOUR_CLUSTER_HOST>')) {
          throw new Error(
            'MONGODB_URI in server/.env still contains placeholder values (<YOUR_NEW_PASSWORD> or <YOUR_CLUSTER_HOST>). Replace them with your real MongoDB Atlas password and cluster host.'
          );
        }

        await mongoose.connect(mongoUri, poolOpts);
        console.log(
          `[DB] Connected to MongoDB Atlas (${maskMongoUri(mongoUri)}, maxPoolSize=${poolOpts.maxPoolSize})`
        );
        return mongoose.connection;
      }

      if (!allowLocalFallback) {
        throw new Error(
          'MONGODB_URI is not defined. Configure MONGODB_URI for MongoDB Atlas (or set ALLOW_LOCAL_FALLBACK=true for local development).'
        );
      }

      const dbPath = path.join(__dirname, 'data', 'mongodb');
      fs.mkdirSync(dbPath, { recursive: true });

      memoryServer = await MongoMemoryServer.create({
        instance: {
          dbName: 'hacksphere',
          dbPath,
          storageEngine: 'wiredTiger',
        },
      });
      const uri = memoryServer.getUri();
      await mongoose.connect(uri, poolOpts);
      console.log(`[DB] Connected to local fallback MongoDB (${uri}, maxPoolSize=${poolOpts.maxPoolSize})`);
      return mongoose.connection;
    } catch (err) {
      recordDbConnectionFailure();
      if (mongoUri) {
        console.error(`[DB] MongoDB Atlas connection failed (${maskMongoUri(mongoUri)}):`, err.message);
      }
      throw err;
    }
  })();

  globalThis.__hacksphereDbPromise = connPromise;
  connPromise.catch(() => {
    if (globalThis.__hacksphereDbPromise === connPromise) {
      globalThis.__hacksphereDbPromise = null;
    }
  });

  return connPromise;
}

export async function disconnectDB() {
  globalThis.__hacksphereDbPromise = null;
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
  }
}
