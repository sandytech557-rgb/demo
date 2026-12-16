import express from 'express';
import { User } from '../models/User.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { invalidateUserAuthCache, requireAuth, signToken } from '../middleware/auth.js';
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

function sanitizeUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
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

    const token = signToken(user);
    res.status(201).json({ token, user: sanitizeUser(user) });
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

    const valid = await comparePasswordAsync(password, user.passwordHash);
    if (!valid) {
      await recordLoginFailure(req, email);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await clearLoginFailures(req, email);
    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    return handleRouteError(res, err, 'Login failed.');
  }
});

router.post('/logout', (_req, res) => {
  res.json({ loggedOut: true });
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
