import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const serverDir = path.join(rootDir, 'server');
const serverRequire = createRequire(path.join(serverDir, 'package.json'));

const { MongoMemoryServer } = serverRequire('mongodb-memory-server');
const mongoose = serverRequire('mongoose');

const { Hackathon } = await import(path.join(serverDir, 'models/Hackathon.js'));
const { Organizer } = await import(path.join(serverDir, 'models/Organizer.js'));
const { User } = await import(path.join(serverDir, 'models/User.js'));
const { Registration } = await import(path.join(serverDir, 'models/Registration.js'));

const TEST_PORT = process.env.REG_BROWSER_PORT || '5014';
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function main() {
  // Stub external organizer portal HTTP server for deterministic new-tab + reachable/503 tests
  const portalServer = http.createServer((req, res) => {
    if (req.url === '/down') {
      res.writeHead(503, { 'Content-Type': 'text/plain' });
      res.end('Organizer Portal Temporarily Down');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body><h1>Official Organizer Registration Portal</h1></body></html>');
  });
  await new Promise((resolve) => portalServer.listen(0, '127.0.0.1', resolve));
  const portalPort = portalServer.address().port;
  const portalOkUrl = `http://127.0.0.1:${portalPort}/apply`;
  const portalDownUrl = `http://127.0.0.1:${portalPort}/down`;

  const mongo = await MongoMemoryServer.create({ instance: { dbName: 'hacksphere_reg_browser_test' } });
  const uri = mongo.getUri();
  await mongoose.connect(uri);
  await Promise.all([User.syncIndexes(), Hackathon.syncIndexes(), Registration.syncIndexes()]);

  const org = await Organizer.create({ name: 'Unstop Organizer', slug: 'unstop-org', type: 'Company' });
  const [activeHack, expiredHack, badUrlHack, downPortalHack] = await Promise.all([
    Hackathon.create({
      title: 'Open Official Portal Hackathon',
      slug: 'open-official-portal-hack',
      description: 'Active hackathon for browser registration verification.',
      organizerId: org._id,
      organizerName: 'Unstop Organizer',
      sourceUrl: portalOkUrl,
      officialRegistrationUrl: portalOkUrl,
      verified: true,
      featured: true,
      isArchived: false,
      status: 'open',
      prizePoolAmount: 100000,
      prizePoolDisplay: '₹1,00,000',
      registrationDeadline: new Date(Date.now() + 14 * 86400_000),
      eligibleBranches: ['CSE', 'IT'],
    }),
    Hackathon.create({
      title: 'Expired Deadline Hackathon',
      slug: 'expired-deadline-hack',
      description: 'Expired hackathon test.',
      organizerId: org._id,
      organizerName: 'Unstop Organizer',
      sourceUrl: portalOkUrl,
      officialRegistrationUrl: portalOkUrl,
      verified: true,
      isArchived: true,
      status: 'expired',
      registrationDeadline: new Date(Date.now() - 86400_000),
      eligibleBranches: ['CSE'],
    }),
    Hackathon.create({
      title: 'Invalid URL Hackathon',
      slug: 'invalid-url-hack',
      description: 'Invalid registration URL test.',
      organizerId: org._id,
      organizerName: 'Unstop Organizer',
      sourceUrl: portalOkUrl,
      officialRegistrationUrl: 'not-a-valid-url',
      verified: true,
      isArchived: false,
      status: 'open',
      registrationDeadline: new Date(Date.now() + 14 * 86400_000),
      eligibleBranches: ['CSE'],
    }),
    Hackathon.create({
      title: 'Unreachable Portal Hackathon',
      slug: 'unreachable-portal-hack',
      description: 'Unavailable external portal test.',
      organizerId: org._id,
      organizerName: 'Unstop Organizer',
      sourceUrl: portalOkUrl,
      officialRegistrationUrl: portalDownUrl,
      verified: true,
      isArchived: false,
      status: 'open',
      registrationDeadline: new Date(Date.now() + 14 * 86400_000),
      eligibleBranches: ['CSE'],
    }),
  ]);

  const srv = spawn('node', ['index.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      MONGODB_URI: uri,
      PORT: TEST_PORT,
      CLIENT_URL: BASE_URL,
      DISABLE_RATE_LIMIT: 'true',
    },
    stdio: 'ignore',
  });

  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE_URL}/api/health`);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }

  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. UNAUTHENTICATED USER FLOW
    await page.goto(`${BASE_URL}/hackathons/${activeHack.slug}`, { waitUntil: 'networkidle' });
    const unauthBadge = await page.getByTestId('registration-status-badge').textContent();
    assert(unauthBadge?.includes('Not Registered'), `Expected Not Registered for logged-out user, got ${unauthBadge}`);

    // Register Now opens official URL in a new tab even while logged out
    const [newTabUnauth] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: 'Register Now' }).first().click(),
    ]);
    await newTabUnauth.waitForLoadState('domcontentloaded');
    assert(newTabUnauth.url() === portalOkUrl, `Expected new tab at ${portalOkUrl}, got ${newTabUnauth.url()}`);
    await newTabUnauth.close();

    // Returning to app never marks user as registered
    await page.bringToFront();
    const afterReturnUnauth = await page.getByTestId('registration-status-badge').textContent();
    assert(afterReturnUnauth?.includes('Not Registered'), 'Logged-out return must remain Not Registered');

    // Clicking Mark as Registered while logged out redirects to /auth
    await page.getByRole('button', { name: 'Mark as Registered' }).first().click();
    await page.waitForURL(/\/auth/);

    // 2. SIGN UP & AUTHENTICATED USER FLOW
    await page.getByRole('button', { name: 'Student Sign Up' }).click();
    await page.getByPlaceholder('Aarav Sharma').fill('Browser Reg Tester');
    await page.getByPlaceholder('aarav@cse.edu').fill('reg_browser_user@test.edu');
    await page.getByPlaceholder('••••••••').fill('Password@123');
    await page.getByPlaceholder('IIIT Hyderabad / NIT Trichy').fill('IIT Delhi');
    await page.getByPlaceholder('Bengaluru').fill('New Delhi');
    await page.getByPlaceholder('Karnataka').fill('Delhi');
    await page.getByRole('button', { name: 'Create B.Tech Student Account' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/auth'));

    await page.goto(`${BASE_URL}/hackathons/${activeHack.slug}`, { waitUntil: 'networkidle' });
    const authInitialBadge = await page.getByTestId('registration-status-badge').textContent();
    assert(authInitialBadge?.includes('Not Registered'), `Expected Not Registered before click, got ${authInitialBadge}`);

    // Click Register Now -> opens external portal in new tab & records ONLY link_visited
    const [newTabAuth] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: 'Register Now' }).first().click(),
    ]);
    await newTabAuth.waitForLoadState('domcontentloaded');
    assert(newTabAuth.url() === portalOkUrl, 'Authenticated Register Now should open official URL in new tab');
    await newTabAuth.close();
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));

    await page.waitForFunction(
      () => document.querySelector('[data-testid="registration-status-badge"]')?.textContent?.includes('Registration Link Visited')
    );

    // Visit Dashboard -> Registered Events KPI must be 0 (+1 link visited)
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /My Registrations/i }).click();
    await page.waitForSelector('text=Registration Link Visited');
    const dashHeader = await page.locator('h1').first().textContent();
    assert(dashHeader?.includes('0 Confirmed'), `Expected 0 Confirmed on dashboard before user confirmation, got ${dashHeader}`);

    // Reload dashboard -> Registration Link Visited persists
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /My Registrations/i }).click();
    await page.waitForSelector('text=Registration Link Visited');

    // Go back to Hackathon Details and click "Mark as Registered" -> Confirmation Modal
    await page.goto(`${BASE_URL}/hackathons/${activeHack.slug}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Mark as Registered' }).first().click();
    await page.waitForSelector('[role="dialog"]');
    const modalText = await page.locator('[role="dialog"]').textContent();
    assert(
      modalText?.includes('Have you successfully completed your registration'),
      'Confirmation modal must ask whether registration was completed on official portal'
    );

    await page.locator('#confirm-reg-team').fill('CodeAlpha');
    await page.getByRole('button', { name: 'Yes, Mark as Registered' }).click();

    await page.waitForFunction(
      () => document.querySelector('[data-testid="registration-status-badge"]')?.textContent?.includes('Self-Reported Registration')
    );

    // Reload details page -> persists as Self-Reported Registration
    await page.reload({ waitUntil: 'networkidle' });
    const persistedBadge = await page.getByTestId('registration-status-badge').textContent();
    assert(persistedBadge?.includes('Self-Reported Registration'), `Expected Self-Reported Registration after reload, got ${persistedBadge}`);

    // Log out and log back in -> status still persists in DB & Dashboard
    await page.request.post(`${BASE_URL}/api/auth/logout`);
    await page.evaluate(() => localStorage.removeItem('hacksphere_token'));
    await page.goto(`${BASE_URL}/auth`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('student@college.edu').fill('reg_browser_user@test.edu');
    await page.getByPlaceholder('Enter your password').fill('Password@123');
    await page.getByRole('button', { name: 'Login to HACKYSY' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/auth'));

    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /My Registrations/i }).click();
    await page.waitForSelector('text=Self-Reported Registration');

    // 3. EDGE CASES: EXPIRED DEADLINE, INVALID URL, UNAVAILABLE PORTAL
    await page.goto(`${BASE_URL}/hackathons/${expiredHack.slug}`, { waitUntil: 'networkidle' });
    const closedBtn = page.getByRole('button', { name: /Registration Closed/i }).first();
    assert(await closedBtn.isDisabled(), 'Expired hackathon Register button must be disabled');

    await page.goto(`${BASE_URL}/hackathons/${badUrlHack.slug}`, { waitUntil: 'networkidle' });
    const invalidBtn = page.getByRole('button', { name: /Official Link Unavailable/i }).first();
    assert(await invalidBtn.isDisabled(), 'Invalid URL Register button must be disabled');

    await page.goto(`${BASE_URL}/hackathons/${downPortalHack.slug}`, { waitUntil: 'networkidle' });
    const [downTab] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: 'Register Now' }).first().click(),
    ]);
    await downTab.close();
    await page.waitForSelector('text=Official Event Website or Original Source');
    assert(pageErrors.length === 0, `Unexpected browser page errors: ${pageErrors.join(' | ')}`);

    console.log(
      JSON.stringify(
        {
          ok: true,
          unauthenticatedNewTabOpened: true,
          unauthenticatedNotRegisteredPreserved: true,
          loggedOutMarkRegisteredRedirectedToAuth: true,
          authenticatedClickRecordedLinkVisitedOnly: true,
          confirmationDialogVerified: true,
          selfReportedPersistedAfterReloadAndRelogin: true,
          expiredAndInvalidUrlsDisabledGracefully: true,
        },
        null,
        2
      )
    );
  } finally {
    await browser.close();
    srv.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 500));
    portalServer.close();
    await mongoose.disconnect();
    await mongo.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
