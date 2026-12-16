import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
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

const VUS_TIERS = [100, 500, 1000, 2500, 5000];

function sampleSystemStats() {
  try {
    const out = execSync("ps -axo pid,%cpu,rss,comm | grep -E 'node|mongod' | grep -v grep", {
      encoding: 'utf8',
    });
    let totalCpuPct = 0;
    let totalRssMB = 0;
    let procs = 0;
    for (const line of out.trim().split('\n')) {
      if (!line.trim()) continue;
      const parts = line.trim().split(/\s+/);
      const cpu = parseFloat(parts[1]) || 0;
      const rssKb = parseFloat(parts[2]) || 0;
      totalCpuPct += cpu;
      totalRssMB += rssKb / 1024;
      procs++;
    }
    return {
      processCount: procs,
      aggregateCpuPercent: Math.round(totalCpuPct * 10) / 10,
      aggregateRssMB: Math.round(totalRssMB * 10) / 10,
      loadAvg1m: Math.round(os.loadavg()[0] * 100) / 100,
    };
  } catch {
    return { processCount: 0, aggregateCpuPercent: 0, aggregateRssMB: 0, loadAvg1m: 0 };
  }
}

async function getDbOpcounters(dbConn) {
  try {
    const status = await dbConn.db.admin().command({ serverStatus: 1 });
    const op = status.opcounters || {};
    return {
      insert: op.insert || 0,
      query: op.query || 0,
      update: op.update || 0,
      delete: op.delete || 0,
      command: op.command || 0,
      total: (op.insert || 0) + (op.query || 0) + (op.update || 0) + (op.delete || 0) + (op.command || 0),
    };
  } catch {
    return null;
  }
}

async function runSuite(mode, scriptPath, dbConn) {
  const tierResults = [];
  for (const vus of VUS_TIERS) {
    const summaryFile = path.join(__dirname, `summary-${mode}-${vus}.json`);
    const opsBefore = await getDbOpcounters(dbConn);
    const t0 = Date.now();
    console.log(`\n=== [${mode.toUpperCase()}] Running k6: ${vus} VUs ===`);

    try {
      execSync(
        `k6 run -e VUS=${vus} --summary-export="${summaryFile}" "${scriptPath}"`,
        { stdio: 'inherit' }
      );
    } catch {
      console.warn(`[${mode}] k6 exited non-zero at ${vus} VUs — recording summary.`);
    }

    const elapsedSec = Math.max(1, (Date.now() - t0) / 1000);
    const opsAfter = await getDbOpcounters(dbConn);
    const sysStats = sampleSystemStats();

    let dbOpsPerSec = null;
    let dbOpDelta = null;
    if (opsBefore && opsAfter) {
      dbOpDelta = {
        query: opsAfter.query - opsBefore.query,
        insert: opsAfter.insert - opsBefore.insert,
        update: opsAfter.update - opsBefore.update,
        delete: opsAfter.delete - opsBefore.delete,
        command: opsAfter.command - opsBefore.command,
        total: opsAfter.total - opsBefore.total,
      };
      dbOpsPerSec = Math.round((dbOpDelta.total / elapsedSec) * 100) / 100;
    }

    const raw = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
    const m = raw.metrics || {};
    const totalReqs = m.http_reqs?.count || 0;
    const failedRate = m.http_req_failed?.value || 0;
    const failedCount = Math.round(totalReqs * failedRate);

    const row = {
      mode,
      vus,
      elapsedSeconds: Math.round(elapsedSec * 10) / 10,
      totalRequests: totalReqs,
      failedRequests: failedCount,
      errorRatePercent: Math.round(failedRate * 10000) / 100,
      requestsPerSecond: Math.round((m.http_reqs?.rate || 0) * 100) / 100,
      avgResponseMs: Math.round((m.http_req_duration?.avg || 0) * 100) / 100,
      p95ResponseMs: Math.round((m.http_req_duration?.['p(95)'] || 0) * 100) / 100,
      maxResponseMs: Math.round((m.http_req_duration?.max || 0) * 100) / 100,
      dbOpsPerSec,
      dbOpDelta,
      systemStats: sysStats,
      endpointsAvgMs:
        mode === 'read'
          ? {
              home: Math.round((m.home_duration?.avg || 0) * 100) / 100,
              featured: Math.round((m.featured_duration?.avg || 0) * 100) / 100,
              nearby: Math.round((m.nearby_duration?.avg || 0) * 100) / 100,
              search: Math.round((m.search_duration?.avg || 0) * 100) / 100,
              detail: Math.round((m.detail_duration?.avg || 0) * 100) / 100,
            }
          : {
              login: Math.round((m.login_duration?.avg || 0) * 100) / 100,
              save: Math.round((m.save_duration?.avg || 0) * 100) / 100,
              registration: Math.round((m.register_duration?.avg || 0) * 100) / 100,
            },
    };
    tierResults.push(row);
    console.log(`[${mode.toUpperCase()} ${vus} VUs]`, JSON.stringify({
      rps: row.requestsPerSecond,
      avgMs: row.avgResponseMs,
      p95Ms: row.p95ResponseMs,
      failed: row.failedRequests,
      errPct: row.errorRatePercent,
      dbOpsPerSec: row.dbOpsPerSec,
      cpuPct: sysStats.aggregateCpuPercent,
      rssMB: sysStats.aggregateRssMB,
    }));
  }
  return tierResults;
}

async function main() {
  const dbPath = path.join(serverDir, 'data', 'mongodb');
  fs.mkdirSync(dbPath, { recursive: true });

  const mongo = await MongoMemoryServer.create({
    instance: { dbName: 'hacksphere', dbPath, storageEngine: 'wiredTiger' },
  });
  const mongoUri = mongo.getUri();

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

  const serverProc = spawn('node', ['cluster.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      MONGODB_URI: mongoUri,
      WEB_CONCURRENCY: '8',
      PORT: '5001',
      RATE_LIMIT_API_PER_MIN: '10000',
      RATE_LIMIT_WRITE_PER_MIN: '10000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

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
    await mongoose.disconnect();
    await mongo.stop();
    throw new Error('Server failed to start');
  }

  let readResults = [];
  let writeResults = [];
  try {
    readResults = await runSuite('read', path.join(__dirname, 'k6-read-heavy.js'), mongoose.connection);
    writeResults = await runSuite('write', path.join(__dirname, 'k6-write-heavy.js'), mongoose.connection);
  } finally {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 800));
    await mongoose.disconnect();
    await mongo.stop();
  }

  const outPath = path.join(__dirname, 'capacity-report.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify({ generatedAt: new Date().toISOString(), readResults, writeResults }, null, 2)
  );
  console.log(`\n[CapacitySuite] Complete! Saved to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
