import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const serverDir = path.join(rootDir, 'server');
const serverRequire = createRequire(path.join(serverDir, 'package.json'));

const { MongoMemoryServer } = serverRequire('mongodb-memory-server');
const mongoose = serverRequire('mongoose');
const bcrypt = serverRequire('bcryptjs');

const { User } = await import(path.join(serverDir, 'models/User.js'));

const VUS_TIERS = [50, 100, 250, 500, 1000];
const DURATION = '15s';

async function main() {
  const dbPath = path.join(serverDir, 'data', 'mongodb');
  fs.mkdirSync(dbPath, { recursive: true });

  console.log('[LoadSuite] Starting shared MongoDB instance for clustered workers...');
  const mongo = await MongoMemoryServer.create({
    instance: {
      dbName: 'hacksphere',
      dbPath,
      storageEngine: 'wiredTiger',
    },
  });
  const mongoUri = mongo.getUri();

  // Seed 50 load-test student accounts if not already present
  await mongoose.connect(mongoUri);
  const passwordHash = await bcrypt.hash('LoadTest@Password123', 10);
  const ops = [];
  for (let i = 1; i <= 50; i++) {
    ops.push({
      updateOne: {
        filter: { email: `loadstudent${i}@hacksphere.test` },
        update: {
          $setOnInsert: {
            fullName: `Load Student ${i}`,
            email: `loadstudent${i}@hacksphere.test`,
            passwordHash,
            role: 'student',
            collegeName: 'Load Test Engineering College',
            branch: 'CSE',
            city: 'Pune',
            state: 'Maharashtra',
          },
        },
        upsert: true,
      },
    });
  }
  await User.bulkWrite(ops);
  await mongoose.disconnect();
  console.log('[LoadSuite] Seeded 50 test student accounts.');

  // Launch clustered backend (8 workers) connected to shared MongoDB
  const env = {
    ...process.env,
    MONGODB_URI: mongoUri,
    WEB_CONCURRENCY: '8',
    PORT: '5001',
    RATE_LIMIT_API_PER_MIN: '5000',
    RATE_LIMIT_WRITE_PER_MIN: '5000',
  };

  const serverProc = spawn('node', ['cluster.js'], {
    cwd: serverDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(`[cluster] ${d}`));
  serverProc.stderr.on('data', (d) => process.stderr.write(`[cluster-err] ${d}`));

  // Wait for /api/health
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://localhost:5001/api/health');
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) {
    serverProc.kill('SIGTERM');
    await mongo.stop();
    throw new Error('Clustered server failed to become healthy');
  }

  const results = [];

  try {
    for (const vus of VUS_TIERS) {
      const summaryFile = path.join(__dirname, `k6-summary-${vus}.json`);
      console.log(`\n=== Running k6 Load Test: ${vus} VUs for ${DURATION} ===`);
      try {
        execSync(
          `k6 run -e VUS=${vus} -e DURATION=${DURATION} --summary-export="${summaryFile}" "${path.join(
            __dirname,
            'hacksphere-load.js'
          )}"`,
          { stdio: 'inherit' }
        );
      } catch {
        console.warn(`[LoadSuite] k6 exited non-zero at ${vus} VUs (threshold breach or errors) — capturing summary.`);
      }

      const raw = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
      const metricsRes = await fetch('http://localhost:5001/api/metrics').then((r) => r.json());

      const m = raw.metrics || {};
      const row = {
        vus,
        duration: DURATION,
        totalRequests: m.http_reqs?.count || 0,
        throughputRps: Math.round((m.http_reqs?.rate || 0) * 100) / 100,
        errorRatePercent: Math.round((m.http_req_failed?.value || 0) * 10000) / 100,
        httpReqDurationMs: {
          avg: Math.round((m.http_req_duration?.avg || 0) * 100) / 100,
          p90: Math.round((m.http_req_duration?.['p(90)'] || 0) * 100) / 100,
          p95: Math.round((m.http_req_duration?.['p(95)'] || 0) * 100) / 100,
          max: Math.round((m.http_req_duration?.max || 0) * 100) / 100,
        },
        endpointsAvgMs: {
          login: Math.round((m.login_duration?.avg || 0) * 100) / 100,
          featured: Math.round((m.browse_duration?.avg || 0) * 100) / 100,
          search: Math.round((m.search_duration?.avg || 0) * 100) / 100,
          nearby: Math.round((m.nearby_duration?.avg || 0) * 100) / 100,
          save: Math.round((m.save_duration?.avg || 0) * 100) / 100,
        },
        workerMetricsSnapshot: metricsRes,
      };
      results.push(row);
      console.log(`[Result ${vus} VUs]`, JSON.stringify({
        totalRequests: row.totalRequests,
        throughputRps: row.throughputRps,
        errorRatePercent: row.errorRatePercent,
        avgMs: row.httpReqDurationMs.avg,
        p95Ms: row.httpReqDurationMs.p95,
        cacheHitRate: metricsRes.cache?.hitRatePercent,
        memRssMB: metricsRes.memoryMB?.rss,
      }));
    }
  } finally {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 800));
    await mongo.stop();
  }

  const reportPath = path.join(__dirname, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2));
  console.log(`\n[LoadSuite] Complete! Report saved to ${reportPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
