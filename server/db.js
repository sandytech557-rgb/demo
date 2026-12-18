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
let isDbDisconnected = false;
let intentionalDisconnect = false;
let lastReconnectLogAt = 0;

function attachDbListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('error', (err) => {
    recordDbConnectionFailure();
    console.error('[DB] Connection error:', err?.message || 'unknown');
  });
  mongoose.connection.on('connected', () => {
    isDbDisconnected = false;
    intentionalDisconnect = false;
  });
  mongoose.connection.on('disconnected', () => {
    globalThis.__hacksphereDbPromise = null;
    if (!intentionalDisconnect && !isDbDisconnected) {
      isDbDisconnected = true;
      console.warn('[DB] MongoDB disconnected. Will reconnect on next request/retry.');
    }
  });
  mongoose.connection.on('reconnected', () => {
    isDbDisconnected = false;
    const now = Date.now();
    if (now - lastReconnectLogAt > 5000) {
      lastReconnectLogAt = now;
      console.log('[DB] MongoDB connection re-established.');
    }
  });
}

function maskMongoUri(uri) {
  return uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
}

function parseIntEnv(value, fallback, min = 0) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min ? Math.floor(parsed) : fallback;
}

export function isServerlessEnv() {
  return Boolean(
    process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.NETLIFY ||
      process.env.SERVERLESS === 'true'
  );
}

export function isTransientMongoError(err) {
  if (!err) return false;
  const name = String(err.name || '');
  const msg = String(err.message || '').toLowerCase();
  const hasTransientLabel =
    typeof err.hasErrorLabel === 'function' &&
    (err.hasErrorLabel('ResetPool') || err.hasErrorLabel('RetryableWriteError'));

  return (
    hasTransientLabel ||
    name === 'MongoPoolClearedError' ||
    name === 'PoolClearedError' ||
    name === 'MongoNetworkTimeoutError' ||
    name === 'MongoNetworkError' ||
    name === 'MongoServerSelectionError' ||
    name === 'MongoNotConnectedError' ||
    msg.includes('timed out') ||
    msg.includes('server selection') ||
    msg.includes('pool was cleared') ||
    msg.includes('pool cleared') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('connection closed') ||
    msg.includes('client must be connected') ||
    msg.includes('topology is closed')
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
    isTransientMongoError(err)
  );
}

export function connectDB() {
  intentionalDisconnect = false;

  if (mongoose.connection.readyState === 1) {
    isDbDisconnected = false;
    return Promise.resolve(mongoose.connection);
  }

  if (globalThis.__hacksphereDbPromise) {
    return globalThis.__hacksphereDbPromise;
  }

  if (mongoose.connection.readyState === 2) {
    return mongoose.connection.asPromise().catch(() => {
      globalThis.__hacksphereDbPromise = null;
      return connectDB();
    });
  }

  const serverless = isServerlessEnv();
  const poolOpts = {
    maxPoolSize: parseIntEnv(process.env.MONGO_MAX_POOL_SIZE, serverless ? 5 : 50, 1),
    minPoolSize: parseIntEnv(process.env.MONGO_MIN_POOL_SIZE, serverless ? 0 : 2, 0),
    maxIdleTimeMS: serverless ? 15000 : 30000,
    connectTimeoutMS: 10000,
    heartbeatFrequencyMS: serverless ? 10000 : 15000,
    socketTimeoutMS: 45000,
    serverSelectionTimeoutMS: 10000,
    retryReads: true,
    retryWrites: true,
  };

  const mongoUri = (process.env.MONGODB_URI || process.env.MONGO_URI || '').trim();
  const allowLocalFallback = process.env.ALLOW_LOCAL_FALLBACK === 'true';

  const connPromise = (async () => {
    try {
      attachDbListeners();
      if (mongoose.connection.readyState === 3) {
        await new Promise((resolve) => {
          mongoose.connection.once('disconnected', resolve);
          setTimeout(resolve, 2000).unref();
        });
      }
      if (mongoUri) {
        if (mongoUri.includes('<YOUR_NEW_PASSWORD>') || mongoUri.includes('<YOUR_CLUSTER_HOST>')) {
          throw new Error(
            'MONGODB_URI in server/.env still contains placeholder values (<YOUR_NEW_PASSWORD> or <YOUR_CLUSTER_HOST>). Replace them with your real MongoDB Atlas password and cluster host.'
          );
        }

        await mongoose.connect(mongoUri, poolOpts);
        isDbDisconnected = false;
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

      if (!memoryServer || memoryServer.state !== 'running') {
        const dbPath = path.join(__dirname, 'data', 'mongodb');
        fs.mkdirSync(dbPath, { recursive: true });

        memoryServer = await MongoMemoryServer.create({
          instance: {
            dbName: 'hacksphere',
            dbPath,
            storageEngine: 'wiredTiger',
          },
        });
      }
      const uri = memoryServer.getUri();
      await mongoose.connect(uri, poolOpts);
      isDbDisconnected = false;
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

export async function withDbRetry(operation, { retries = 2, delayMs = 700 } = {}) {
  let attempt = 0;
  while (true) {
    try {
      await connectDB();
      return await operation();
    } catch (err) {
      attempt += 1;
      if (attempt > retries || !isTransientMongoError(err)) {
        throw err;
      }
      if (mongoose.connection.readyState !== 1) {
        globalThis.__hacksphereDbPromise = null;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
}

export async function disconnectDB() {
  intentionalDisconnect = true;
  globalThis.__hacksphereDbPromise = null;
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
