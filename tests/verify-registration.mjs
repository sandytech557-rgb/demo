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
const { migrateLegacyRegistrations } = await import(path.join(serverDir, 'services/registrationService.js'));

const TEST_PORT = process.env.TEST_PORT || '5009';
const TEST_WEBHOOK_SECRET = 'test-organizer-webhook-secret-2026';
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
    env: {
      ...process.env,
      MONGODB_URI: uri,
      PORT: TEST_PORT,
      ORGANIZER_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
      DISABLE_RATE_LIMIT: 'true',
    },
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
    // Seed 1 test organizer + active + expired + cyber-only + invalid-URL hackathons
    const org = await Organizer.create({ name: 'Test Org', slug: 'test-org', type: 'College' });
    const [activeHack, expiredHack, cyberHack, badUrlHack] = await Promise.all([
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
      Hackathon.create({
        title: 'Test Invalid URL Hackathon',
        slug: 'test-badurl-hack',
        description: 'Invalid registration URL check',
        organizerId: org._id,
        organizerName: 'Test Org',
        sourceUrl: 'https://example.com',
        officialRegistrationUrl: 'javascript:alert(1)',
        verified: true,
        isArchived: false,
        status: 'open',
        registrationDeadline: new Date(Date.now() + 14 * 86400_000),
        eligibleBranches: ['CSE'],
      }),
    ]);

    // Create 3 distinct test students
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
    const sC = await api('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Student C', email: 'student_c@test.edu', password: 'Password@123', branch: 'CSE' },
      ip: '10.88.1.12',
    });
    if (sA.status !== 201 || sB.status !== 201 || sC.status !== 201) throw new Error('Test student signup failed');

    // Test 1: Unconfirmed automatic POST must be rejected (400), and spoofing 'verified' rejected (403)
    const unconfirmedAuto = await api(`/api/student/registrations/${activeHack._id}`, {
      method: 'POST',
      token: sA.json.token,
      body: { status: 'registered' },
    });
    const spoofVerified = await api(`/api/student/registrations/${activeHack._id}/self-report`, {
      method: 'POST',
      token: sA.json.token,
      body: { confirmed: true, status: 'verified' },
    });

    // Test 2: Record link visit -> status = 'link_visited' (registeredAt = null), then visit again -> visitCount = 2
    const visit1 = await api(`/api/student/registrations/${activeHack._id}/visit`, {
      method: 'POST',
      token: sA.json.token,
      body: {},
    });
    const visit2 = await api(`/api/student/registrations/${activeHack._id}/visit`, {
      method: 'POST',
      token: sA.json.token,
      body: {},
    });

    // Test 3: Explicit confirmation promotes 'link_visited' -> 'self_reported' (200), then duplicate is 409
    const regA1 = await api(`/api/student/registrations/${activeHack._id}/self-report`, {
      method: 'POST',
      token: sA.json.token,
      body: { confirmed: true, teamName: 'Team A' },
    });
    const regA2 = await api(`/api/student/registrations/${activeHack._id}/self-report`, {
      method: 'POST',
      token: sA.json.token,
      body: { confirmed: true, teamName: 'Team A' },
    });
    // Visiting link again MUST NOT downgrade self_reported back to link_visited
    const visitAfterConfirm = await api(`/api/student/registrations/${activeHack._id}/visit`, {
      method: 'POST',
      token: sA.json.token,
      body: {},
    });

    // Test 4: Send 10 simultaneous self-report requests for Student B on same hackathon
    const simPromises = Array.from({ length: 10 }, (_, idx) =>
      api(`/api/student/registrations/${activeHack._id}/self-report`, {
        method: 'POST',
        token: sB.json.token,
        body: { confirmed: true, teamName: 'Team B' },
        ip: `10.88.2.${idx + 1}`,
      })
    );
    const simResults = await Promise.all(simPromises);
    const sim201 = simResults.filter((r) => r.status === 201).length;
    const sim409 = simResults.filter((r) => r.status === 409).length;

    // Test 5: Authentic organizer webhook verification vs unauthorized webhook & student downgrade block
    const badWebhook = await api('/api/webhooks/organizer-registration', {
      method: 'POST',
      body: { hackathonId: activeHack._id, email: 'student_b@test.edu', referenceId: 'ORG-999' },
    });
    const goodWebhookRes = await fetch(`${BASE}/api/webhooks/organizer-registration`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Organizer-Secret': TEST_WEBHOOK_SECRET,
      },
      body: JSON.stringify({
        hackathonId: activeHack._id,
        email: 'student_b@test.edu',
        referenceId: 'UNSTOP-CONF-2026-001',
        provider: 'unstop',
      }),
    });
    const goodWebhookStatus = goodWebhookRes.status;
    const goodWebhookJson = await goodWebhookRes.json();
    const downgradeVerifiedAttempt = await api(`/api/student/registrations/${activeHack._id}`, {
      method: 'PUT',
      token: sB.json.token,
      body: { status: 'link_visited' },
    });

    // Test 6: Check MongoDB records (only 1 for B, 1 for A -> 2 total for activeHack)
    const countA = await Registration.countDocuments({ userId: sA.json.user.id, hackathonId: activeHack._id });
    const countB = await Registration.countDocuments({ userId: sB.json.user.id, hackathonId: activeHack._id });
    const totalForHack = await Registration.countDocuments({ hackathonId: activeHack._id });

    // Test 7: Guardrails + Portal Check
    const unauth = await api(`/api/student/registrations/${activeHack._id}/self-report`, {
      method: 'POST',
      body: { confirmed: true },
    });
    const unauthVisit = await api(`/api/student/registrations/${activeHack._id}/visit`, { method: 'POST' });
    const expired = await api(`/api/student/registrations/${expiredHack._id}/self-report`, {
      method: 'POST',
      token: sA.json.token,
      body: { confirmed: true },
    });
    const ineligible = await api(`/api/student/registrations/${cyberHack._id}/self-report`, {
      method: 'POST',
      token: sA.json.token,
      body: { confirmed: true },
    });
    const badUrl = await api(`/api/student/registrations/${badUrlHack._id}/visit`, {
      method: 'POST',
      token: sA.json.token,
    });
    const badPortalCheck = await api(`/api/hackathons/${badUrlHack._id}/portal-check`);

    // Test 8: Legacy false-registration migration preserves all rows without deleting legitimate ones
    await Registration.collection.insertMany([
      {
        userId: new mongoose.Types.ObjectId(sC.json.user.id),
        hackathonId: expiredHack._id,
        status: 'registered',
        teamName: '',
        notes: '',
        registeredAt: new Date(Date.now() - 86400_000),
        createdAt: new Date(Date.now() - 86400_000),
        updatedAt: new Date(Date.now() - 86400_000),
      },
      {
        userId: new mongoose.Types.ObjectId(sC.json.user.id),
        hackathonId: cyberHack._id,
        status: 'registered',
        teamName: 'LegitTeam',
        notes: 'Had team code',
        registeredAt: new Date(Date.now() - 86400_000),
        createdAt: new Date(Date.now() - 86400_000),
        updatedAt: new Date(Date.now() - 86400_000),
      },
      {
        userId: new mongoose.Types.ObjectId(sC.json.user.id),
        hackathonId: activeHack._id,
        status: 'clicked_official',
        registeredAt: new Date(Date.now() - 86400_000),
        createdAt: new Date(Date.now() - 86400_000),
        updatedAt: new Date(Date.now() - 86400_000),
      },
    ]);
    const migReport = await migrateLegacyRegistrations();
    const sCExpired = await Registration.findOne({ userId: sC.json.user.id, hackathonId: expiredHack._id }).lean();
    const sCCyber = await Registration.findOne({ userId: sC.json.user.id, hackathonId: cyberHack._id }).lean();
    const sCActive = await Registration.findOne({ userId: sC.json.user.id, hackathonId: activeHack._id }).lean();

    const summary = {
      unconfirmedAuto400: unconfirmedAuto.status,
      spoofVerified403: spoofVerified.status,
      visit1: { status: visit1.status, state: visit1.json.registration?.status, count: visit1.json.registration?.visitCount },
      visit2: { status: visit2.status, state: visit2.json.registration?.status, count: visit2.json.registration?.visitCount },
      studentAFirst: { status: regA1.status, state: regA1.json.registration?.status },
      studentADuplicate: { status: regA2.status, error: regA2.json.error },
      visitAfterConfirmState: visitAfterConfirm.json.registration?.status,
      studentB10Simultaneous: { created201: sim201, conflict409: sim409 },
      webhook: {
        unauth401: badWebhook.status,
        verified200: goodWebhookStatus,
        verifiedStatus: goodWebhookJson.registration?.status,
        downgradeBlocked403: downgradeVerifiedAttempt.status,
      },
      mongoCounts: { studentA: countA, studentB: countB, totalForHackathon: totalForHack },
      guardrails: {
        unauth401: unauth.status,
        unauthVisit401: unauthVisit.status,
        expired400: expired.status,
        ineligible403: ineligible.status,
        badUrl400: badUrl.status,
        badPortalValid: badPortalCheck.json?.valid,
      },
      migration: {
        ...migReport,
        autoClickMigratedTo: sCExpired?.status,
        autoClickNeedsReview: sCExpired?.needsReview,
        manualTeamPreservedAs: sCCyber?.status,
        clickedOfficialMigratedTo: sCActive?.status,
      },
    };

    if (
      unconfirmedAuto.status !== 400 ||
      spoofVerified.status !== 403 ||
      visit1.status !== 201 ||
      visit1.json.registration?.status !== 'link_visited' ||
      visit1.json.registration?.registeredAt !== null ||
      visit2.json.registration?.visitCount !== 2 ||
      regA1.status !== 200 ||
      regA1.json.registration?.status !== 'self_reported' ||
      regA2.status !== 409 ||
      visitAfterConfirm.json.registration?.status !== 'self_reported' ||
      sim201 !== 1 ||
      sim409 !== 9 ||
      badWebhook.status !== 401 ||
      goodWebhookStatus !== 200 ||
      goodWebhookJson.registration?.status !== 'verified' ||
      downgradeVerifiedAttempt.status !== 403 ||
      countA !== 1 ||
      countB !== 1 ||
      totalForHack !== 2 ||
      unauth.status !== 401 ||
      unauthVisit.status !== 401 ||
      expired.status !== 400 ||
      ineligible.status !== 403 ||
      badUrl.status !== 400 ||
      badPortalCheck.json?.valid !== false ||
      migReport.correctedAutoRegistered !== 1 ||
      migReport.preservedSelfReported !== 1 ||
      migReport.convertedVisits !== 1 ||
      sCExpired?.status !== 'link_visited' ||
      sCExpired?.needsReview !== true ||
      sCCyber?.status !== 'self_reported' ||
      sCActive?.status !== 'link_visited'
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
