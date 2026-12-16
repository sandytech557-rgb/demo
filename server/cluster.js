import 'dotenv/config';
import cluster from 'node:cluster';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const requestedWorkers = Number(process.env.WEB_CONCURRENCY) || Math.min(os.cpus().length, 8);

if (cluster.isPrimary) {
  let sharedLocalUri = '';
  let sharedMongo = null;

  const mongoUri = (process.env.MONGODB_URI || process.env.MONGO_URI || '').trim();
  if (!mongoUri && process.env.ALLOW_LOCAL_FALLBACK === 'true') {
    const dbPath = path.join(__dirname, 'data', 'mongodb');
    fs.mkdirSync(dbPath, { recursive: true });
    sharedMongo = await MongoMemoryServer.create({
      instance: {
        dbName: 'hacksphere',
        dbPath,
        storageEngine: 'wiredTiger',
      },
    });
    sharedLocalUri = sharedMongo.getUri();
    console.log(`[Cluster] Primary started shared local MongoDB at ${sharedLocalUri}`);
  }

  console.log(`[Cluster] Primary PID ${process.pid} spawning ${requestedWorkers} workers...`);

  const spawnWorker = (index) => {
    const extraEnv = { CLUSTER_WORKER_INDEX: String(index) };
    if (sharedLocalUri) extraEnv.MONGODB_URI = sharedLocalUri;
    cluster.fork(extraEnv);
  };

  for (let i = 0; i < requestedWorkers; i++) {
    spawnWorker(i);
  }

  let shuttingDown = false;
  const shutdownPrimary = async () => {
    shuttingDown = true;
    for (const id of Object.keys(cluster.workers)) {
      cluster.workers[id]?.kill('SIGTERM');
    }
    if (sharedMongo) {
      await sharedMongo.stop().catch(() => {});
    }
    process.exit(0);
  };
  process.on('SIGINT', shutdownPrimary);
  process.on('SIGTERM', shutdownPrimary);

  cluster.on('exit', (worker, code, signal) => {
    if (shuttingDown) return;
    console.warn(`[Cluster] Worker ${worker.process.pid} exited (code=${code}, signal=${signal}). Restarting...`);
    spawnWorker(0);
  });
} else {
  await import('./index.js');
}
