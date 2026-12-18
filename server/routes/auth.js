import express from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../models/User.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { LoginHistory } from '../models/LoginHistory.js';
import {
  getCookieOptions,
  invalidateUserAuthCache,
  JWT_SECRET,
  optionalAuth,
  requireAuth,
  SESSION_COOKIE_NAME,
  signToken,
} from '../middleware/auth.js';
import { geocodeLocation } from '../utils/geo.js';
import { isValidEmail } from '../utils/validate.js';
import { comparePasswordAsync, hashPasswordAsync } from '../utils/passwordWorker.js';
import {
  checkBruteForceLockout,
  clearLoginFailures,
  recordLoginFailure,
} from '../middleware/rateLimiter.js';
import { handleRouteError } from '../utils/errorHandler.js';

const router = express.Router();
const OAUTH_TX_COOKIE = 'hs_oauth_tx';

function getGoogleConfig() {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

function resolveRequestOrigin(req) {
  const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const fwdProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  if (fwdHost) return `${fwdProto}://${fwdHost}`;
  const host = String(req.headers.host || '');
  if (/localhost:5001|127\.0\.0\.1:5001/.test(host) && String(req.headers.referer || '').includes('localhost:5173')) {
    return 'http://localhost:5173';
  }
  if (host) return `${fwdProto}://${host}`;
  return (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
}

function sanitizeNextPath(rawNext) {
  const next = String(rawNext || '/')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (!/^\/(?![/\\])/.test(next) || next.includes('\\')) return '/';
  try {
    const parsed = new URL(next, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return '/';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

function extractClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim().slice(0, 64);
}

async function recordSuccessfulLogin(user, provider, req) {
  const updated = await User.findByIdAndUpdate(
    user._id,
    {
      $set: { lastLoginAt: new Date() },
      $inc: { loginCount: 1 },
    },
    { new: true }
  );
  await LoginHistory.create({
    userId: user._id,
    email: user.email,
    provider,
    googleId: provider === 'google' ? user.googleId || '' : '',
    ipAddress: extractClientIp(req),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 250),
    loggedInAt: new Date(),
  }).catch(() => {});
  return updated || user;
}

function sanitizeUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    avatar: user.avatar || '',
    authProvider: user.authProvider || 'local',
    emailVerified: Boolean(user.emailVerified),
    lastLoginAt: user.lastLoginAt || null,
    loginCount: user.loginCount || 0,
    role: user.role,
    collegeName: user.collegeName,
    universityName: user.universityName || '',
    collegeWebsite: user.collegeWebsite || '',
    degree: user.degree,
    branch: user.branch,
    currentYear: user.currentYear,
    graduationYear: user.graduationYear,
    city: user.city,
    state: user.state,
    pinCode: user.pinCode,
    skills: user.skills || [],
    githubUrl: user.githubUrl,
    linkedinUrl: user.linkedinUrl,
    locationPermission: user.locationPermission || 'prompt',
    deviceLocation: user.deviceLocation || null,
    locationPreference: user.locationPreference,
    createdAt: user.createdAt,
  };
}

router.post('/register', async (req, res) => {
  try {
    const {
      fullName: rawFullName,
      name,
      email,
      password,
      collegeName = '',
      degree = 'B.Tech',
      branch = 'CSE',
      currentYear = 3,
      graduationYear = 2027,
      city = '',
      state = '',
      pinCode = '',
      latitude: rawLat = null,
      longitude: rawLng = null,
      locationPermission = 'prompt',
      deviceLocation = null,
      skills = [],
      githubUrl: rawGithub = '',
      github = '',
      linkedinUrl: rawLinkedin = '',
      linkedin = '',
    } = req.body;

    const fullName = rawFullName ?? name;
    const githubUrl = rawGithub || github;
    const linkedinUrl = rawLinkedin || linkedin;

    if (!fullName?.trim() || !isValidEmail(email) || !password || password.length < 6) {
      return res.status(400).json({
        error: 'Full name, valid email, and a password of at least 6 characters are required.',
      });
    }

    const existing = await User.findOne({ email: email.trim().toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPasswordAsync(password, 10);

    let geo = null;
    const hasExplicitCoords =
      rawLat !== null && rawLng !== null && rawLat !== '' && rawLng !== '' && !Number.isNaN(Number(rawLat)) && !Number.isNaN(Number(rawLng));
    if (hasExplicitCoords) {
      geo = { lat: Number(rawLat), lng: Number(rawLng), city, state, pinCode };
    } else if (city || state || pinCode) {
      geo = await geocodeLocation({ city, state, pinCode });
    }

    const parsedSkills = Array.isArray(skills)
      ? skills.map((s) => s.trim()).filter(Boolean)
      : String(skills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const user = await User.create({
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: 'student',
      collegeName: collegeName.trim(),
      degree: degree.trim() || 'B.Tech',
      branch: branch.trim() || 'CSE',
      currentYear: Number(currentYear) || 3,
      graduationYear: Number(graduationYear) || 2027,
      city: (geo?.city || city).trim(),
      state: (geo?.state || state).trim(),
      pinCode: (geo?.pinCode || pinCode).trim(),
      skills: parsedSkills,
      githubUrl: githubUrl.trim(),
      linkedinUrl: linkedinUrl.trim(),
      locationPermission: ['prompt', 'granted', 'denied', 'unavailable', 'manual'].includes(locationPermission)
        ? locationPermission
        : 'prompt',
      ...(deviceLocation && typeof deviceLocation === 'object' ? { deviceLocation } : {}),
      locationPreference: {
        city: (geo?.city || city).trim(),
        state: (geo?.state || state).trim(),
        pinCode: (geo?.pinCode || pinCode).trim(),
        lat: geo?.lat || null,
        lng: geo?.lng || null,
        radiusKm: 100,
        autoDetect: true,
      },
    });

    const cleanPin = (geo?.pinCode || pinCode).trim();
    if (collegeName.trim() && (geo?.city || city).trim() && (geo?.state || state).trim() && /^\d{6}$/.test(cleanPin)) {
      await StudentProfile.findOneAndUpdate(
        { userId: user._id },
        {
          $set: {
            userId: user._id,
            fullName: user.fullName,
            collegeName: user.collegeName,
            collegeCity: (geo?.city || city).trim(),
            collegeState: (geo?.state || state).trim(),
            collegePincode: cleanPin,
            course: user.degree,
            branch: user.branch,
            currentYear: `${user.currentYear}${['st', 'nd', 'rd', 'th'][user.currentYear - 1] || 'th'}`,
            studentEmail: user.email,
            latitude: geo?.lat ?? null,
            longitude: geo?.lng ?? null,
            locationPermission: user.locationPermission,
            ...(deviceLocation && typeof deviceLocation === 'object' ? { deviceLocation } : {}),
          },
        },
        { upsert: true, new: true }
      ).catch(() => {});
    }

    const loggedUser = await recordSuccessfulLogin(user, 'local', req);
    const token = signToken(loggedUser);
    res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions(req));
    res.status(201).json({ token, user: sanitizeUser(loggedUser) });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    return handleRouteError(res, err, 'Registration failed.');
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }

    const lockout = await checkBruteForceLockout(req, email);
    if (lockout.locked) {
      res.set('Retry-After', String(lockout.retryAfterSec));
      return res.status(429).json({
        error: `Too many failed login attempts. Try again in ${Math.ceil(lockout.retryAfterSec / 60)} minute(s).`,
      });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).maxTimeMS(3500).lean();
    if (!user) {
      await recordLoginFailure(req, email);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.passwordHash) {
      return res.status(400).json({
        error: 'This account uses Google Sign-In. Please click "Continue with Google".',
      });
    }

    const valid = await comparePasswordAsync(password, user.passwordHash);
    if (!valid) {
      await recordLoginFailure(req, email);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await clearLoginFailures(req, email);
    const loggedUser = await recordSuccessfulLogin(user, 'local', req);
    const token = signToken(loggedUser);
    res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions(req));
    res.json({ token, user: sanitizeUser(loggedUser) });
  } catch (err) {
    return handleRouteError(res, err, 'Login failed.');
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions(req, 0));
  res.json({ loggedOut: true });
});

router.get('/google/status', (_req, res) => {
  const { configured } = getGoogleConfig();
  res.set('Cache-Control', 'no-store');
  res.json({ configured });
});

router.get('/google', (req, res) => {
  const origin = resolveRequestOrigin(req);
  const nextPath = sanitizeNextPath(req.query.next);
  const { clientId, clientSecret, configured } = getGoogleConfig();

  if (!configured) {
    return res.redirect(`${origin}/auth?oauth_error=google_not_configured`);
  }

  const redirectUri = (process.env.GOOGLE_CALLBACK_URL || `${origin}/api/auth/google/callback`).trim();
  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  const txToken = jwt.sign(
    { state, nonce, codeVerifier, nextPath, redirectUri, origin },
    JWT_SECRET,
    { expiresIn: '10m' }
  );
  res.cookie(OAUTH_TX_COOKIE, txToken, getCookieOptions(req, 10 * 60 * 1000));

  const oauthClient = new OAuth2Client(clientId, clientSecret, redirectUri);
  const authUrl = oauthClient.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  return res.redirect(authUrl);
});

router.get('/google/callback', async (req, res) => {
  const fallbackOrigin = resolveRequestOrigin(req);
  let tx = null;

  try {
    const rawTxCookie = req.cookies?.[OAUTH_TX_COOKIE];
    res.clearCookie(OAUTH_TX_COOKIE, getCookieOptions(req, 0));

    if (req.query.error) {
      return res.redirect(`${fallbackOrigin}/auth?oauth_error=${encodeURIComponent(String(req.query.error))}`);
    }

    if (!rawTxCookie) {
      return res.redirect(`${fallbackOrigin}/auth?oauth_error=session_expired`);
    }

    tx = jwt.verify(rawTxCookie, JWT_SECRET);
    const targetOrigin = tx.origin || fallbackOrigin;

    const returnedState = String(req.query.state || '');
    const expectedState = String(tx.state || '');
    if (
      !returnedState ||
      !expectedState ||
      returnedState.length !== expectedState.length ||
      !crypto.timingSafeEqual(Buffer.from(returnedState), Buffer.from(expectedState))
    ) {
      return res.redirect(`${targetOrigin}/auth?oauth_error=invalid_state`);
    }

    const code = String(req.query.code || '');
    if (!code) {
      return res.redirect(`${targetOrigin}/auth?oauth_error=missing_code`);
    }

    const { clientId, clientSecret, configured } = getGoogleConfig();
    if (!configured) {
      return res.redirect(`${targetOrigin}/auth?oauth_error=google_not_configured`);
    }

    const oauthClient = new OAuth2Client(clientId, clientSecret, tx.redirectUri);
    const { tokens } = await oauthClient.getToken({
      code,
      codeVerifier: tx.codeVerifier,
      redirect_uri: tx.redirectUri,
    });

    if (!tokens?.id_token) {
      return res.redirect(`${targetOrigin}/auth?oauth_error=missing_id_token`);
    }

    const ticket = await oauthClient.verifyIdToken({
      idToken: tokens.id_token,
      audience: clientId,
    });
    const payload = ticket.getPayload();

    if (!payload?.sub || !payload?.email || payload.email_verified !== true || payload.nonce !== tx.nonce) {
      return res.redirect(`${targetOrigin}/auth?oauth_error=unverified_identity`);
    }

    const normalizedEmail = String(payload.email).trim().toLowerCase();
    const googleId = String(payload.sub);
    const picture = String(payload.picture || '').trim();
    const displayName = String(payload.name || normalizedEmail.split('@')[0]).trim();
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@hacksphere.in').trim().toLowerCase();

    let user = await User.findOne({ googleId });
    if (!user) {
      user = await User.findOne({ email: normalizedEmail });
      if (user) {
        user.googleId = googleId;
        user.authProvider = user.passwordHash ? 'both' : 'google';
        user.emailVerified = true;
        if (picture && (!user.avatar || user.avatar.includes('googleusercontent.com'))) {
          user.avatar = picture;
        }
        if (!user.fullName && displayName) {
          user.fullName = displayName;
        }
        await user.save();
      } else {
        user = await User.create({
          fullName: displayName,
          email: normalizedEmail,
          googleId,
          avatar: picture,
          authProvider: 'google',
          emailVerified: true,
          role: normalizedEmail === adminEmail ? 'admin' : 'student',
        });
      }
    } else {
      let dirty = false;
      if (picture && user.avatar !== picture) {
        user.avatar = picture;
        dirty = true;
      }
      if (!user.emailVerified) {
        user.emailVerified = true;
        dirty = true;
      }
      if (dirty) await user.save();
    }

    invalidateUserAuthCache(user._id);
    const loggedUser = await recordSuccessfulLogin(user, 'google', req);
    const sessionJwt = signToken(loggedUser);
    res.cookie(SESSION_COOKIE_NAME, sessionJwt, getCookieOptions(req));

    return res.redirect(`${targetOrigin}${sanitizeNextPath(tx.nextPath)}`);
  } catch {
    const errOrigin = tx?.origin || fallbackOrigin;
    return res.redirect(`${errOrigin}/auth?oauth_error=google_auth_failed`);
  }
});

router.get('/session', optionalAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!req.user) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({ authenticated: true, user: sanitizeUser(req.user) });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const {
      fullName,
      collegeName,
      degree,
      branch,
      currentYear,
      graduationYear,
      city,
      state,
      pinCode,
      skills,
      githubUrl,
      linkedinUrl,
      locationPreference,
    } = req.body;

    if (fullName !== undefined) user.fullName = fullName.trim();
    if (collegeName !== undefined) user.collegeName = collegeName.trim();
    if (degree !== undefined) user.degree = degree.trim() || 'B.Tech';
    if (branch !== undefined) user.branch = branch.trim();
    if (currentYear !== undefined) user.currentYear = Number(currentYear);
    if (graduationYear !== undefined) user.graduationYear = Number(graduationYear);
    if (city !== undefined) user.city = city.trim();
    if (state !== undefined) user.state = state.trim();
    if (pinCode !== undefined) user.pinCode = pinCode.trim();
    if (githubUrl !== undefined) user.githubUrl = githubUrl.trim();
    if (linkedinUrl !== undefined) user.linkedinUrl = linkedinUrl.trim();

    if (skills !== undefined) {
      user.skills = Array.isArray(skills)
        ? skills.map((s) => s.trim()).filter(Boolean)
        : String(skills)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
    }

    if (locationPreference || city !== undefined || state !== undefined || pinCode !== undefined) {
      const prefCity = locationPreference?.city ?? user.city;
      const prefState = locationPreference?.state ?? user.state;
      const prefPin = locationPreference?.pinCode ?? user.pinCode;
      let lat = locationPreference?.lat ?? user.locationPreference?.lat ?? null;
      let lng = locationPreference?.lng ?? user.locationPreference?.lng ?? null;

      if (prefCity || prefState || prefPin) {
        const geo = await geocodeLocation({ city: prefCity, state: prefState, pinCode: prefPin });
        if (geo) {
          lat = geo.lat;
          lng = geo.lng;
        }
      }

      user.locationPreference = {
        city: prefCity || '',
        state: prefState || '',
        pinCode: prefPin || '',
        lat,
        lng,
        radiusKm: Number(locationPreference?.radiusKm ?? user.locationPreference?.radiusKm ?? 100),
        autoDetect: locationPreference?.autoDetect ?? user.locationPreference?.autoDetect ?? true,
      };
    }

    await user.save();
    invalidateUserAuthCache(user._id);
    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update profile.' });
  }
});

export default router;
