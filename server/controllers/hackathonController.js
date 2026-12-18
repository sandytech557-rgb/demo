import mongoose from 'mongoose';
import { Hackathon } from '../models/Hackathon.js';
import { Organizer } from '../models/Organizer.js';
import { Registration } from '../models/Registration.js';
import { SavedHackathon } from '../models/SavedHackathon.js';
import { geocodeLocation } from '../utils/geo.js';
import { computeHackathonStatus, formatINR, slugify } from '../services/syncService.js';
import { validateHackathonPayload } from '../utils/validate.js';
import { invalidateHackathonCaches } from '../utils/cache.js';
import { handleRouteError } from '../utils/errorHandler.js';

function normalizeLocationInput(body = {}, existingLoc = {}) {
  const locObj = typeof body.location === 'object' && body.location !== null ? body.location : {};
  const locationString = typeof body.location === 'string' ? body.location : '';

  const city = locObj.city ?? body.city ?? existingLoc.city ?? '';
  const state = locObj.state ?? body.state ?? existingLoc.state ?? '';
  const country = locObj.country ?? body.country ?? existingLoc.country ?? 'India';
  const pinCode = locObj.pinCode ?? body.pinCode ?? existingLoc.pinCode ?? '';
  const venue = locObj.venue ?? body.venue ?? locationString ?? existingLoc.venue ?? '';

  const rawLat = locObj.lat ?? body.latitude ?? body.lat ?? existingLoc.lat ?? null;
  const rawLng = locObj.lng ?? body.longitude ?? body.lng ?? existingLoc.lng ?? null;

  return {
    venue,
    city,
    state,
    country,
    pinCode,
    lat: rawLat !== null && rawLat !== '' ? Number(rawLat) : null,
    lng: rawLng !== null && rawLng !== '' ? Number(rawLng) : null,
  };
}

export async function createHackathonHandler(req, res) {
  try {
    const body = req.body || {};
    const errors = validateHackathonPayload(body, { partial: false });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' ') });
    }

    const organizerName = String(body.organizerName ?? body.organizer).trim();
    const officialRegistrationUrl = String(body.officialRegistrationUrl ?? body.officialRegistrationLink).trim();
    const officialWebsiteUrl = String(body.officialWebsiteUrl ?? body.officialWebsite ?? body.sourceUrl ?? officialRegistrationUrl).trim();
    const sourceUrl = String(body.sourceUrl ?? officialRegistrationUrl).trim();

    const loc = normalizeLocationInput(body);
    if ((loc.lat == null || loc.lng == null) && (loc.city || loc.state || loc.pinCode)) {
      const geo = await geocodeLocation({ city: loc.city, state: loc.state, pinCode: loc.pinCode });
      if (geo) {
        loc.lat = geo.lat;
        loc.lng = geo.lng;
      }
    }

    const orgSlug = slugify(`${organizerName}-manual`);
    let org = await Organizer.findOne({ slug: orgSlug });
    if (!org) {
      org = await Organizer.create({
        name: organizerName,
        slug: orgSlug,
        type: body.organizerType || 'Company',
        website: officialWebsiteUrl,
        city: loc.city,
        state: loc.state,
        country: loc.country,
        verified: true,
        sourcePlatform: 'manual',
      });
    }

    const prizeAmount = Number(body.prizePoolAmount ?? body.prizePool) || 0;
    const regStart = body.registrationStartDate ? new Date(body.registrationStartDate) : null;
    const regEnd = body.registrationDeadline ? new Date(body.registrationDeadline) : null;
    const evStart = body.eventStartDate || body.eventDate ? new Date(body.eventStartDate || body.eventDate) : regEnd;
    const evEnd = body.eventEndDate ? new Date(body.eventEndDate) : evStart;

    const { status, isArchived } = computeHackathonStatus({
      registrationStartDate: regStart,
      registrationDeadline: regEnd,
      eventEndDate: evEnd,
    });

    let slug = slugify(body.title);
    if (await Hackathon.exists({ slug })) {
      slug = `${slug}-${Date.now().toString().slice(-5)}`;
    }

    const prizeBreakdown = body.prizeBreakdown || {
      first: body.firstPrize || '',
      second: body.secondPrize || '',
      third: body.thirdPrize || '',
      otherPrizes: [],
    };

    const skillsInput = body.skills ?? body.technologies;
    const parsedSkills = Array.isArray(skillsInput)
      ? skillsInput
      : typeof skillsInput === 'string'
        ? skillsInput.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

    const hackathon = await Hackathon.create({
      title: body.title.trim(),
      slug,
      tagline: body.tagline || '',
      description: body.description?.trim() || `${body.title} organized by ${organizerName}.`,
      problemStatement: body.problemStatement || '',
      theme: body.theme || 'Software Engineering',
      organizerId: org._id,
      organizerName,
      organizerType: body.organizerType || 'Company',
      sourcePlatform: 'manual',
      sourceUrl,
      officialRegistrationUrl,
      officialWebsiteUrl,
      lastVerifiedAt: new Date(),
      verified: body.verified !== undefined ? Boolean(body.verified) : true,
      featured: Boolean(body.featured),
      prizePoolAmount: prizeAmount,
      prizeCurrency: body.prizeCurrency || 'INR',
      prizeOriginalAmount: prizeAmount || null,
      prizePoolDisplay: body.prizePoolDisplay?.trim() || (prizeAmount > 0 ? formatINR(prizeAmount) : 'Refer Official Page'),
      prizeBreakdown,
      registrationStartDate: regStart,
      registrationDeadline: regEnd,
      eventStartDate: evStart,
      eventEndDate: evEnd,
      mode: String(body.mode || 'online').toLowerCase(),
      location: loc,
      eligibleBranches: Array.isArray(body.eligibleBranches)
        ? body.eligibleBranches
        : ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security'],
      eligibilityText: body.eligibilityText || 'B.Tech CSE / IT / AI-ML / Data Science / Cyber Security',
      skills: parsedSkills,
      domains: Array.isArray(body.domains) ? body.domains : ['Software Engineering'],
      participationType: body.participationType || 'Team',
      teamMin: Number(body.teamMin) || 1,
      teamMax: Number(body.teamMax ?? body.teamSize) || 4,
      difficulty: body.difficulty || 'Intermediate',
      level: body.level || 'National',
      availableSeats: body.availableSeats !== undefined && body.availableSeats !== '' ? Number(body.availableSeats) : null,
      schedule: Array.isArray(body.schedule) ? body.schedule : [],
      faqs: Array.isArray(body.faqs) ? body.faqs : [],
      rules: Array.isArray(body.rules) ? body.rules : [],
      status,
      isArchived,
    });

    invalidateHackathonCaches();
    res.status(201).json({ hackathon });
  } catch (err) {
    return handleRouteError(res, err, 'Could not create hackathon.');
  }
}

export async function updateHackathonHandler(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }

    const body = req.body || {};
    const errors = validateHackathonPayload(body, { partial: true });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' ') });
    }

    const hackathon = await Hackathon.findById(id);
    if (!hackathon) return res.status(404).json({ error: 'Hackathon not found.' });

    const updatable = [
      'title',
      'tagline',
      'description',
      'problemStatement',
      'theme',
      'organizerName',
      'organizerType',
      'sourceUrl',
      'officialRegistrationUrl',
      'officialWebsiteUrl',
      'verified',
      'featured',
      'prizePoolAmount',
      'prizePoolDisplay',
      'prizeBreakdown',
      'mode',
      'eligibleBranches',
      'eligibilityText',
      'skills',
      'domains',
      'participationType',
      'teamMin',
      'teamMax',
      'difficulty',
      'level',
      'availableSeats',
      'schedule',
      'faqs',
      'rules',
      'isArchived',
      'status',
    ];

    for (const key of updatable) {
      if (body[key] !== undefined) {
        hackathon[key] = body[key];
      }
    }

    if (body.organizer !== undefined) hackathon.organizerName = String(body.organizer).trim();
    if (body.officialRegistrationLink !== undefined) hackathon.officialRegistrationUrl = String(body.officialRegistrationLink).trim();
    if (body.officialWebsite !== undefined) hackathon.officialWebsiteUrl = String(body.officialWebsite).trim();
    if (body.technologies !== undefined && body.skills === undefined) {
      hackathon.skills = Array.isArray(body.technologies) ? body.technologies : [];
    }
    if (body.teamSize !== undefined && body.teamMax === undefined) {
      hackathon.teamMax = Number(body.teamSize) || hackathon.teamMax;
    }

    if (body.firstPrize !== undefined || body.secondPrize !== undefined || body.thirdPrize !== undefined) {
      hackathon.prizeBreakdown = {
        ...hackathon.prizeBreakdown?.toObject?.(),
        first: body.firstPrize ?? hackathon.prizeBreakdown?.first ?? '',
        second: body.secondPrize ?? hackathon.prizeBreakdown?.second ?? '',
        third: body.thirdPrize ?? hackathon.prizeBreakdown?.third ?? '',
      };
    }

    const prizeInput = body.prizePoolAmount ?? body.prizePool;
    if (prizeInput !== undefined && !body.prizePoolDisplay) {
      const amt = Number(prizeInput) || 0;
      hackathon.prizePoolAmount = amt;
      if (amt > 0) hackathon.prizePoolDisplay = formatINR(amt);
    }

    if (body.registrationStartDate !== undefined) {
      hackathon.registrationStartDate = body.registrationStartDate ? new Date(body.registrationStartDate) : null;
    }
    if (body.registrationDeadline !== undefined) {
      hackathon.registrationDeadline = body.registrationDeadline ? new Date(body.registrationDeadline) : null;
    }
    if (body.eventStartDate !== undefined || body.eventDate !== undefined) {
      const ev = body.eventStartDate ?? body.eventDate;
      hackathon.eventStartDate = ev ? new Date(ev) : null;
    }
    if (body.eventEndDate !== undefined) {
      hackathon.eventEndDate = body.eventEndDate ? new Date(body.eventEndDate) : null;
    }

    if (body.location || body.latitude !== undefined || body.longitude !== undefined || body.city !== undefined) {
      const loc = normalizeLocationInput(body, hackathon.location?.toObject?.() || {});
      if ((loc.lat == null || loc.lng == null) && (loc.city || loc.state || loc.pinCode)) {
        const geo = await geocodeLocation({ city: loc.city, state: loc.state, pinCode: loc.pinCode });
        if (geo) {
          loc.lat = geo.lat;
          loc.lng = geo.lng;
        }
      }
      hackathon.location = loc;
    }

    if (body.isArchived === undefined && body.status === undefined) {
      const computed = computeHackathonStatus({
        registrationStartDate: hackathon.registrationStartDate,
        registrationDeadline: hackathon.registrationDeadline,
        eventEndDate: hackathon.eventEndDate,
      });
      hackathon.status = computed.status;
      hackathon.isArchived = computed.isArchived;
    }

    hackathon.lastVerifiedAt = new Date();
    await hackathon.save();
    invalidateHackathonCaches();
    res.json({ hackathon });
  } catch (err) {
    return handleRouteError(res, err, 'Could not update hackathon.');
  }
}

export async function deleteHackathonHandler(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid hackathon ID.' });
    }
    const deleted = await Hackathon.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Hackathon not found.' });

    await Promise.all([
      SavedHackathon.deleteMany({ hackathonId: id }),
      Registration.deleteMany({ hackathonId: id }),
    ]);
    invalidateHackathonCaches();
    res.json({ deleted: true, id });
  } catch (err) {
    return handleRouteError(res, err, 'Could not delete hackathon.');
  }
}
