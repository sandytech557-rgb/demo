import { spawn } from 'node:child_process';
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
const { User } = await import(path.join(serverDir, 'models/User.js'));
const { Hackathon } = await import(path.join(serverDir, 'models/Hackathon.js'));
const { Registration } = await import(path.join(serverDir, 'models/Registration.js'));
const { Organizer } = await import(path.join(serverDir, 'models/Organizer.js'));

const TEST_PORT = process.env.TEST_PORT || '5009';
const BASE = `http://localhost:${TEST_PORT}`;

async function api(urlPath, { method = 'GET', body, token, ip = '10.88.1.1' } = {}) {
  const headers = { 'Content-Type': 'application/json', 'X-Forwarded-For': ip };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function main() {
  // Use isolated ephemeral DB so real accounts/registrations are untouched
  const mongo = await MongoMemoryServer.create({ instance: { dbName: 'hacksphere_test_reg' } });
  const uri = mongo.getUri();
  await mongoose.connect(uri);
  await Promise.all([User.syncIndexes(), Hackathon.syncIndexes(), Registration.syncIndexes()]);

  const srv = spawn('node', ['index.js'], {
    cwd: serverDir,
    env: { ...process.env, MONGODB_URI: uri, PORT: TEST_PORT },
    stdio: 'ignore',
  });

  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }

  try {
    // Seed 1 test organizer + 1 active eligible hackathon + 1 expired hackathon + 1 Cyber-only hackathon
    const org = await Organizer.create({ name: 'Test Org', slug: 'test-org', type: 'College' });
    const [activeHack, expiredHack, cyberHack] = await Promise.all([
      Hackathon.create({
        title: 'Test Active Hackathon',
        slug: 'test-active-hack',
        description: 'Test hackathon',
        organizerId: org._id,
        organizerName: 'Test Org',
        sourceUrl: 'https://example.com',
        officialRegistrationUrl: 'https://example.com/reg',
        verified: true,
        isArchived: false,
        status: 'open',
        registrationDeadline: new Date(Date.now() + 14 * 86400_000),
        eligibleBranches: ['CSE', 'IT', 'AI & ML'],
      }),
      Hackathon.create({
        title: 'Test Expired Hackathon',
        slug: 'test-expired-hack',
        description: 'Expired hackathon',
        organizerId: org._id,
        organizerName: 'Test Org',
        sourceUrl: 'https://example.com',
        officialRegistrationUrl: 'https://example.com/reg',
        verified: true,
        isArchived: true,
        status: 'expired',
        registrationDeadline: new Date(Date.now() - 86400_000),
        eligibleBranches: ['CSE'],
      }),
      Hackathon.create({
        title: 'Test Cyber Only Hackathon',
        slug: 'test-cyber-hack',
        description: 'Cyber only',
        organizerId: org._id,
        organizerName: 'Test Org',
        sourceUrl: 'https://example.com',
        officialRegistrationUrl: 'https://example.com/reg',
        verified: true,
        isArchived: false,
        status: 'open',
        registrationDeadline: new Date(Date.now() + 14 * 86400_000),
        eligibleBranches: ['Cyber Security'],
      }),
    ]);

    // Create 2 distinct test students
    const sA = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Student A', email: 'student_a@test.edu', password: 'Password@123', branch: 'CSE' },
      ip: '10.88.1.10',
    });
    const sB = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Student B', email: 'student_b@test.edu', password: 'Password@123', branch: 'IT' },
      ip: '10.88.1.11',
    });
    if (sA.status !== 201 || sB.status !== 201) throw new Error('Test student signup failed');

    // Test 1 & 2: Register Student A once (201) then submit duplicate (409)
    const regA1 = await api(`/api/student/registrations/${activeHack._id}`, {
      method: 'POST',
      token: sA.json.token,
      body: { status: 'registered', teamName: 'Team A' },
    });
    const regA2 = await api(`/api/student/registrations/${activeHack._id}`, {
      method: 'POST',
      token: sA.json.token,
      body: { status: 'registered', teamName: 'Team A' },
    });

    // Test 3: Send 10 simultaneous registration requests for Student B on same hackathon
    const simPromises = Array.from({ length: 10 }, (_, idx) =>
      api(`/api/student/registrations/${activeHack._id}`, {
        method: 'POST',
        token: sB.json.token,
        body: { status: 'registered', teamName: 'Team B' },
        ip: `10.88.2.${idx + 1}`,
      })
    );
    const simResults = await Promise.all(simPromises);
    const sim201 = simResults.filter((r) => r.status === 201).length;
    const sim409 = simResults.filter((r) => r.status === 409).length;

    // Test 4, 5, 7: Check MongoDB records (only 1 for B, 1 for A -> 2 total for activeHack)
    const countA = await Registration.countDocuments({ userId: sA.json.user.id, hackathonId: activeHack._id });
    const countB = await Registration.countDocuments({ userId: sB.json.user.id, hackathonId: activeHack._id });
    const totalForHack = await Registration.countDocuments({ hackathonId: activeHack._id });

    // Test 8: Deadline & Eligibility rules + Unauthenticated (401)
    const unauth = await api(`/api/student/registrations/${activeHack._id}`, { method: 'POST' });
    const expired = await api(`/api/student/registrations/${expiredHack._id}`, {
      method: 'POST',
      token: sA.json.token,
    });
    const ineligible = await api(`/api/student/registrations/${cyberHack._id}`, {
      method: 'POST',
      token: sA.json.token,
    });

    const summary = {
      studentAFirst: { status: regA1.status, id: regA1.json.registration?._id },
      studentADuplicate: { status: regA2.status, error: regA2.json.error },
      studentB10Simultaneous: { statuses: simResults.map((r) => r.status), created201: sim201, conflict409: sim409 },
      mongoCounts: { studentA: countA, studentB: countB, totalForHackathon: totalForHack },
      guardrails: {
        unauth401: unauth.status,
        expired400: { status: expired.status, error: expired.json.error },
        ineligible403: { status: ineligible.status, error: ineligible.json.error },
      },
    };

    if (
      regA1.status !== 201 ||
      regA2.status !== 409 ||
      sim201 !== 1 ||
      sim409 !== 9 ||
      countA !== 1 ||
      countB !== 1 ||
      totalForHack !== 2 ||
      unauth.status !== 401 ||
      expired.status !== 400 ||
      ineligible.status !== 403
    ) {
      console.error('ASSERTION FAILED:', JSON.stringify(summary, null, 2));
      process.exit(1);
    }

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    srv.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 600));
    await mongoose.disconnect();
    await mongo.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
