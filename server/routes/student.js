import express from 'express';
import mongoose from 'mongoose';
import { SavedHackathon } from '../models/SavedHackathon.js';
import { Registration } from '../models/Registration.js';
import { Hackathon } from '../models/Hackathon.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { requireAuth, invalidateUserAuthCache } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/rateLimiter.js';
import { appCache } from '../utils/cache.js';
import { geocodeLocation } from '../utils/geo.js';
import { recordFailedRegistration } from '../utils/metrics.js';
import { handleRouteError } from '../utils/errorHandler.js';

const router = express.Router();

async function getHackathonEligibilityMeta(hackathonId) {
  const { value } = await appCache.getOrSet(`hackathons:meta:${hackathonId}`, 30_000, async () =>
    Hackathon.findById(hackathonId)
      .select('verified isArchived status registrationDeadline eventEndDate eligibleBranches')
      .maxTimeMS(3500)
      .lean()
  );
  return value;
}

function normalizeBranch(b = '') {
  return String(b).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isStudentBranchEligible(studentBranch, eligibleBranches = []) {
  if (!Array.isArray(eligibleBranches) || eligibleBranches.length === 0) return true;
  if (!studentBranch) return true;
  const normalizedStudent = normalizeBranch(studentBranch);
  const aliases = {
    cse: ['cse', 'computerscience', 'computerscienceengineering', 'cs', 'csallied'],
    it: ['it', 'informationtechnology', 'cse', 'csallied'],
    aiml: ['aiml', 'ai', 'ml', 'artificialintelligence', 'machinelearning', 'cse', 'csallied'],
    datascience: ['datascience', 'ds', 'ai', 'aiml', 'cse', 'csallied'],
    cybersecurity: ['cybersecurity', 'cyber', 'infosec', 'cse', 'csallied'],
    csallied: ['csallied', 'cse', 'it', 'aiml', 'datascience', 'cybersecurity'],
  };
  const studentSet = new Set([normalizedStudent, ...(aliases[normalizedStudent] || [])]);

  for (const allowed of eligibleBranches) {
    const normAllowed = normalizeBranch(allowed);
    if (!normAllowed || normAllowed.includes('all') || normAllowed.includes('any')) return true;
    if (studentSet.has(normAllowed)) return true;
  }
  return false;
}

router.use(requireAuth);

router.get('/saved', async (req, res) => {
  try {
    const items = await SavedHackathon.find({ userId: req.user._id })
      .populate('hackathonId')
      .sort({ createdAt: -1 })
      .maxTimeMS(3500)
      .lean();
    const hackathons = items.filter((i) => i.hackathonId).map((i) => ({ ...i.hackathonId, savedAt: i.createdAt }));
    res.json({ hackathons, ids: hackathons.map((h) => String(h._id)) });
  } catch (err) {
    return handleRouteError(res, err, 'Could not load saved hackathons.');
  }
});

router.post('/saved/:hackathonId', writeLimiter, async (req, res) => {
  try {
    const { hackathonId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(hackathonId)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }

    const meta = await getHackathonEligibilityMeta(hackathonId);
    if (!meta) return res.status(404).json({ error: 'Hackathon not found.' });

    try {
      await SavedHackathon.findOneAndUpdate(
        { userId: req.user._id, hackathonId },
        { $setOnInsert: { userId: req.user._id, hackathonId }, $set: { notes: String(req.body?.notes || '').slice(0, 500) } },
        { upsert: true, new: true, maxTimeMS: 3500 }
      );
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }

    res.json({ saved: true, hackathonId });
  } catch (err) {
    return handleRouteError(res, err, 'Could not save hackathon.');
  }
});

router.delete('/saved/:hackathonId', writeLimiter, async (req, res) => {
  try {
    const { hackathonId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(hackathonId)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }
    await SavedHackathon.deleteOne({ userId: req.user._id, hackathonId }).maxTimeMS(3500);
    res.json({ saved: false, hackathonId });
  } catch (err) {
    return handleRouteError(res, err, 'Could not remove bookmark.');
  }
});

router.get('/registrations', async (req, res) => {
  try {
    const regs = await Registration.find({ userId: req.user._id })
      .populate('hackathonId')
      .sort({ registeredAt: -1 })
      .maxTimeMS(3500)
      .lean();
    res.json({
      registrations: regs.filter((r) => r.hackathonId),
    });
  } catch (err) {
    return handleRouteError(res, err, 'Could not load registrations.');
  }
});

router.post('/registrations/:hackathonId', writeLimiter, async (req, res) => {
  try {
    const { hackathonId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(hackathonId)) {
      recordFailedRegistration();
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }

    const meta = await getHackathonEligibilityMeta(hackathonId);
    if (!meta) {
      recordFailedRegistration();
      return res.status(404).json({ error: 'Hackathon not found.' });
    }
    if (!meta.verified) {
      recordFailedRegistration();
      return res.status(400).json({ error: 'This hackathon is pending verification and cannot accept registrations.' });
    }

    const effectiveDeadline = meta.registrationDeadline || meta.eventEndDate;
    if (meta.isArchived || meta.status === 'expired' || (effectiveDeadline && new Date(effectiveDeadline) < new Date())) {
      recordFailedRegistration();
      return res.status(400).json({ error: 'Registration deadline has passed for this hackathon.' });
    }

    if (!isStudentBranchEligible(req.user.branch, meta.eligibleBranches)) {
      recordFailedRegistration();
      return res.status(403).json({
        error: `Your branch (${req.user.branch}) is not listed among eligible branches (${meta.eligibleBranches.join(', ')}).`,
      });
    }

    const allowedStatuses = ['clicked_official', 'registered', 'participating', 'submitted'];
    const { status = 'registered', teamName = '', notes = '' } = req.body || {};
    const normalizedStatus = allowedStatuses.includes(status) ? status : 'registered';
    const cleanTeamName = String(teamName).slice(0, 100);
    const cleanNotes = String(notes).slice(0, 500);

    // Atomic insert enforced by unique compound index { userId: 1, hackathonId: 1 }
    try {
      const reg = await Registration.create({
        userId: req.user._id,
        hackathonId,
        status: normalizedStatus,
        teamName: cleanTeamName,
        notes: cleanNotes,
        registeredAt: new Date(),
      });
      return res.status(201).json({ registration: reg, message: 'Registration confirmed.' });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({
          error: 'You are already registered for this hackathon.',
        });
      }
      throw err;
    }
  } catch (err) {
    recordFailedRegistration();
    return handleRouteError(res, err, 'Could not confirm hackathon registration in database.');
  }
});

router.put('/registrations/:hackathonId', writeLimiter, async (req, res) => {
  try {
    const { hackathonId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(hackathonId)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }
    const allowedStatuses = ['clicked_official', 'registered', 'participating', 'submitted'];
    const { status, teamName, notes } = req.body || {};
    const updates = {};
    if (status !== undefined) {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid registration status.' });
      }
      updates.status = status;
    }
    if (teamName !== undefined) updates.teamName = String(teamName).slice(0, 100);
    if (notes !== undefined) updates.notes = String(notes).slice(0, 500);

    const reg = await Registration.findOneAndUpdate(
      { userId: req.user._id, hackathonId },
      { $set: updates },
      { new: true, maxTimeMS: 3500 }
    );
    if (!reg) {
      return res.status(404).json({ error: 'Registration record not found.' });
    }
    res.json({ registration: reg });
  } catch (err) {
    return handleRouteError(res, err, 'Could not update registration.');
  }
});

router.delete('/registrations/:hackathonId', writeLimiter, async (req, res) => {
  try {
    const { hackathonId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(hackathonId)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }
    await Registration.deleteOne({ userId: req.user._id, hackathonId }).maxTimeMS(3500);
    res.json({ removed: true });
  } catch (err) {
    return handleRouteError(res, err, 'Could not remove registration.');
  }
});

router.get('/notifications', async (req, res) => {
  try {
    const now = new Date();
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [savedDocs, regDocs] = await Promise.all([
      SavedHackathon.find({ userId: req.user._id }).populate('hackathonId', 'title slug registrationDeadline organizerName prizePoolDisplay isArchived').maxTimeMS(3500).lean(),
      Registration.find({ userId: req.user._id }).populate('hackathonId', 'title slug registrationDeadline eventStartDate organizerName isArchived').maxTimeMS(3500).lean(),
    ]);

    const notifications = [];

    for (const item of savedDocs) {
      const h = item.hackathonId;
      if (!h || h.isArchived || !h.registrationDeadline) continue;
      const dl = new Date(h.registrationDeadline);
      if (dl >= now && dl <= soon) {
        notifications.push({
          id: `saved-deadline-${h._id}`,
          type: 'deadline',
          title: `Closing soon: ${h.title}`,
          message: `Saved hackathon deadline is ${dl.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.`,
          link: `/hackathons/${h.slug || h._id}`,
          date: h.registrationDeadline,
        });
      }
    }

    for (const reg of regDocs) {
      const h = reg.hackathonId;
      if (!h) continue;
      notifications.push({
        id: `reg-status-${reg._id}`,
        type: 'registration',
        title: `Registered: ${h.title}`,
        message: `Status: ${reg.status} • Organized by ${h.organizerName}`,
        link: `/hackathons/${h.slug || h._id}`,
        date: reg.registeredAt,
      });
    }

    notifications.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    res.json({ notifications: notifications.slice(0, 15) });
  } catch (err) {
    return handleRouteError(res, err, 'Could not load notifications.');
  }
});

router.get('/recommendations', async (req, res) => {
  try {
    const skills = Array.isArray(req.user.skills) ? req.user.skills : [];
    const city = req.user.locationPreference?.city || req.user.city || '';
    const query = { verified: true, isArchived: false };
    const orClauses = [];
    if (skills.length > 0) {
      const rxList = skills.slice(0, 5).map((s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
      orClauses.push({ skills: { $in: rxList } }, { domains: { $in: rxList } });
    }
    if (city) {
      orClauses.push({ 'location.city': new RegExp(city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') });
    }
    if (orClauses.length > 0) {
      query.$or = orClauses;
    }

    const hackathons = await Hackathon.find(query)
      .select('title slug organizerName organizerType prizePoolAmount prizePoolDisplay prizeBreakdown registrationDeadline eventStartDate mode location teamMin teamMax verified featured domains')
      .sort({ prizePoolAmount: -1, registrationDeadline: 1 })
      .limit(6)
      .maxTimeMS(3500)
      .lean();

    res.json({ hackathons });
  } catch (err) {
    return handleRouteError(res, err, 'Could not load recommendations.');
  }
});

// GET /api/student/college-profile — Load saved StudentProfile (without creating duplicate rows)
router.get('/college-profile', async (req, res) => {
  try {
    const profile = await StudentProfile.findOne({ userId: req.user._id }).maxTimeMS(3500).lean();
    res.json({
      profile: profile || null,
      fallbackUser: {
        fullName: req.user.fullName || '',
        collegeName: req.user.collegeName || '',
        collegeCity: req.user.city || '',
        collegeState: req.user.state || '',
        collegePincode: req.user.pinCode || '',
        course: req.user.degree || 'B.Tech',
        branch: req.user.branch || 'CSE',
        currentYear: `${req.user.currentYear || 3}${['st', 'nd', 'rd', 'th'][((req.user.currentYear || 3) - 1)] || 'th'}`,
        studentEmail: req.user.email || '',
      },
    });
  } catch (err) {
    return handleRouteError(res, err, 'Could not load college profile.');
  }
});

async function saveCollegeProfileHandler(req, res) {
  try {
    const {
      fullName,
      collegeName,
      collegeCity,
      collegeState,
      collegePincode,
      course = 'B.Tech',
      branch = 'CSE',
      currentYear = '3rd',
      collegeWebsite = '',
      studentEmail = '',
      universityName = '',
      latitude: rawLat,
      longitude: rawLng,
      locationPermission,
      deviceLocation,
    } = req.body || {};

    if (!String(fullName || '').trim() || !String(collegeName || '').trim()) {
      return res.status(400).json({ error: 'Full Name and College / University Name are required.' });
    }
    if (!String(collegeCity || '').trim() || !String(collegeState || '').trim()) {
      return res.status(400).json({ error: 'College City and College State are required.' });
    }
    const cleanPin = String(collegePincode || '').trim();
    if (!/^\d{6}$/.test(cleanPin)) {
      return res.status(400).json({ error: 'College PIN code must be a valid 6-digit number.' });
    }

    const cleanWebsite = String(collegeWebsite || '').trim();
    if (cleanWebsite && !/^https?:\/\/.+/i.test(cleanWebsite)) {
      return res.status(400).json({ error: 'College website must be a valid http(s) URL.' });
    }

    const cleanStudentEmail = String(studentEmail || '').trim().toLowerCase();
    if (cleanStudentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanStudentEmail)) {
      return res.status(400).json({ error: 'Student email format is invalid.' });
    }

    // Resolve coordinates strictly from COLLEGE location (never copy residential device coordinates silently)
    let resolvedLat = rawLat !== undefined && rawLat !== null && rawLat !== '' ? Number(rawLat) : null;
    let resolvedLng = rawLng !== undefined && rawLng !== null && rawLng !== '' ? Number(rawLng) : null;
    if (
      resolvedLat == null ||
      resolvedLng == null ||
      Number.isNaN(resolvedLat) ||
      Number.isNaN(resolvedLng)
    ) {
      const geo = await geocodeLocation({
        city: String(collegeCity).trim(),
        state: String(collegeState).trim(),
        pinCode: cleanPin,
      });
      if (geo) {
        resolvedLat = geo.lat;
        resolvedLng = geo.lng;
      } else {
        resolvedLat = null;
        resolvedLng = null;
      }
    }

    const allowedPermissions = ['prompt', 'granted', 'denied', 'unavailable', 'manual'];
    const updateDoc = {
      userId: req.user._id,
      fullName: String(fullName).trim(),
      collegeName: String(collegeName).trim(),
      collegeCity: String(collegeCity).trim(),
      collegeState: String(collegeState).trim(),
      collegePincode: cleanPin,
      course: String(course).trim() || 'B.Tech',
      branch: String(branch).trim() || 'CSE',
      currentYear: String(currentYear).trim() || '3rd',
      collegeWebsite: cleanWebsite,
      studentEmail: cleanStudentEmail,
      universityName: String(universityName || '').trim(),
      latitude: resolvedLat,
      longitude: resolvedLng,
    };

    if (allowedPermissions.includes(locationPermission)) {
      updateDoc.locationPermission = locationPermission;
    }
    if (deviceLocation && typeof deviceLocation === 'object') {
      updateDoc.deviceLocation = {
        country: String(deviceLocation.country || '').trim().slice(0, 80),
        state: String(deviceLocation.state || '').trim().slice(0, 80),
        city: String(deviceLocation.city || '').trim().slice(0, 80),
        district: String(deviceLocation.district || '').trim().slice(0, 80),
        pinCode: String(deviceLocation.pinCode || '').trim().slice(0, 12),
        latitude:
          deviceLocation.latitude != null && !Number.isNaN(Number(deviceLocation.latitude))
            ? Number(deviceLocation.latitude)
            : null,
        longitude:
          deviceLocation.longitude != null && !Number.isNaN(Number(deviceLocation.longitude))
            ? Number(deviceLocation.longitude)
            : null,
        detectedAt: new Date(),
      };
    }

    const profile = await StudentProfile.findOneAndUpdate(
      { userId: req.user._id },
      { $set: updateDoc },
      { upsert: true, new: true, runValidators: true, maxTimeMS: 3500 }
    );

    const parsedYearNum = parseInt(String(currentYear), 10);
    await User.updateOne(
      { _id: req.user._id },
      {
        $set: {
          fullName: updateDoc.fullName,
          collegeName: updateDoc.collegeName,
          universityName: updateDoc.universityName,
          collegeWebsite: updateDoc.collegeWebsite,
          degree: updateDoc.course,
          branch: updateDoc.branch,
          ...(Number.isFinite(parsedYearNum) && parsedYearNum >= 1 && parsedYearNum <= 5
            ? { currentYear: parsedYearNum }
            : {}),
          city: updateDoc.collegeCity,
          state: updateDoc.collegeState,
          pinCode: updateDoc.collegePincode,
          ...(updateDoc.locationPermission ? { locationPermission: updateDoc.locationPermission } : {}),
          ...(updateDoc.deviceLocation ? { deviceLocation: updateDoc.deviceLocation } : {}),
          'locationPreference.city': updateDoc.collegeCity,
          'locationPreference.state': updateDoc.collegeState,
          'locationPreference.pinCode': updateDoc.collegePincode,
          'locationPreference.lat': resolvedLat,
          'locationPreference.lng': resolvedLng,
        },
      }
    ).maxTimeMS(3500);
    invalidateUserAuthCache(req.user._id);

    res.json({ profile, message: 'Student college profile saved.' });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Duplicate student profile conflict.' });
    }
    return handleRouteError(res, err, 'Could not save college profile.');
  }
}

router.put('/college-profile', writeLimiter, saveCollegeProfileHandler);
router.post('/college-profile', writeLimiter, saveCollegeProfileHandler);

// PATCH /api/student/location-permission — Save current device location & permission state on User & StudentProfile
router.patch('/location-permission', writeLimiter, async (req, res) => {
  try {
    const { locationPermission = 'prompt', deviceLocation = null } = req.body || {};
    const allowedPermissions = ['prompt', 'granted', 'denied', 'unavailable', 'manual'];
    if (!allowedPermissions.includes(locationPermission)) {
      return res.status(400).json({ error: 'Invalid locationPermission status.' });
    }

    const updates = { locationPermission };
    if (deviceLocation && typeof deviceLocation === 'object') {
      updates.deviceLocation = {
        country: String(deviceLocation.country || '').trim().slice(0, 80),
        state: String(deviceLocation.state || '').trim().slice(0, 80),
        city: String(deviceLocation.city || '').trim().slice(0, 80),
        district: String(deviceLocation.district || '').trim().slice(0, 80),
        pinCode: String(deviceLocation.pinCode || '').trim().slice(0, 12),
        latitude:
          deviceLocation.latitude != null && !Number.isNaN(Number(deviceLocation.latitude))
            ? Number(deviceLocation.latitude)
            : null,
        longitude:
          deviceLocation.longitude != null && !Number.isNaN(Number(deviceLocation.longitude))
            ? Number(deviceLocation.longitude)
            : null,
        detectedAt: new Date(),
      };
    }

    const [, profile] = await Promise.all([
      User.updateOne({ _id: req.user._id }, { $set: updates }).maxTimeMS(3500),
      StudentProfile.findOneAndUpdate(
        { userId: req.user._id },
        { $set: updates },
        { new: true, maxTimeMS: 3500 }
      ),
    ]);
    invalidateUserAuthCache(req.user._id);

    res.json({ updated: true, locationPermission, deviceLocation: updates.deviceLocation || null, profile });
  } catch (err) {
    return handleRouteError(res, err, 'Could not update location permission state.');
  }
});

// DELETE /api/student/college-profile/location — Privacy control to clear saved coordinates & device location
router.delete('/college-profile/location', writeLimiter, async (req, res) => {
  try {
    await Promise.all([
      StudentProfile.updateOne(
        { userId: req.user._id },
        { $set: { latitude: null, longitude: null, deviceLocation: null, locationPermission: 'prompt' } }
      ).maxTimeMS(3500),
      User.updateOne(
        { _id: req.user._id },
        {
          $set: {
            deviceLocation: null,
            locationPermission: 'prompt',
            'locationPreference.lat': null,
            'locationPreference.lng': null,
          },
        }
      ).maxTimeMS(3500),
    ]);
    invalidateUserAuthCache(req.user._id);
    res.json({ cleared: true });
  } catch (err) {
    return handleRouteError(res, err, 'Could not clear saved location.');
  }
});

export default router;
