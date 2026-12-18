import 'dotenv/config';
import app from './app.js';
import { connectDB, disconnectDB } from './db.js';
import { ensureInitialData } from './seed.js';
import { markExpiredHackathons, syncAllSources } from './services/syncService.js';

const PORT = process.env.PORT || 5001;
let httpServer = null;
const intervals = [];
let shuttingDown = false;

async function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[Server] Received ${signal}. Starting graceful shutdown...`);

  for (const id of intervals) clearInterval(id);

  const forceExitTimer = setTimeout(() => {
    console.error('[Server] Forced exit after shutdown timeout.');
    process.exit(1);
  }, 8000);
  forceExitTimer.unref();

  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await disconnectDB();
    console.log('[Server] Closed HTTP server and MongoDB connections cleanly.');
    process.exit(0);
  } catch (err) {
    console.error('[Server] Error during shutdown:', err.message);
    process.exit(1);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
  gracefulShutdown('uncaughtException');
});

async function start() {
  await connectDB();
  await ensureInitialData();

  httpServer = app.listen(PORT, () => {
    console.log(`[Server] HackSphere API PID ${process.pid} running at http://localhost:${PORT}`);
  });
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  const workerIndex = process.env.CLUSTER_WORKER_INDEX;
  if (!workerIndex || workerIndex === '0') {
    let expireSweepRunning = false;
    let syncRunning = false;

    intervals.push(
      setInterval(() => {
        if (expireSweepRunning || shuttingDown) return;
        expireSweepRunning = true;
        markExpiredHackathons()
          .catch((err) => console.error('[ExpireSweep]', err.message))
          .finally(() => {
            expireSweepRunning = false;
          });
      }, 15 * 60 * 1000)
    );

    intervals.push(
      setInterval(() => {
        if (syncRunning || shuttingDown) return;
        syncRunning = true;
        syncAllSources()
          .catch((err) => console.error('[PeriodicSync]', err.message))
          .finally(() => {
            syncRunning = false;
          });
      }, 6 * 60 * 60 * 1000)
    );
  }
}

start().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
