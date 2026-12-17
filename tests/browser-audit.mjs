import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const serverDir = path.join(rootDir, 'server');
const serverRequire = createRequire(path.join(serverDir, 'package.json'));

const { MongoMemoryServer } = serverRequire('mongodb-memory-server');
const mongoose = (await import(path.join(serverDir, 'node_modules/mongoose/index.js'))).default;
const bcrypt = serverRequire('bcryptjs');

const { User } = await import(path.join(serverDir, 'models/User.js'));
const { Hackathon } = await import(path.join(serverDir, 'models/Hackathon.js'));

const RESULTS_DIR = path.join(rootDir, 'test-results');
const SCREENSHOTS_DIR = path.join(RESULTS_DIR, 'screenshots');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const TEST_PORT = Number(process.env.BROWSER_TEST_PORT || 5011);
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

const VIEWPORTS = [
  { name: 'desktop', label: '1440x900', width: 1440, height: 900 },
  { name: 'laptop', label: '1280x800', width: 1280, height: 800 },
  { name: 'tablet', label: '768x1024', width: 768, height: 1024 },
  { name: 'mobile', label: '390x844', width: 390, height: 844 },
  { name: 'small-mobile', label: '360x800', width: 360, height: 800 },
];

function resolveChromeExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [];
  if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else if (process.platform === 'linux') {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser');
  } else if (process.platform === 'win32') {
    const pf = process.env.PROGRAMFILES || 'C:\\Program Files';
    const pf86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
    candidates.push(
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe')
    );
  }
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function launchIsolatedChromeWithCDP() {
  const executablePath = resolveChromeExecutable();
  const cdpPort = Number(process.env.CHROME_CDP_PORT || 9229);
  const tempUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hacksphere-chrome-'));

  if (executablePath) {
    const chromeProc = spawn(
      executablePath,
      [
        '--headless=new',
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${tempUserDataDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        '--disable-dev-shm-usage',
      ],
      { stdio: 'ignore' }
    );

    let cdpInfo = null;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json/version`);
        if (res.ok) {
          cdpInfo = await res.json();
          break;
        }
      } catch {
        // wait for Chrome CDP socket
      }
      await new Promise((r) => setTimeout(r, 250));
    }

    if (cdpInfo) {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`);
      return {
        mode: 'isolated-chrome-cdp',
        executablePath,
        cdpPort,
        cdpBrowser: cdpInfo.Browser || 'Chrome',
        browser,
        cleanup: async () => {
          await browser.close().catch(() => {});
          if (!chromeProc.killed) chromeProc.kill('SIGTERM');
          await new Promise((r) => setTimeout(r, 400));
          try {
            fs.rmSync(tempUserDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
          } catch {
            // ignore OS file lock cleanup delay
          }
        },
      };
    }
    if (!chromeProc.killed) chromeProc.kill('SIGTERM');
  }

  // Fallback to Playwright's supported browser launch mechanism
  const browser = executablePath
    ? await chromium.launch({ executablePath, headless: true })
    : await chromium.launch({ headless: true });

  return {
    mode: 'playwright-launch-fallback',
    executablePath: executablePath || 'playwright-bundled',
    cdpPort: null,
    cdpBrowser: 'Playwright Chromium',
    browser,
    cleanup: async () => {
      await browser.close().catch(() => {});
      try {
        fs.rmSync(tempUserDataDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    },
  };
}

async function seedIsolatedDatabase(uri) {
  await mongoose.connect(uri);
  const adminEmail = 'admin@hacksphere.in';
  const adminPass = 'Admin@HackSphere2026';
  const adminHash = await bcrypt.hash(adminPass, 10);

  await User.create({
    fullName: 'HackSphere Admin',
    email: adminEmail,
    passwordHash: adminHash,
    role: 'admin',
    collegeName: 'HackSphere Verification Team',
    degree: 'B.Tech',
    branch: 'CSE',
    currentYear: 4,
    graduationYear: 2026,
    city: 'Bengaluru',
    state: 'Karnataka',
  });

  const future = (days) => new Date(Date.now() + days * 86400000);
  await Hackathon.insertMany([
    {
      title: 'HackDelhi AI Summit 2027',
      slug: 'hackdelhi-ai-summit-2027',
      organizerName: 'IIT Delhi Innovation Cell',
      organizerType: 'College',
      description: 'Premier B.Tech AI and Systems engineering hackathon hosted in New Delhi.',
      problemStatement: 'Build scalable developer tooling or applied AI systems.',
      theme: 'AI & Systems',
      sourcePlatform: 'devfolio',
      sourceUrl: 'https://devfolio.co/hackathons',
      officialRegistrationUrl: 'https://devfolio.co/hackathons',
      officialWebsiteUrl: 'https://devfolio.co/hackathons',
      verified: true,
      featured: true,
      isArchived: false,
      prizePoolAmount: 500000,
      prizePoolDisplay: '₹5,00,000',
      prizeBreakdown: { first: '₹2,50,000', second: '₹1,50,000', third: '₹1,00,000', otherPrizes: [] },
      mode: 'offline',
      location: { venue: 'IIT Delhi Campus', city: 'New Delhi', state: 'Delhi', country: 'India', lat: 28.545, lng: 77.1926 },
      domains: ['AI/ML', 'Web Development'],
      skills: ['React', 'Python', 'Node.js'],
      registrationDeadline: future(20),
      eventStartDate: future(25),
      eventEndDate: future(27),
      teamMin: 2,
      teamMax: 4,
      lastVerifiedAt: new Date(),
    },
    {
      title: 'Gurugram FinTech Cyber Challenge',
      slug: 'gurugram-fintech-cyber-challenge',
      organizerName: 'CyberGrid Labs',
      organizerType: 'Company',
      description: 'Regional offline cybersecurity and fintech buildathon in Gurugram NCR.',
      theme: 'Cybersecurity',
      sourcePlatform: 'unstop',
      sourceUrl: 'https://unstop.com/hackathons',
      officialRegistrationUrl: 'https://unstop.com/hackathons',
      verified: true,
      featured: true,
      isArchived: false,
      prizePoolAmount: 300000,
      prizePoolDisplay: '₹3,00,000',
      prizeBreakdown: { first: '₹1,50,000', second: '₹1,00,000', third: '₹50,000', otherPrizes: [] },
      mode: 'hybrid',
      location: { venue: 'CyberHub Arena', city: 'Gurugram', state: 'Haryana', country: 'India', lat: 28.4595, lng: 77.0266 },
      domains: ['Cybersecurity', 'Blockchain'],
      skills: ['Security', 'Node.js'],
      registrationDeadline: future(15),
      eventStartDate: future(22),
      eventEndDate: future(23),
      teamMin: 1,
      teamMax: 4,
      lastVerifiedAt: new Date(),
    },
    {
      title: 'Hyderabad GenAI BuildFest',
      slug: 'hyderabad-genai-buildfest',
      organizerName: 'IIIT Hyderabad CIE',
      organizerType: 'College',
      description: 'Offline campus hackathon for B.Tech CSE & AI/ML students in Hyderabad.',
      theme: 'Generative AI',
      sourcePlatform: 'devfolio',
      sourceUrl: 'https://devfolio.co/hackathons',
      officialRegistrationUrl: 'https://devfolio.co/hackathons',
      verified: true,
      featured: true,
      isArchived: false,
      prizePoolAmount: 250000,
      prizePoolDisplay: '₹2,50,000',
      prizeBreakdown: { first: '₹1,25,000', second: '₹75,000', third: '₹50,000', otherPrizes: [] },
      mode: 'offline',
      location: { venue: 'IIIT Hyderabad Auditorium', city: 'Hyderabad', state: 'Telangana', country: 'India', lat: 17.4455, lng: 78.3489 },
      domains: ['AI/ML', 'Data Science'],
      skills: ['PyTorch', 'Python'],
      registrationDeadline: future(18),
      eventStartDate: future(30),
      eventEndDate: future(31),
      teamMin: 2,
      teamMax: 4,
      lastVerifiedAt: new Date(),
    },
    {
      title: 'Jaipur Cloud & DevOps Hack',
      slug: 'jaipur-cloud-devops-hack',
      organizerName: 'MNIT Jaipur Tech',
      organizerType: 'College',
      description: 'Cloud native engineering competition in Jaipur.',
      theme: 'Cloud Computing',
      sourcePlatform: 'unstop',
      sourceUrl: 'https://unstop.com/hackathons',
      officialRegistrationUrl: 'https://unstop.com/hackathons',
      verified: true,
      featured: false,
      isArchived: false,
      prizePoolAmount: 100000,
      prizePoolDisplay: '₹1,00,000',
      mode: 'offline',
      location: { venue: 'MNIT Jaipur', city: 'Jaipur', state: 'Rajasthan', country: 'India', lat: 26.8639, lng: 75.8106 },
      domains: ['Cloud', 'Open Source'],
      skills: ['Docker', 'Kubernetes'],
      registrationDeadline: future(28),
      eventStartDate: future(35),
      eventEndDate: future(36),
      teamMin: 2,
      teamMax: 4,
      lastVerifiedAt: new Date(),
    },
    {
      title: 'Global Open Source AI Sprint',
      slug: 'global-open-source-ai-sprint',
      organizerName: 'OpenStack India',
      organizerType: 'Community',
      description: 'Remote online hackathon open across all B.Tech colleges in India.',
      theme: 'Open Source',
      sourcePlatform: 'devpost',
      sourceUrl: 'https://devpost.com/hackathons',
      officialRegistrationUrl: 'https://devpost.com/hackathons',
      verified: true,
      featured: false,
      isArchived: false,
      prizePoolAmount: 400000,
      prizePoolDisplay: '₹4,00,000',
      mode: 'online',
      location: { venue: 'Online', city: 'Online', state: '', country: 'Global' },
      domains: ['Open Source', 'AI/ML'],
      skills: ['TypeScript', 'React', 'Python'],
      registrationDeadline: future(14),
      eventStartDate: future(19),
      eventEndDate: future(21),
      teamMin: 1,
      teamMax: 4,
      lastVerifiedAt: new Date(),
    },
    {
      title: 'India Online Web3 Builders Cup',
      slug: 'india-online-web3-builders-cup',
      organizerName: 'ChainDevs Collective',
      organizerType: 'Community',
      description: 'Online Web3 and smart contract engineering competition.',
      theme: 'Blockchain',
      sourcePlatform: 'devpost',
      sourceUrl: 'https://devpost.com/hackathons',
      officialRegistrationUrl: 'https://devpost.com/hackathons',
      verified: true,
      featured: false,
      isArchived: false,
      prizePoolAmount: 150000,
      prizePoolDisplay: '₹1,50,000',
      mode: 'online',
      location: { venue: 'Online', city: 'Online', state: '', country: 'India' },
      domains: ['Blockchain', 'Web Development'],
      skills: ['Solidity', 'React'],
      registrationDeadline: future(12),
      eventStartDate: future(20),
      eventEndDate: future(22),
      teamMin: 1,
      teamMax: 4,
      lastVerifiedAt: new Date(),
    },
  ]);

  await mongoose.disconnect();
}

async function inspectDarkThemeOnPage(page, routeName) {
  await page.waitForTimeout(350);
  return page.evaluate((name) => {
    const bodyStyle = getComputedStyle(document.body);
    const rootBg = bodyStyle.backgroundColor;
    const textColor = bodyStyle.color;

    const rgbToLum = (rgbStr) => {
      const m = rgbStr.match(/\d+/g);
      if (!m || m.length < 3) return null;
      const [r, g, b] = m.slice(0, 3).map(Number);
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    };

    const bgLum = rgbToLum(rootBg);
    const txtLum = rgbToLum(textColor);

    // Check major cards/containers for any accidental bright light backgrounds
    const containers = Array.from(document.querySelectorAll('section, article, form, nav, aside, footer, header'));
    const brightContainers = [];
    for (const el of containers) {
      const bg = getComputedStyle(el).backgroundColor;
      const lum = rgbToLum(bg);
      if (lum !== null && lum > 0.7 && el.getBoundingClientRect().height > 30) {
        brightContainers.push({ tag: el.tagName, bg });
      }
    }

    const headings = Array.from(document.querySelectorAll('h1, h2')).slice(0, 3).map((h) => ({
      text: h.textContent?.trim().slice(0, 45),
      color: getComputedStyle(h).color,
    }));

    return {
      routeName: name,
      url: location.pathname + location.search,
      rootBg,
      textColor,
      darkBgOk: bgLum !== null && bgLum < 0.15,
      readableTextOk: txtLum !== null && txtLum > 0.7,
      brightContainerCount: brightContainers.length,
      brightContainers: brightContainers.slice(0, 3),
      headings,
    };
  }, routeName);
}

async function inspectResponsiveAtViewport(page, vp, label) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.waitForTimeout(250);
  return page.evaluate((viewInfo) => {
    const doc = document.documentElement;
    const overflowPx = Math.max(0, doc.scrollWidth - window.innerWidth);
    const header = document.querySelector('header');
    const headerRect = header ? header.getBoundingClientRect() : null;
    const hamburger = document.querySelector('button[aria-label="Toggle Menu"]');
    const hamburgerVisible = hamburger ? getComputedStyle(hamburger).display !== 'none' : false;

    const offenders = [];
    if (overflowPx > 1) {
      for (const el of document.querySelectorAll('section, div, nav, form, table, article')) {
        const rect = el.getBoundingClientRect();
        if (rect.width > window.innerWidth + 2 || rect.right > window.innerWidth + 2) {
          offenders.push({
            tag: el.tagName,
            cls: String(el.className || '').slice(0, 80),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
          });
          if (offenders.length >= 5) break;
        }
      }
    }

    return {
      page: viewInfo.label,
      viewport: viewInfo.vp,
      innerWidth: window.innerWidth,
      scrollWidth: doc.scrollWidth,
      overflowPx,
      noHorizontalOverflow: overflowPx <= 1,
      headerHeight: headerRect ? Math.round(headerRect.height) : 0,
      hamburgerVisible,
      offenders,
    };
  }, { vp: vp.label, label });
}

async function main() {
  const report = {
    executedAt: new Date().toISOString(),
    phase1_chromeSetup: null,
    phase2_darkTheme: [],
    phase3_nearbyGeolocation: {},
    phase4_responsive: [],
    consoleErrors: [],
    pageErrors: [],
    checklistUpdates: {},
  };

  const mongo = await MongoMemoryServer.create({ instance: { dbName: 'hacksphere_browser_audit' } });
  const mongoUri = mongo.getUri();
  await seedIsolatedDatabase(mongoUri);

  const serverProc = spawn('node', ['index.js'], {
    cwd: serverDir,
    env: { ...process.env, MONGODB_URI: mongoUri, PORT: String(TEST_PORT), DISABLE_RATE_LIMIT: 'true' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE_URL}/api/health`);
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  if (!ready) throw new Error('Test server failed to start on port ' + TEST_PORT);

  const chromeSession = await launchIsolatedChromeWithCDP();
  report.phase1_chromeSetup = {
    mode: chromeSession.mode,
    executablePath: chromeSession.executablePath,
    cdpPort: chromeSession.cdpPort,
    cdpBrowser: chromeSession.cdpBrowser,
  };

  try {
    // =========================================================================
    // CONTEXT 1: Geolocation GRANTED (New Delhi coordinates 28.6139, 77.2090)
    // =========================================================================
    const ctxGranted = await chromeSession.browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: 'dark',
      geolocation: { latitude: 28.6139, longitude: 77.2090 },
      permissions: ['geolocation'],
    });
    const page = await ctxGranted.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') report.consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      report.pageErrors.push(err.message);
    });

    // 1. Homepage check + Screenshot (Desktop 1440x900)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    try {
      await page.waitForSelector('h1', { timeout: 10000 });
    } catch (e) {
      const html = await page.content();
      console.error('Debug H1 missing:', { consoleErrors: report.consoleErrors, pageErrors: report.pageErrors, htmlSnippet: html.slice(0, 600) });
      throw e;
    }
    report.phase2_darkTheme.push(await inspectDarkThemeOnPage(page, 'Homepage (/)'));

    // Verify Light/Dark Theme toggle + localStorage persistence after reload
    await page.locator('button[aria-label="Switch to Light Mode"]').first().click();
    await page.waitForTimeout(300);
    await page.reload({ waitUntil: 'networkidle' });
    const lightPersist = await page.evaluate(() => ({
      stored: localStorage.getItem('hacksphere_theme'),
      bg: getComputedStyle(document.body).backgroundColor,
      color: getComputedStyle(document.body).color,
    }));
    report.phase2_lightModePersistence = lightPersist;
    await page.locator('button[aria-label="Switch to Dark Mode"]').first().click();
    await page.waitForTimeout(300);

    // Phase 3A: Verify Geolocation NOT requested silently before click, then click Detect My Location
    const promptBannerBeforeClick = await page.locator('#nearby').getByText(/Allow device location detection/i).isVisible();
    await page.locator('#nearby button:has-text("Detect My Location")').click();
    await page.waitForTimeout(800);

    const nearbyMetricsGranted = await page.evaluate(() => {
      const sec = document.getElementById('nearby');
      const text = sec ? sec.innerText : '';
      const distMatches = [...text.matchAll(/(\d+(?:\.\d+)?)\s*km away/gi)].map((m) => Number(m[1]));
      const sortedAsc = distMatches.every((v, i, arr) => i === 0 || arr[i - 1] <= v);
      const hasOnlineSeparateHeading = /Top Online Hackathons Open Anywhere/i.test(text);
      const hasLeaflet = Boolean(sec?.querySelector('.leaflet-container'));
      return {
        hasDetectedBadge: /Detected Location:/i.test(text),
        distanceCount: distMatches.length,
        distancesKm: distMatches,
        sortedAsc,
        hasOnlineSeparateHeading,
        hasLeaflet,
      };
    });
    report.phase3_nearbyGeolocation.grantedDesktop = {
      promptBannerShownBeforeClick: promptBannerBeforeClick,
      ...nearbyMetricsGranted,
    };

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'desktop-home.png'), fullPage: false });

    // Responsive check across all 5 viewports on Homepage
    for (const vp of VIEWPORTS) {
      const resVp = await inspectResponsiveAtViewport(page, vp, 'Homepage');
      if (vp.width < 1024 && resVp.hamburgerVisible) {
        await page.locator('button[aria-label="Toggle Menu"]').click();
        await page.waitForTimeout(150);
        resVp.mobileDrawerOpens = await page.locator('header').getByText('Featured Hackathons').isVisible();
        await page.locator('button[aria-label="Toggle Menu"]').click();
      }
      report.phase4_responsive.push(resVp);
    }
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-home-360.png'), fullPage: false });

    // 2. Hackathon Details Page check + responsive check + screenshot
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/hackathons/hackdelhi-ai-summit-2027`, { waitUntil: 'networkidle' });
    report.phase2_darkTheme.push(await inspectDarkThemeOnPage(page, 'Hackathon Details'));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'desktop-details.png') });
    for (const vp of VIEWPORTS) {
      report.phase4_responsive.push(await inspectResponsiveAtViewport(page, vp, 'Hackathon Details'));
    }

    // 3. Auth Login + Signup dark theme + responsive check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/auth`, { waitUntil: 'networkidle' });
    report.phase2_darkTheme.push(await inspectDarkThemeOnPage(page, 'Student Login'));
    await page.getByRole('button', { name: /Student Sign Up/i }).click();
    report.phase2_darkTheme.push(await inspectDarkThemeOnPage(page, 'Student Signup'));

    // Sign up real test student via browser UI!
    const ts = Date.now();
    await page.fill('input[placeholder="Aarav Sharma"]', 'Browser Audit Student');
    await page.fill('input[placeholder="aarav@cse.edu"]', `browser_${ts}@cse.edu`);
    await page.fill('input[placeholder="••••••••"]', 'Password@123');
    await page.fill('input[placeholder="IIIT Hyderabad / NIT Trichy"]', 'NIT Delhi');
    await page.fill('input[placeholder="Bengaluru"]', 'New Delhi');
    await page.fill('input[placeholder="Karnataka"]', 'Delhi');
    await page.getByRole('button', { name: /Create B\.Tech Student Account/i }).click();
    await page.waitForURL(`${BASE_URL}/`);

    // Bookmark a card in browser UI & check Saved Hackathons page
    await page.locator('article button[aria-label*="bookmark" i], article button[aria-label*="Save hackathon" i]').first().click();
    await page.waitForTimeout(400);

    // 4. Student Dashboard, Saved Hackathons, and Profile (College Autocomplete + Location)
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    report.phase2_darkTheme.push(await inspectDarkThemeOnPage(page, 'Student Dashboard'));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'desktop-student-dashboard.png') });
    for (const vp of [VIEWPORTS[0], VIEWPORTS[2], VIEWPORTS[3]]) {
      const vpRes = await inspectResponsiveAtViewport(page, vp, 'Student Dashboard');
      report.phase4_responsive.push(vpRes);
      if (vp.name === 'tablet') {
        await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'tablet-dashboard-768.png') });
      }
      if (vp.name === 'mobile') {
        await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-dashboard-390.png') });
      }
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/saved`, { waitUntil: 'networkidle' });
    report.phase2_darkTheme.push(await inspectDarkThemeOnPage(page, 'Bookmarks (/saved)'));
    const savedVisible = await page.getByText('Saved Hackathons (1)').isVisible();

    await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle' });
    report.phase2_darkTheme.push(await inspectDarkThemeOnPage(page, 'Profile (/profile)'));

    // Test College Autocomplete ("NIT" -> Hyderabad campus) & Detect My Location in Profile
    await page.getByRole('button', { name: /Detect My Location/i }).click();
    await page.waitForTimeout(500);
    const collegeInput = page.locator('input[placeholder*="NIT, IIT"]');
    await collegeInput.click();
    await collegeInput.fill('IIIT Hyderabad');
    await page.waitForTimeout(400);
    const iiitSuggestion = page.locator('button:has-text("IIIT) Hyderabad")').first();
    await iiitSuggestion.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    const autocompleteShown = await iiitSuggestion.isVisible();
    if (autocompleteShown) {
      await iiitSuggestion.click();
    }
    await page.getByRole('button', { name: /Save College Profile/i }).click();
    await page.waitForTimeout(600);

    // Reload Homepage -> verify Nearby Hackathons now anchors on student's COLLEGE LOCATION (IIIT Hyderabad)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    const collegeRefBannerVisible = await page
      .locator('#nearby')
      .getByText(/Distances calculated from your College:/i)
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    report.phase3_nearbyGeolocation.collegeAnchoredAfterSave = {
      savedBookmarkPersisted: savedVisible,
      collegeAutocompleteWorked: autocompleteShown,
      collegeRefBannerVisible,
    };

    // 5. Log out & Admin Dashboard check + screenshot
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    // Clear auth via localStorage then log in as admin
    await page.evaluate(() => localStorage.removeItem('hacksphere_token'));
    await page.goto(`${BASE_URL}/auth`, { waitUntil: 'networkidle' });
    await page.fill('input[placeholder="student@college.edu"]', 'admin@hacksphere.in');
    await page.fill('input[placeholder="Enter your password"]', 'Admin@HackSphere2026');
    await page.getByRole('button', { name: /Login to HackSphere/i }).click();
    await page.waitForURL(`${BASE_URL}/admin`);
    await page.waitForTimeout(500);
    report.phase2_darkTheme.push(await inspectDarkThemeOnPage(page, 'Admin Dashboard (/admin)'));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'desktop-admin.png') });
    for (const vp of [VIEWPORTS[0], VIEWPORTS[2], VIEWPORTS[3]]) {
      report.phase4_responsive.push(await inspectResponsiveAtViewport(page, vp, 'Admin Dashboard'));
    }

    await ctxGranted.close();

    // =========================================================================
    // CONTEXT 2: Geolocation DENIED + Manual Location Entry Fallback Check
    // =========================================================================
    const ctxDenied = await chromeSession.browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: [],
    });
    // Simulate explicit browser permission denial error callback (code: 1) cleanly in page script
    await ctxDenied.addInitScript(() => {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition(_success, error) {
            error({ code: 1, message: 'User denied Geolocation' });
          },
        },
      });
    });
    const deniedPage = await ctxDenied.newPage();
    await deniedPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await deniedPage.locator('#nearby button:has-text("Detect My Location")').click();
    await deniedPage.waitForTimeout(500);

    const deniedBannerVisible = await deniedPage
      .locator('#nearby')
      .getByText(/Location permission denied or unavailable/i)
      .isVisible();
    // Enter manual city "Jaipur" + PIN "302017" + verify Jaipur event appears with distance
    await deniedPage.locator('#nearby input[placeholder*="Pune"]').fill('Jaipur');
    await deniedPage.locator('#nearby input[placeholder*="411001"]').fill('302017');
    await deniedPage.locator('#nearby button[type="submit"]').click();
    await deniedPage
      .locator('#nearby')
      .getByText('Jaipur Cloud & DevOps Hack')
      .waitFor({ state: 'visible', timeout: 8000 })
      .catch(() => {});
    const manualJaipurFound = await deniedPage.locator('#nearby').getByText('Jaipur Cloud & DevOps Hack').isVisible();
    await deniedPage.screenshot({ path: path.join(SCREENSHOTS_DIR, 'mobile-nearby-denied-manual-390.png') });

    report.phase3_nearbyGeolocation.deniedFallbackMobile = {
      deniedBannerVisible,
      manualJaipurFound,
    };

    await ctxDenied.close();

    // Evaluate Pass/Fail rigorously from collected evidence
    const item1Pass =
      report.phase2_darkTheme.length === 8 &&
      report.phase2_darkTheme.every((r) => r.darkBgOk && r.readableTextOk && r.brightContainerCount === 0);

    const item4Pass =
      report.phase3_nearbyGeolocation.grantedDesktop.promptBannerShownBeforeClick &&
      report.phase3_nearbyGeolocation.grantedDesktop.hasDetectedBadge &&
      report.phase3_nearbyGeolocation.grantedDesktop.sortedAsc &&
      report.phase3_nearbyGeolocation.grantedDesktop.hasOnlineSeparateHeading &&
      report.phase3_nearbyGeolocation.collegeAnchoredAfterSave.collegeAutocompleteWorked &&
      report.phase3_nearbyGeolocation.collegeAnchoredAfterSave.collegeRefBannerVisible &&
      report.phase3_nearbyGeolocation.deniedFallbackMobile.deniedBannerVisible &&
      report.phase3_nearbyGeolocation.deniedFallbackMobile.manualJaipurFound;

    const overflowFailures = report.phase4_responsive.filter((r) => !r.noHorizontalOverflow);
    const item12Pass = overflowFailures.length === 0;

    report.checklistUpdates = {
      item1_darkTheme: item1Pass ? 'PASS' : 'FAIL',
      item4_nearbyGeo: item4Pass ? 'PASS' : 'FAIL',
      item12_responsive: item12Pass ? 'PASS' : 'FAIL',
      overflowFailureCount: overflowFailures.length,
    };

    fs.writeFileSync(path.join(RESULTS_DIR, 'browser-audit-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report.checklistUpdates, null, 2));
    console.log('Overflow failures:', JSON.stringify(overflowFailures, null, 2));
    console.log('Bright containers:', JSON.stringify(report.phase2_darkTheme.filter((d) => d.brightContainerCount > 0), null, 2));
    console.log('Console/Page errors:', { consoleErrors: report.consoleErrors, pageErrors: report.pageErrors });

    if (!item1Pass || !item4Pass || !item12Pass) {
      process.exitCode = 1;
    }
  } finally {
    await chromeSession.cleanup();
    await mongoose.disconnect().catch(() => {});
    if (!serverProc.killed) serverProc.kill('SIGTERM');
    await mongo.stop();
  }
}

main().catch((err) => {
  console.error('Browser Audit Failed:', err);
  process.exit(1);
});
