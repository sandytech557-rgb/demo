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
const { Hackathon } = await import(path.join(serverDir, 'models/Hackathon.js'));
const { Registration } = await import(path.join(serverDir, 'models/Registration.js'));

async function main() {
  const dbPath = path.join(serverDir, 'data', 'mongodb');
  fs.mkdirSync(dbPath, { recursive: true });

  const mongo = await MongoMemoryServer.create({
    instance: { dbName: 'hacksphere', dbPath, storageEngine: 'wiredTiger' },
  });
  const mongoUri = mongo.getUri();
  await mongoose.connect(mongoUri);

  // Create isolated test student for simultaneous duplicate registration & brute force tests
  const testEmail = `dup_check_${Date.now()}@hacksphere.test`;
  const passwordHash = await bcrypt.hash('TestPass@123', 10);
  const student = await User.create({
    fullName: 'Duplicate Check Student',
    email: testEmail,
    passwordHash,
    role: 'student',
    collegeName: 'Test College',
    branch: 'CSE',
  });

  const sampleHack = await Hackathon.findOne({ isArchived: false }).lean();
  if (!sampleHack) throw new Error('No active hackathon found');

  const serverProc = spawn('node', ['cluster.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      MONGODB_URI: mongoUri,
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
  if (!ready) throw new Error('Server failed to start');

  const report = {};

  try {
    // 1. Verify Brute-Force Lockout (5 consecutive failures -> 6th returns 429)
    const bruteEmail = `brute_${Date.now()}@hacksphere.test`;
    const statuses = [];
    for (let i = 1; i <= 6; i++) {
      const res = await fetch('http://localhost:5001/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '192.168.55.55' },
        body: JSON.stringify({ email: bruteEmail, password: 'WrongPassword!' }),
      });
      statuses.push(res.status);
    }
    report.bruteForceTest = { statuses, lockedAt6th: statuses[5] === 429 };
    console.log('[BruteForce]', report.bruteForceTest);

    // 2. Log in valid test student & run 600 simultaneous registration requests across 200 VUs for SAME hackathon
    const loginRes = await fetch('http://localhost:5001/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '192.168.55.56' },
      body: JSON.stringify({ email: testEmail, password: 'TestPass@123' }),
    }).then((r) => r.json());

    const regSummary = path.join(__dirname, 'summary-simreg.json');
    execSync(
      `k6 run -e TOKEN="${loginRes.token}" -e HACKATHON_ID="${sampleHack._id}" --summary-export="${regSummary}" "${path.join(
        __dirname,
        'k6-simultaneous-reg.js'
      )}"`,
      { stdio: 'inherit' }
    );
    const simRaw = JSON.parse(fs.readFileSync(regSummary, 'utf8'));
    const dbRegCount = await Registration.countDocuments({
      userId: student._id,
      hackathonId: sampleHack._id,
    });
    report.simultaneousRegistrations = {
      requestsSent: simRaw.metrics?.http_reqs?.count || 0,
      failedRate: simRaw.metrics?.http_req_failed?.value || 0,
      avgMs: Math.round((simRaw.metrics?.http_req_duration?.avg || 0) * 100) / 100,
      p95Ms: Math.round((simRaw.metrics?.http_req_duration?.['p(95)'] || 0) * 100) / 100,
      exactDbRowsCreated: dbRegCount,
    };
    console.log('[SimultaneousReg]', report.simultaneousRegistrations);

    // 3. Sudden Traffic Spike Test (100 -> 2,500 -> 5,000 -> 100 VUs)
    const spikeSummary = path.join(__dirname, 'summary-spike.json');
    execSync(`k6 run --summary-export="${spikeSummary}" "${path.join(__dirname, 'k6-spike.js')}"`, {
      stdio: 'inherit',
    });
    const spikeRaw = JSON.parse(fs.readFileSync(spikeSummary, 'utf8'));
    const metricsAfter = await fetch('http://localhost:5001/api/metrics').then((r) => r.json());
    const healthAfter = await fetch('http://localhost:5001/api/health').then((r) => r.json());

    report.trafficSpike = {
      totalRequests: spikeRaw.metrics?.http_reqs?.count || 0,
      requestsPerSec: Math.round((spikeRaw.metrics?.http_reqs?.rate || 0) * 100) / 100,
      failedRatePercent: Math.round((spikeRaw.metrics?.http_req_failed?.value || 0) * 10000) / 100,
      avgMs: Math.round((spikeRaw.metrics?.http_req_duration?.avg || 0) * 100) / 100,
      p95Ms: Math.round((spikeRaw.metrics?.http_req_duration?.['p(95)'] || 0) * 100) / 100,
      healthStatusAfterSpike: healthAfter.status,
      metricsSnapshot: metricsAfter,
    };
    console.log('[TrafficSpike]', JSON.stringify({
      totalRequests: report.trafficSpike.totalRequests,
      rps: report.trafficSpike.requestsPerSec,
      failedPct: report.trafficSpike.failedRatePercent,
      avgMs: report.trafficSpike.avgMs,
      p95Ms: report.trafficSpike.p95Ms,
      healthAfter: report.trafficSpike.healthStatusAfterSpike,
    }));

    // Clean up only the synthetic test user + its registration (do NOT touch existing hackathon records!)
    await Registration.deleteMany({ userId: student._id });
    await User.deleteOne({ _id: student._id });
  } finally {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 800));
    await mongoose.disconnect();
    await mongo.stop();
  }

  const outPath = path.join(__dirname, 'protection-report.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`[ProtectionSuite] Saved to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
