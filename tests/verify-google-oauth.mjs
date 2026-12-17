import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRequire = createRequire(path.join(__dirname, '..', 'server', 'package.json'));

const dotenv = serverRequire('dotenv');
dotenv.config({ path: path.join(__dirname, '..', 'server', '.env') });

const mongoose = serverRequire('mongoose');
const { MongoMemoryServer } = serverRequire('mongodb-memory-server');
const { OAuth2Client } = serverRequire('google-auth-library');

const { default: app } = await import('../server/app.js');
const { User } = await import('../server/models/User.js');
const { LoginHistory } = await import('../server/models/LoginHistory.js');
const { Hackathon } = await import('../server/models/Hackathon.js');

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function parseSetCookies(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const jar = {};
  for (const line of raw) {
    const [pair] = line.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return { raw, jar };
}

(async () => {
  const mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri());
  await Promise.all([User.init(), LoginHistory.init(), Hackathon.init()]);

  // Seed one verified hackathon for bookmark sync test
  const hack = await Hackathon.create({
    title: 'HACKYSY Google Auth Verify Hack',
    slug: 'hackysy-google-auth-verify-hack',
    organizerName: 'HACKYSY QA',
    description: 'Test hackathon',
    sourcePlatform: 'unstop',
    sourceUrl: 'https://unstop.com/hackathons',
    officialRegistrationUrl: 'https://unstop.com/hackathons',
    verified: true,
    isArchived: false,
    registrationDeadline: new Date(Date.now() + 10 * 86400 * 1000),
    eventStartDate: new Date(Date.now() + 15 * 86400 * 1000),
    eventEndDate: new Date(Date.now() + 16 * 86400 * 1000),
  });

  // Pre-seed an existing local email user to verify secure account linking
  await User.create({
    fullName: 'Existing Local Student',
    email: 'linked.student@gmail.com',
    passwordHash: 'hashed-placeholder',
    authProvider: 'local',
    emailVerified: false,
  });

  // Inject temporary test client ID/secret ONLY for automated PKCE/OIDC callback harness
  process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
  process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';

  let mockIdentity = {
    sub: 'google-uid-1001',
    email: 'fresh.student@gmail.com',
    email_verified: true,
    name: 'Aarav Sharma',
    picture: 'https://lh3.googleusercontent.com/a/test-avatar-1',
    nonce: '',
  };

  OAuth2Client.prototype.getToken = async function () {
    return { tokens: { id_token: 'mock-id-token', access_token: 'should-not-store' } };
  };
  OAuth2Client.prototype.verifyIdToken = async function () {
    return { getPayload: () => mockIdentity };
  };

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Google status & unauthorized access check
    const statusRes = await fetch(`${baseUrl}/api/auth/google/status`).then((r) => r.json());
    assert(statusRes.configured === true, 'google/status should report configured=true');

    const unauthSaved = await fetch(`${baseUrl}/api/student/saved`);
    assert(unauthSaved.status === 401, 'unauthenticated /api/student/saved must return 401');

    // 2. Initiate Google OAuth -> verify scopes (openid, email, profile), PKCE S256, state, prompt=select_account
    const initRes = await fetch(`${baseUrl}/api/auth/google?next=/dashboard`, { redirect: 'manual' });
    assert(initRes.status === 302, 'GET /api/auth/google should redirect');
    const authUrl = new URL(initRes.headers.get('location'));
    const scope = authUrl.searchParams.get('scope');
    assert(scope.includes('openid') && scope.includes('email') && scope.includes('profile'), 'must request openid, email, profile only');
    assert(!scope.includes('gmail') && !scope.includes('drive'), 'must not request gmail or drive');
    assert(authUrl.searchParams.get('code_challenge_method') === 'S256', 'must use PKCE S256');
    assert(authUrl.searchParams.get('prompt') === 'select_account', 'must force select_account');
    const state = authUrl.searchParams.get('state');
    const nonce = authUrl.searchParams.get('nonce');
    const txCookies = parseSetCookies(initRes);
    assert(txCookies.raw.some((c) => c.startsWith('hs_oauth_tx=') && c.includes('HttpOnly')), 'hs_oauth_tx must be HttpOnly');

    // 3. Test CSRF state mismatch rejection
    const badStateRes = await fetch(`${baseUrl}/api/auth/google/callback?code=abc&state=wrong-state`, {
      headers: { Cookie: `hs_oauth_tx=${txCookies.jar.hs_oauth_tx}` },
      redirect: 'manual',
    });
    assert(badStateRes.headers.get('location')?.includes('oauth_error=invalid_state'), 'CSRF bad state must fail cleanly');

    // 4. Test user cancellation (?error=access_denied)
    const cancelRes = await fetch(`${baseUrl}/api/auth/google/callback?error=access_denied`, { redirect: 'manual' });
    assert(cancelRes.headers.get('location')?.includes('oauth_error=access_denied'), 'cancelled flow must redirect cleanly');

    // 5. Complete first-time Google registration
    mockIdentity.nonce = nonce;
    const cbRes1 = await fetch(`${baseUrl}/api/auth/google/callback?code=valid-code-1&state=${state}`, {
      headers: { Cookie: `hs_oauth_tx=${txCookies.jar.hs_oauth_tx}` },
      redirect: 'manual',
    });
    assert(cbRes1.status === 302 && cbRes1.headers.get('location')?.endsWith('/dashboard'), 'callback must redirect to /dashboard');
    const sesCookies1 = parseSetCookies(cbRes1);
    assert(sesCookies1.raw.some((c) => c.startsWith('hs_session=') && c.includes('HttpOnly')), 'hs_session must be HttpOnly');
    const cookieHeader1 = `hs_session=${sesCookies1.jar.hs_session}`;

    // Verify cookie persistence & bookmark save
    const sesCheck1 = await fetch(`${baseUrl}/api/auth/session`, { headers: { Cookie: cookieHeader1 } }).then((r) => r.json());
    assert(sesCheck1.authenticated === true && sesCheck1.user.email === 'fresh.student@gmail.com', 'session must restore via HttpOnly cookie');
    assert(sesCheck1.user.loginCount === 1 && sesCheck1.user.authProvider === 'google', 'first Google login count/provider must persist');

    const saveRes = await fetch(`${baseUrl}/api/student/saved/${hack._id}`, {
      method: 'POST',
      headers: { Cookie: cookieHeader1 },
    });
    assert(saveRes.status === 200 || saveRes.status === 201, 'bookmark save via HttpOnly cookie must succeed');

    // 6. Returning user login (no duplicate user created)
    const initRes2 = await fetch(`${baseUrl}/api/auth/google?next=/saved`, { redirect: 'manual' });
    const authUrl2 = new URL(initRes2.headers.get('location'));
    const tx2 = parseSetCookies(initRes2);
    mockIdentity.nonce = authUrl2.searchParams.get('nonce');
    await fetch(`${baseUrl}/api/auth/google/callback?code=valid-code-2&state=${authUrl2.searchParams.get('state')}`, {
      headers: { Cookie: `hs_oauth_tx=${tx2.jar.hs_oauth_tx}` },
      redirect: 'manual',
    });
    const freshCount = await User.countDocuments({ email: 'fresh.student@gmail.com' });
    const freshDoc = await User.findOne({ email: 'fresh.student@gmail.com' }).lean();
    assert(freshCount === 1 && freshDoc.loginCount === 2, 'returning Google login must increment loginCount without duplicate user');

    // 7. Existing local account linking by verified email
    const initRes3 = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' });
    const authUrl3 = new URL(initRes3.headers.get('location'));
    const tx3 = parseSetCookies(initRes3);
    mockIdentity = {
      sub: 'google-uid-linked-2002',
      email: 'linked.student@gmail.com',
      email_verified: true,
      name: 'Existing Local Student',
      picture: 'https://lh3.googleusercontent.com/a/linked-pic',
      nonce: authUrl3.searchParams.get('nonce'),
    };
    await fetch(`${baseUrl}/api/auth/google/callback?code=valid-code-3&state=${authUrl3.searchParams.get('state')}`, {
      headers: { Cookie: `hs_oauth_tx=${tx3.jar.hs_oauth_tx}` },
      redirect: 'manual',
    });
    const linkedDoc = await User.findOne({ email: 'linked.student@gmail.com' }).lean();
    assert(linkedDoc.googleId === 'google-uid-linked-2002' && linkedDoc.authProvider === 'both', 'existing local user must link securely without duplicate');

    // 8. Logout clears hs_session
    const outRes = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookieHeader1 } });
    const outCookies = parseSetCookies(outRes);
    assert(outCookies.raw.some((c) => c.startsWith('hs_session=;') || c.includes('Max-Age=0') || c.includes('1970')), 'logout must clear hs_session cookie');

    const historyCount = await LoginHistory.countDocuments({});
    console.log(JSON.stringify({
      ok: true,
      freshUserLoginCount: freshDoc.loginCount,
      freshUserDuplicateCheck: freshCount,
      linkedProvider: linkedDoc.authProvider,
      loginHistoryRecords: historyCount,
      unauthBlocked: unauthSaved.status,
      scopes: scope,
    }, null, 2));
  } finally {
    server.close();
    await mongoose.disconnect();
    await mem.stop();
  }
})();
