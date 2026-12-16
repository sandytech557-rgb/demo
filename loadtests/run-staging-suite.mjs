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
const { Hackathon } = await import(path.join(serverDir, 'models/Hackathon.js'));
const { Organizer } = await import(path.join(serverDir, 'models/Organizer.js'));
const { Registration } = await import(path.join(serverDir, 'models/Registration.js'));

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
      totalCpuPct += parseFloat(parts[1]) || 0;
      totalRssMB += (parseFloat(parts[2]) || 0) / 1024;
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

async function seedStagingFromPrimary(stagingConn) {
  // Read public hackathons & organizers from primary DB (read-only) or fallback sync, never touching primary users/registrations
  const primaryDbPath = path.join(serverDir, 'data', 'mongodb');
  let hackathons = [];
  let organizers = [];

  if (fs.existsSync(primaryDbPath)) {
    const primaryMongo = await MongoMemoryServer.create({
      instance: { dbName: 'hacksphere', dbPath: primaryDbPath, storageEngine: 'wiredTiger' },
    });
    const pConn = await mongoose.createConnection(primaryMongo.getUri()).asPromise();
    hackathons = await pConn.db.collection('Hackathons').find().toArray();
    organizers = await pConn.db.collection('Organizers').find().toArray();
    await pConn.close();
    await primaryMongo.stop();
  }

  if (organizers.length > 0) {
    await stagingConn.db.collection('Organizers').insertMany(organizers);
  }
  if (hackathons.length > 0) {
    // Ensure staging hackathons have future deadlines for consistent load testing
    const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const docs = hackathons.map((h) => ({
      ...h,
      isArchived: false,
      status: 'open',
      registrationDeadline: h.registrationDeadline && new Date(h.registrationDeadline) > new Date() ? h.registrationDeadline : futureDate,
    }));
    await stagingConn.db.collection('Hackathons').insertMany(docs);
  }

  // Seed 50 synthetic staging students in staging DB only
  const passwordHash = await bcrypt.hash('LoadTest@Password123', 10);
  const ops = [];
  for (let i = 1; i <= 50; i++) {
    ops.push({
      updateOne: {
        filter: { email: `staging_student_${i}@staging.test` },
        update: {
          $setOnInsert: {
            fullName: `Staging Student ${i}`,
            email: `staging_student_${i}@staging.test`,
            passwordHash,
            role: 'student',
            collegeName: 'Staging College',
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
  console.log(`[Staging] Seeded ${hackathons.length} hackathons & 50 staging students in isolated staging DB.`);
}

async function runSuite(mode, scriptPath, dbConn) {
  const tierResults = [];
  for (const vus of VUS_TIERS) {
    const summaryFile = path.join(__dirname, `staging-summary-${mode}-${vus}.json`);
    const opsBefore = await getDbOpcounters(dbConn);
    const t0 = Date.now();
    console.log(`\n=== [STAGING ${mode.toUpperCase()}] Running k6: ${vus} VUs ===`);

    try {
      execSync(
        `k6 run -e VUS=${vus} --summary-trend-stats="avg,min,med,max,p(90),p(95),p(99)" --summary-export="${summaryFile}" "${scriptPath}"`,
        { stdio: 'inherit' }
      );
    } catch {
      console.warn(`[${mode}] k6 exited non-zero at ${vus} VUs — recording summary.`);
    }

    const elapsedSec = Math.max(1, (Date.now() - t0) / 1000);
    const opsAfter = await getDbOpcounters(dbConn);
    const sysStats = sampleSystemStats();

    let dbOpsPerSec = null;
    if (opsBefore && opsAfter) {
      dbOpsPerSec = Math.round(((opsAfter.total - opsBefore.total) / elapsedSec) * 100) / 100;
    }

    const raw = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
    const m = raw.metrics || {};
    const totalReqs = m.http_reqs?.count || 0;
    const failedRate = m.http_req_failed?.value || 0;

    const row = {
      mode,
      vus,
      totalRequests: totalReqs,
      failedRequests: Math.round(totalReqs * failedRate),
      errorRatePercent: Math.round(failedRate * 10000) / 100,
      http429: m.http_429_count?.count || 0,
      http500: m.http_500_count?.count || 0,
      http503: m.http_503_count?.count || 0,
      requestsPerSecond: Math.round((m.http_reqs?.rate || 0) * 100) / 100,
      avgResponseMs: Math.round((m.http_req_duration?.avg || 0) * 100) / 100,
      p95ResponseMs: Math.round((m.http_req_duration?.['p(95)'] || 0) * 100) / 100,
      p99ResponseMs: Math.round((m.http_req_duration?.['p(99)'] || 0) * 100) / 100,
      maxResponseMs: Math.round((m.http_req_duration?.max || 0) * 100) / 100,
      dbOpsPerSec,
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
              signup: Math.round((m.signup_duration?.avg || 0) * 100) / 100,
              save: Math.round((m.save_duration?.avg || 0) * 100) / 100,
              registration: Math.round((m.register_duration?.avg || 0) * 100) / 100,
            },
    };
    tierResults.push(row);
  }
  return tierResults;
}

async function main() {
  // Completely ephemeral staging database (never touches server/data/mongodb)
  const stagingMongo = await MongoMemoryServer.create({
    instance: { dbName: 'hacksphere_staging' },
  });
  const stagingUri = stagingMongo.getUri();
  await mongoose.connect(stagingUri);
  await Promise.all([User.syncIndexes(), Hackathon.syncIndexes(), Registration.syncIndexes()]);
  await seedStagingFromPrimary(mongoose.connection);

  const serverProc = spawn('node', ['cluster.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      MONGODB_URI: stagingUri,
      WEB_CONCURRENCY: '8',
      PORT: '5001',
      RATE_LIMIT_API_PER_MIN: '15000',
      RATE_LIMIT_WRITE_PER_MIN: '15000',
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
    await new Promise((r) => setTimeout(r, 400));
  }
  if (!ready) throw new Error('Staging server failed to start');

  let readResults = [];
  let writeResults = [];
  let simRegResult = null;

  try {
    // 1. Simultaneous duplicate registration test in staging DB (200 VUs, 600 requests -> expect 1 x 201 + 599 x 409, exact 1 DB row)
    const sampleHack = await Hackathon.findOne({ isArchived: false }).lean();
    const loginRes = await fetch('http://localhost:5001/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.99.0.1' },
      body: JSON.stringify({ email: 'staging_student_1@staging.test', password: 'LoadTest@Password123' }),
    }).then((r) => r.json());

    const simFile = path.join(__dirname, 'staging-simreg.json');
    execSync(
      `k6 run -e TOKEN="${loginRes.token}" -e HACKATHON_ID="${sampleHack._id}" --summary-export="${simFile}" "${path.join(
        __dirname,
        'k6-simultaneous-reg.js'
      )}"`,
      { stdio: 'inherit' }
    );
    const simRaw = JSON.parse(fs.readFileSync(simFile, 'utf8'));
    const stagingUser1 = await User.findOne({ email: 'staging_student_1@staging.test' }).lean();
    const dbRegCount = await Registration.countDocuments({ userId: stagingUser1._id, hackathonId: sampleHack._id });
    simRegResult = {
      requestsSent: simRaw.metrics?.http_reqs?.count || 0,
      created201Count: simRaw.metrics?.reg_created_201?.count || 0,
      duplicate409Count: simRaw.metrics?.reg_duplicate_409?.count || 0,
      failedRatePercent: Math.round((simRaw.metrics?.http_req_failed?.value || 0) * 10000) / 100,
      avgMs: Math.round((simRaw.metrics?.http_req_duration?.avg || 0) * 100) / 100,
      p95Ms: Math.round((simRaw.metrics?.http_req_duration?.['p(95)'] || 0) * 100) / 100,
      exactDbRowsCreated: dbRegCount,
    };

    // 2. Read-Heavy 100 -> 5,000 VUs
    readResults = await runSuite('read', path.join(__dirname, 'k6-read-heavy.js'), mongoose.connection);

    // 3. Write-Heavy 100 -> 5,000 VUs
    writeResults = await runSuite('write', path.join(__dirname, 'k6-write-heavy.js'), mongoose.connection);
  } finally {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 800));
    await mongoose.disconnect();
    await stagingMongo.stop();
  }

  const outPath = path.join(__dirname, 'staging-capacity-report.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify({ generatedAt: new Date().toISOString(), simRegResult, readResults, writeResults }, null, 2)
  );
  console.log(`\n[StagingSuite] Complete! Saved to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
