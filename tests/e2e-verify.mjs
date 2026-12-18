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
const { SavedHackathon } = await import(path.join(serverDir, 'models/SavedHackathon.js'));
const { LoginAttempt } = await import(path.join(serverDir, 'models/LoginAttempt.js'));

const TEST_PORT = process.env.TEST_PORT || '5009';
const BASE = `http://localhost:${TEST_PORT}`;

async function api(pathUrl, { method = 'GET', body, token, ip = '10.20.30.40' } = {}) {
  const headers = { 'Content-Type': 'application/json', 'X-Forwarded-For': ip };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${pathUrl}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    // html or non-json
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function main() {
  const dbPath = path.join(serverDir, 'data', 'mongodb');
  fs.mkdirSync(dbPath, { recursive: true });

  const mongo = await MongoMemoryServer.create({
    instance: { dbName: 'hacksphere', dbPath, storageEngine: 'wiredTiger' },
  });
  const mongoUri = mongo.getUri();
  await mongoose.connect(mongoUri);

  const serverProc = spawn('node', ['index.js'], {
    cwd: serverDir,
    env: { ...process.env, MONGODB_URI: mongoUri, PORT: TEST_PORT },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  if (!ready) throw new Error('Server did not start');

  const testSuffix = Date.now();
  const createdUserIds = [];
  const createdHackathonIds = [];

  try {
    // 1. Frontend & Security Headers
    const home = await api('/');
    if (home.status !== 200 || !home.text.includes('HACKYSY')) throw new Error('Frontend / failed');
    if (!home.headers.get('x-content-type-options')) throw new Error('Missing Helmet X-Content-Type-Options header');
    console.log('[PASS] Frontend SPA & Helmet headers');

    // 2. /api/health (no PID/secrets) & /api/metrics auth guard
    const health = await api('/api/health');
    if (health.status !== 200 || health.json.dbConnected !== true || 'pid' in health.json) {
      throw new Error(`Invalid /api/health payload: ${JSON.stringify(health.json)}`);
    }
    const unauthMetrics = await api('/api/metrics');
    if (unauthMetrics.status !== 401) throw new Error('/api/metrics must require auth');
    console.log('[PASS] /api/health & /api/metrics auth guard');

    // 3. NoSQL Injection Protection
    const nosql = await api('/api/auth/login', {
      method: 'POST',
      body: { email: { $ne: '' }, password: { $ne: '' } },
      ip: '10.20.30.41',
    });
    if (nosql.status !== 400) throw new Error(`NoSQL injection should be rejected with 400, got ${nosql.status}`);
    console.log('[PASS] NoSQL injection sanitized & rejected (400)');

    // 4. Student Signup, Duplicate Signup Conflict, Profile Update, Login, Brute Force
    const studentEmail = `e2e_${testSuffix}@btech.in`;
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'E2E BTech Student',
        email: studentEmail,
        password: 'Password@123',
        collegeName: 'COEP Pune',
        branch: 'AI & ML',
        city: 'Pune',
        state: 'Maharashtra',
        skills: ['Python', 'PyTorch'],
      },
    });
    if (reg.status !== 201 || !reg.json.token) throw new Error(`Signup failed: ${JSON.stringify(reg.json)}`);
    const stoken = reg.json.token;
    createdUserIds.push(reg.json.user.id);

    const dupSignup = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Dup', email: studentEmail, password: 'Password@123' },
    });
    if (dupSignup.status !== 409) throw new Error(`Duplicate signup expected 409, got ${dupSignup.status}`);

    const profUpd = await api('/api/auth/profile', {
      method: 'PUT',
      token: stoken,
      body: { collegeName: 'COEP Technological University', skills: 'Python, PyTorch, React' },
    });
    if (profUpd.status !== 200 || profUpd.json.user.collegeName !== 'COEP Technological University') {
      throw new Error('Profile update failed');
    }

    // Student blocked from admin & metrics
    const studentAdminTry = await api('/api/admin/overview', { token: stoken });
    const studentMetricsTry = await api('/api/metrics', { token: stoken });
    if (studentAdminTry.status !== 403 || studentMetricsTry.status !== 403) {
      throw new Error('Student should receive 403 on admin/metrics');
    }
    console.log('[PASS] Student signup, profile update, duplicate conflict (409), and RBAC (403)');

    // 5. Hackathon Search, Featured, Nearby, Pagination (20/page)
    const [feat, nearby, explore] = await Promise.all([
      api('/api/hackathons/featured?limit=9'),
      api('/api/hackathons/nearby?city=Pune&state=Maharashtra&radiusKm=100'),
      api('/api/hackathons?limit=20&page=1'),
    ]);
    if (feat.status !== 200 || nearby.status !== 200 || explore.status !== 200) {
      throw new Error('Hackathon listing endpoints failed');
    }
    const targetHack = feat.json.hackathons[0];
    console.log('[PASS] Featured, Nearby, and Search (20/page)');

    // 5.5 Verify MongoDB Indexes (no duplicate or broken indexes)
    const [uIdx, hIdx, sIdx, rIdx] = await Promise.all([
      User.collection.indexes(),
      Hackathon.collection.indexes(),
      SavedHackathon.collection.indexes(),
      Registration.collection.indexes(),
    ]);
    const hasEmailUnique = uIdx.some((i) => i.key?.email === 1 && i.unique);
    const hasRegUnique = rIdx.some((i) => i.key?.userId === 1 && i.key?.hackathonId === 1 && i.unique);
    const hasSavedUnique = sIdx.some((i) => i.key?.userId === 1 && i.key?.hackathonId === 1 && i.unique);
    const hasGeo2d = hIdx.some((i) => i.key?.geoPoint === '2dsphere');
    if (!hasEmailUnique || !hasRegUnique || !hasSavedUnique || !hasGeo2d) {
      throw new Error('Missing expected MongoDB indexes');
    }
    console.log(`[PASS] Verified MongoDB indexes (Users=${uIdx.length}, Hackathons=${hIdx.length}, Saved=${sIdx.length}, Reg=${rIdx.length})`);

    // 6. Bookmarking & Eligible Registration (201) + Duplicate Rejection (409) + Status Update (200)
    const saveRes = await api(`/api/student/saved/${targetHack._id}`, { method: 'POST', token: stoken });
    if (saveRes.status !== 200 || !saveRes.json.saved) throw new Error('Save failed');

    const reg1 = await api(`/api/student/registrations/${targetHack._id}/self-report`, {
      method: 'POST',
      token: stoken,
      body: { confirmed: true, teamName: 'Alpha' },
    });
    const reg2 = await api(`/api/student/registrations/${targetHack._id}/self-report`, {
      method: 'POST',
      token: stoken,
      body: { confirmed: true, teamName: 'Alpha' },
    });
    const regPut = await api(`/api/student/registrations/${targetHack._id}`, {
      method: 'PUT',
      token: stoken,
      body: { progressStage: 'participating', teamName: 'Alpha' },
    });
    if (
      reg1.status !== 201 ||
      reg2.status !== 409 ||
      regPut.status !== 200 ||
      regPut.json.registration.status !== 'self_reported' ||
      regPut.json.registration.progressStage !== 'participating'
    ) {
      throw new Error(`Registration status check failed: reg1=${reg1.status}, reg2=${reg2.status}, put=${regPut.status}`);
    }

    // 7. Admin Permissions + Expired & Branch Eligibility Backend Validation
    const adminLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@hacksphere.in', password: 'Admin@HackSphere2026' },
      ip: '10.20.30.42',
    });
    if (adminLogin.status !== 200) throw new Error('Admin login failed');
    const atoken = adminLogin.json.token;

    const adminMetrics = await api('/api/metrics', { token: atoken });
    if (adminMetrics.status !== 200 || !adminMetrics.json.database) throw new Error('Admin metrics failed');

    // Create temporary expired hackathon & branch-restricted hackathon to test backend guardrails
    const expiredCreate = await api('/api/hackathons', {
      method: 'POST',
      token: atoken,
      body: {
        title: `Temp Expired ${testSuffix}`,
        organizerName: 'Test Org',
        sourceUrl: 'https://example.com',
        officialRegistrationUrl: 'https://example.com/reg',
        registrationDeadline: '2024-01-01',
        eligibleBranches: ['CSE'],
      },
    });
    createdHackathonIds.push(expiredCreate.json.hackathon._id);

    const branchOnlyCreate = await api('/api/hackathons', {
      method: 'POST',
      token: atoken,
      body: {
        title: `Temp CyberOnly ${testSuffix}`,
        organizerName: 'Test Org',
        sourceUrl: 'https://example.com',
        officialRegistrationUrl: 'https://example.com/reg',
        registrationDeadline: '2027-06-01',
        eligibleBranches: ['Cyber Security'],
      },
    });
    createdHackathonIds.push(branchOnlyCreate.json.hackathon._id);

    const regExpiredAttempt = await api(`/api/student/registrations/${expiredCreate.json.hackathon._id}/self-report`, {
      method: 'POST',
      token: stoken,
      body: { confirmed: true },
    });
    const regIneligibleAttempt = await api(`/api/student/registrations/${branchOnlyCreate.json.hackathon._id}/self-report`, {
      method: 'POST',
      token: stoken,
      body: { confirmed: true },
    });
    if (regExpiredAttempt.status !== 400 || regIneligibleAttempt.status !== 403) {
      throw new Error(
        `Backend eligibility/deadline guard failed: expired=${regExpiredAttempt.status}, branch=${regIneligibleAttempt.status}`
      );
    }
    console.log('[PASS] Backend deadline (400) & branch eligibility (403) guards + Admin metrics (200)');

    // 8. Brute-Force Lockout (5 failures -> 6th returns 429)
    const bfStatuses = [];
    for (let i = 0; i < 6; i++) {
      const r = await api('/api/auth/login', {
        method: 'POST',
        body: { email: studentEmail, password: 'WrongPassword' },
        ip: '10.20.30.99',
      });
      bfStatuses.push(r.status);
    }
    if (bfStatuses[5] !== 429) throw new Error(`Brute-force lockout failed: ${bfStatuses}`);
    console.log('[PASS] Brute-force lockout verified:', bfStatuses);

    // 9. SSRF / Malformed ID / Regional Hub Location Coverage
    const badPortalDoc = await Hackathon.create({
      title: `SSRF Test ${testSuffix}`,
      slug: `ssrf-test-${testSuffix}`,
      description: 'Security SSRF validation test hackathon.',
      organizerName: 'Security Test Org',
      sourcePlatform: 'manual',
      sourceUrl: 'https://example.com',
      officialRegistrationUrl: 'http://127.0.0.1:8080/admin-secret',
      verified: true,
      mode: 'online',
      status: 'open',
      isArchived: false,
    });
    createdHackathonIds.push(badPortalDoc._id);
    const ssrfRes = await api(`/api/hackathons/${badPortalDoc._id}/portal-check`);
    if (ssrfRes.status !== 200 || ssrfRes.json.valid !== false || ssrfRes.json.reachable !== false) {
      throw new Error(`SSRF portal check failed: ${JSON.stringify(ssrfRes.json)}`);
    }

    const hamirpurLoc = await api('/api/location/resolve?city=Hamirpur&state=Himachal%20Pradesh');
    if (hamirpurLoc.status !== 200 || Math.abs(hamirpurLoc.json.location?.lat - 31.6862) > 0.2) {
      throw new Error(`Hamirpur location lookup failed: ${JSON.stringify(hamirpurLoc.json)}`);
    }

    const badAdminPut = await api('/api/admin/hackathons/not-an-object-id', {
      method: 'PUT',
      token: atoken,
      body: { title: 'Test' },
    });
    if (badAdminPut.status !== 400) {
      throw new Error(`Invalid ObjectId should return 400, got ${badAdminPut.status}`);
    }
    console.log('[PASS] SSRF portal guard, Hamirpur hub coords, and sanitized 400 controller validation');
  } finally {
    // Clean up ONLY synthetic test entities created above (preserve all existing data)
    if (createdUserIds.length > 0) {
      await SavedHackathon.deleteMany({ userId: { $in: createdUserIds } });
      await Registration.deleteMany({ userId: { $in: createdUserIds } });
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (createdHackathonIds.length > 0) {
      await Hackathon.deleteMany({ _id: { $in: createdHackathonIds } });
    }
    await LoginAttempt.deleteMany({ key: /^10\.20\.30\./ });

    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 800));
    await mongoose.disconnect();
    await mongo.stop();
  }

  console.log('\nALL PHASE 12 END-TO-END SECURITY & FUNCTIONAL CHECKS PASSED!');
}

main().catch((err) => {
  console.error('E2E VERIFICATION FAILED:', err);
  process.exit(1);
});
