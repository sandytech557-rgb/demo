import express from 'express';
import mongoose from 'mongoose';
import { Hackathon } from '../models/Hackathon.js';
import { SavedHackathon } from '../models/SavedHackathon.js';
import { Registration } from '../models/Registration.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { optionalAuth, requireAuth, requireAdmin } from '../middleware/auth.js';
import { geocodeLocation, haversineDistanceKm, lookupLocalCoords } from '../utils/geo.js';
import { enrichUnstopDetail, markExpiredHackathons } from '../services/syncService.js';
import { appCache } from '../utils/cache.js';
import { handleRouteError } from '../utils/errorHandler.js';
import { normalizeRegistrationDoc } from '../services/registrationService.js';
import { isValidPublicPortalUrl } from '../utils/validate.js';
import {
  createHackathonHandler,
  updateHackathonHandler,
  deleteHackathonHandler,
} from '../controllers/hackathonController.js';

const router = express.Router();

// Lightweight projection for list cards (avoids shipping multi-KB descriptions, FAQs, schedules)
const LIST_PROJECTION =
  'title slug tagline organizerName organizerType organizerLogo sourcePlatform sourceUrl officialRegistrationUrl officialWebsiteUrl verified featured prizePoolAmount prizeCurrency prizeOriginalAmount prizePoolDisplay prizeBreakdown registrationStartDate registrationDeadline eventStartDate eventEndDate mode location eligibleBranches skills domains participationType teamMin teamMax difficulty level availableSeats registrationsCount status isArchived coverImage createdAt';

const LIST_PROJECTION_OBJ = LIST_PROJECTION.split(' ').reduce((acc, field) => {
  acc[field] = 1;
  return acc;
}, {});

function dedupeHackathons(list) {
  const seen = new Set();
  const out = [];
  for (const h of list || []) {
    const urlKey = (h.officialRegistrationUrl || '').trim().toLowerCase().replace(/\/+$/, '');
    const titleKey = (h.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if ((urlKey && seen.has(`u:${urlKey}`)) || (titleKey && seen.has(`t:${titleKey}`))) {
      continue;
    }
    if (urlKey) seen.add(`u:${urlKey}`);
    if (titleKey) seen.add(`t:${titleKey}`);
    out.push(h);
  }
  return out;
}

// Run expiration sweep asynchronously at most once per minute so reads never block
let lastSweep = 0;
function triggerFreshStatusesSweep() {
  const now = Date.now();
  if (now - lastSweep > 60_000) {
    lastSweep = now;
    markExpiredHackathons().catch(() => {});
  }
}

router.get('/stats', async (_req, res) => {
  try {
    triggerFreshStatusesSweep();
    const { value, hit } = await appCache.getOrSet('hackathons:stats', 60_000, async () => {
      const [activeDocs, expiredDocs] = await Promise.all([
        Hackathon.find({ verified: true, isArchived: false })
          .select('title officialRegistrationUrl prizePoolAmount location.city')
          .maxTimeMS(3500)
          .lean(),
        Hackathon.find({ isArchived: true })
          .select('title officialRegistrationUrl')
          .maxTimeMS(3500)
          .lean(),
      ]);

      const uniqueActive = dedupeHackathons(activeDocs);
      const uniqueExpired = dedupeHackathons(expiredDocs);
      const citiesSet = new Set();
      let featuredCount = 0;
      let totalPrizePoolInr = 0;

      for (const h of uniqueActive) {
        const prize = Number(h.prizePoolAmount) || 0;
        if (prize > 0) {
          featuredCount += 1;
          totalPrizePoolInr += prize;
        }
        const city = String(h.location?.city || '').trim();
        if (city && city.toLowerCase() !== 'online') {
          citiesSet.add(city.toLowerCase());
        }
      }

      return {
        activeVerified: uniqueActive.length,
        expiredCount: uniqueExpired.length,
        featuredCount,
        citiesCount: citiesSet.size,
        totalPrizePoolInr,
      };
    });

    res.set('X-Cache', hit ? 'HIT' : 'MISS');
    res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    res.set('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.set('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.json(value);
  } catch (err) {
    return handleRouteError(res, err, 'Unable to load hackathon data right now.');
  }
});

// SECTION 1: Featured High Prize Pool Hackathons (sorted strictly highest prize pool -> lowest)
router.get('/featured', optionalAuth, async (req, res) => {
  try {
    triggerFreshStatusesSweep();
    const limit = Math.min(Number(req.query.limit) || 12, 30);
    const cacheKey = `hackathons:featured:${limit}`;

    const { value, hit } = await appCache.getOrSet(cacheKey, 60_000, async () => {
      const raw = await Hackathon.find({
        verified: true,
        isArchived: false,
        $or: [{ featured: true }, { prizePoolAmount: { $gt: 0 } }],
      })
        .select(LIST_PROJECTION)
        .sort({ prizePoolAmount: -1, registrationDeadline: 1 })
        .limit(limit * 2)
        .lean();

      const hackathons = dedupeHackathons(raw).slice(0, limit);
      return {
        hackathons,
        total: hackathons.length,
      };
    });

    res.set('X-Cache', hit ? 'HIT' : 'MISS');
    res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    res.set('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.set('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.json(value);
  } catch (err) {
    return handleRouteError(res, err, 'Unable to load hackathon data right now.');
  }
});

// SECTION 2: Hackathons Near Your Location
router.get('/nearby', optionalAuth, async (req, res) => {
  try {
    triggerFreshStatusesSweep();
    const {
      lat: rawLat,
      lng: rawLng,
      city: queryCity = '',
      state: queryState = '',
      pinCode: queryPin = '',
      radiusKm: rawRadius = '100',
      minPrize = '0',
      mode = 'all',
      eventDate = '',
    } = req.query;

    let city = queryCity;
    let state = queryState;
    let pinCode = queryPin;
    let effLat = rawLat;
    let effLng = rawLng;
    let referenceSource = 'query';
    let referenceLabel = '';

    // When logged-in student hasn't passed manual query overrides, anchor on their COLLEGE LOCATION
    if (req.user && !rawLat && !rawLng && !city && !state && !pinCode) {
      const collegeProf = await StudentProfile.findOne({ userId: req.user._id })
        .select('collegeName collegeCity collegeState collegePincode latitude longitude')
        .maxTimeMS(2500)
        .lean();
      if (collegeProf) {
        city = collegeProf.collegeCity || '';
        state = collegeProf.collegeState || '';
        pinCode = collegeProf.collegePincode || '';
        effLat = collegeProf.latitude != null ? String(collegeProf.latitude) : undefined;
        effLng = collegeProf.longitude != null ? String(collegeProf.longitude) : undefined;
        referenceSource = 'college';
        referenceLabel = `${collegeProf.collegeName} (${collegeProf.collegeCity})`;
      }
    }

    const qLat = effLat !== undefined && effLat !== '' && !Number.isNaN(Number(effLat)) ? Number(effLat).toFixed(2) : '';
    const qLng = effLng !== undefined && effLng !== '' && !Number.isNaN(Number(effLng)) ? Number(effLng).toFixed(2) : '';
    const cacheKey = `hackathons:nearby:${qLat}:${qLng}:${city.trim().toLowerCase()}:${state.trim().toLowerCase()}:${pinCode.trim()}:${rawRadius}:${minPrize}:${mode}:${eventDate}`;

    const { value, hit } = await appCache.getOrSet(cacheKey, 45_000, async () => {
      let userLat = effLat !== undefined && effLat !== '' ? Number(effLat) : null;
      let userLng = effLng !== undefined && effLng !== '' ? Number(effLng) : null;
      let resolvedCity = city.trim();
      let resolvedState = state.trim();
      let resolvedPin = pinCode.trim();

      if (
        (userLat == null || userLng == null || Number.isNaN(userLat) || Number.isNaN(userLng)) &&
        (resolvedCity || resolvedState || resolvedPin)
      ) {
        const geo = await geocodeLocation({ city: resolvedCity, state: resolvedState, pinCode: resolvedPin });
        if (geo) {
          userLat = geo.lat;
          userLng = geo.lng;
          resolvedCity = resolvedCity || geo.city || '';
          resolvedState = resolvedState || geo.state || '';
        }
      }

      const query = {
        verified: true,
        isArchived: false,
      };

      if (mode && mode !== 'all') {
        query.mode = mode.toLowerCase();
      } else {
        query.mode = { $in: ['offline', 'hybrid'] };
      }

      const minPrizeNum = Number(minPrize) || 0;
      if (minPrizeNum > 0) {
        query.prizePoolAmount = { $gte: minPrizeNum };
      }

      if (eventDate) {
        const target = new Date(eventDate);
        if (!Number.isNaN(target.getTime())) {
          query.eventStartDate = { $gte: target };
        }
      }

      const maxRadius = rawRadius === 'all' ? Infinity : Number(rawRadius) || 100;
      const sameCityFilter = rawRadius === 'same_city';
      const sameStateFilter = rawRadius === 'same_state';

      if (resolvedCity && sameCityFilter) {
        query['location.city'] = { $regex: new RegExp(resolvedCity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') };
      } else if (resolvedState && sameStateFilter) {
        query['location.state'] = { $regex: new RegExp(resolvedState.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') };
      } else if (!sameCityFilter && !sameStateFilter && Number.isFinite(maxRadius) && userLat != null && userLng != null) {
        const radiusRadians = maxRadius / 6378.1;
        const geoOr = [{ geoPoint: { $geoWithin: { $centerSphere: [[userLng, userLat], radiusRadians] } } }];
        if (resolvedCity) {
          geoOr.push({ 'location.city': { $regex: new RegExp(resolvedCity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') } });
        }
        if (resolvedState) {
          geoOr.push({ 'location.state': { $regex: new RegExp(resolvedState.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') } });
        }
        query.$or = geoOr;
      }

      const candidateLimit =
        rawRadius === 'all' && !resolvedCity && !resolvedState && !resolvedPin ? 48 : 100;
      const candidates = await Hackathon.find(query)
        .select(LIST_PROJECTION)
        .sort({ prizePoolAmount: -1, _id: 1 })
        .limit(candidateLimit)
        .maxTimeMS(3500)
        .lean();

      const enriched = [];

      for (const h of candidates) {
        let hLat = h.location?.lat ?? null;
        let hLng = h.location?.lng ?? null;

        if ((hLat == null || hLng == null) && (h.location?.city || h.location?.state)) {
          const local = lookupLocalCoords(h.location.city, h.location.state);
          if (local) {
            hLat = local.lat;
            hLng = local.lng;
          }
        }

        let distanceKm = null;
        if (userLat != null && userLng != null && hLat != null && hLng != null) {
          distanceKm = haversineDistanceKm(userLat, userLng, hLat, hLng);
        }

        if (!sameCityFilter && !sameStateFilter && Number.isFinite(maxRadius) && userLat != null && userLng != null) {
          if (distanceKm === null || distanceKm > maxRadius) {
            const cityMatches =
              resolvedCity && (h.location?.city || '').toLowerCase().includes(resolvedCity.toLowerCase());
            const stateMatches =
              resolvedState && (h.location?.state || '').toLowerCase().includes(resolvedState.toLowerCase());
            if (!cityMatches && !stateMatches) continue;
          }
        }

        enriched.push({
          ...h,
          location: {
            ...h.location,
            lat: hLat,
            lng: hLng,
          },
          distanceKm,
        });
      }

      enriched.sort((a, b) => {
        if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm != null) return -1;
        if (b.distanceKm != null) return 1;
        return (b.prizePoolAmount || 0) - (a.prizePoolAmount || 0);
      });

      const dedupedNearby = dedupeHackathons(enriched);
      const validForAvg = dedupedNearby.filter((h) => h.verified && typeof h.prizePoolAmount === 'number' && h.prizePoolAmount > 0);
      const totalValidPrize = validForAvg.reduce((sum, h) => sum + h.prizePoolAmount, 0);
      const averagePrizePoolInr = validForAvg.length > 0 ? Math.round(totalValidPrize / validForAvg.length) : 0;

      const areaLabel = resolvedCity
        ? `${resolvedCity}${resolvedState ? ', ' + resolvedState : ''}`
        : resolvedState || (Number.isFinite(maxRadius) ? `within ${maxRadius} km` : 'your selected region');

      const calculationExplanation =
        validForAvg.length > 0
          ? `Calculated dynamically from ${validForAvg.length} verified hackathon${validForAvg.length > 1 ? 's' : ''} with disclosed prize pools out of ${dedupedNearby.length} nearby event${dedupedNearby.length > 1 ? 's' : ''} (${areaLabel}).`
          : dedupedNearby.length > 0
            ? `${dedupedNearby.length} nearby hackathon${dedupedNearby.length > 1 ? 's' : ''} found (${areaLabel}), none with a disclosed numeric cash prize pool yet.`
            : `No verified offline/hybrid hackathons found matching ${areaLabel}. Try expanding your radius to 100 km or All Distances.`;

      const onlineQuery = { verified: true, isArchived: false, mode: 'online' };
      if (minPrizeNum > 0) onlineQuery.prizePoolAmount = { $gte: minPrizeNum };
      const rawOnline = await Hackathon.find(onlineQuery)
        .select(LIST_PROJECTION)
        .sort({ prizePoolAmount: -1, registrationDeadline: 1 })
        .limit(12)
        .maxTimeMS(3500)
        .lean();
      const onlineHackathons = dedupeHackathons(rawOnline).slice(0, 6);

      return {
        resolvedLocation: {
          lat: userLat,
          lng: userLng,
          city: resolvedCity,
          state: resolvedState,
          pinCode: resolvedPin,
        },
        hackathons: dedupedNearby,
        onlineHackathons,
        stats: {
          totalNearbyCount: dedupedNearby.length,
          includedInAverageCount: validForAvg.length,
          averagePrizePoolInr,
          calculationExplanation,
        },
      };
    });

    res.set('X-Cache', hit ? 'HIT' : 'MISS');
    if (req.user) {
      res.set('Cache-Control', 'private, no-store');
    } else {
      res.set('Cache-Control', 'public, max-age=45, s-maxage=300, stale-while-revalidate=3600');
      res.set('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
      res.set('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    }
    res.json({
      ...value,
      referenceSource,
      referenceLabel,
    });
  } catch (err) {
    return handleRouteError(res, err, 'Unable to load hackathon data right now.');
  }
});

// SECTION 3: Explore All Other Hackathons & GET /api/hackathons
async function listExploreHackathons(req, res) {
  try {
    triggerFreshStatusesSweep();
    const {
      search = '',
      domain = '',
      minPrize = '0',
      deadlineBefore = '',
      location = '',
      mode = 'all',
      organizerType = 'all',
      difficulty = 'all',
      level = 'all',
      sort = 'highest_prize',
      excludeIds = '',
      archived = 'false',
      page = '1',
      limit = '20',
    } = req.query;

    const cacheKey = `hackathons:explore:${JSON.stringify({
      search: search.trim().toLowerCase(),
      domain,
      minPrize,
      deadlineBefore,
      location: location.trim().toLowerCase(),
      mode,
      organizerType,
      difficulty,
      level,
      sort,
      excludeIds,
      archived,
      page,
      limit,
    })}`;

    const { value, hit } = await appCache.getOrSet(cacheKey, 30_000, async () => {
      const query = { verified: true, isArchived: archived === 'true' };

      if (excludeIds && archived !== 'true') {
        const idList = String(excludeIds)
          .split(',')
          .map((id) => id.trim())
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
          .map((id) => new mongoose.Types.ObjectId(id));
        if (idList.length > 0) {
          const excludedDocs = await Hackathon.find({ _id: { $in: idList } })
            .select('title officialRegistrationUrl')
            .lean();
          const excludedTitles = excludedDocs.map((d) => d.title).filter(Boolean);
          const excludedUrls = excludedDocs.map((d) => d.officialRegistrationUrl).filter(Boolean);
          query._id = { $nin: idList };
          if (excludedTitles.length > 0) query.title = { $nin: excludedTitles };
          if (excludedUrls.length > 0) query.officialRegistrationUrl = { $nin: excludedUrls };
        }
      }

      if (search.trim()) {
        const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        query.$or = [
          { title: regex },
          { organizerName: regex },
          { description: regex },
          { domains: regex },
          { skills: regex },
          { 'location.city': regex },
          { 'location.state': regex },
        ];
      }

      if (domain && domain !== 'all') {
        query.domains = { $regex: new RegExp(domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') };
      }

      const minPrizeNum = Number(minPrize) || 0;
      if (minPrizeNum > 0) {
        query.prizePoolAmount = { $gte: minPrizeNum };
      }

      if (deadlineBefore) {
        const dt = new Date(deadlineBefore);
        if (!Number.isNaN(dt.getTime())) {
          query.registrationDeadline = { $lte: dt, $ne: null };
        }
      }

      if (location.trim()) {
        const locRegex = new RegExp(location.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        query.$and = query.$and || [];
        query.$and.push({
          $or: [{ 'location.city': locRegex }, { 'location.state': locRegex }, { 'location.country': locRegex }],
        });
      }

      if (mode && mode !== 'all') query.mode = mode.toLowerCase();
      if (organizerType && organizerType !== 'all') query.organizerType = organizerType;
      if (difficulty && difficulty !== 'all') query.difficulty = difficulty;
      if (level && level !== 'all') query.level = level;

      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));
      const skip = (pageNum - 1) * limitNum;

      let hackathons;
      let total;

      if (sort === 'nearest_deadline' || sort === 'upcoming_event') {
        const farFuture = new Date('2099-12-31T00:00:00Z');
        const primaryField = sort === 'nearest_deadline' ? '$registrationDeadline' : '$eventStartDate';
        const [aggRows, count] = await Promise.all([
          Hackathon.aggregate([
            { $match: query },
            { $addFields: { _sortDate: { $ifNull: [primaryField, farFuture] } } },
            { $sort: { _sortDate: 1, prizePoolAmount: -1, _id: 1 } },
            { $skip: skip },
            { $limit: limitNum },
            { $project: LIST_PROJECTION_OBJ },
          ]).option({ maxTimeMS: 3500 }),
          Hackathon.countDocuments(query).maxTimeMS(3500),
        ]);
        hackathons = aggRows;
        total = count;
      } else {
        const sortObj =
          sort === 'recently_added' ? { createdAt: -1, _id: 1 } : { prizePoolAmount: -1, createdAt: -1, _id: 1 };
        const [rows, count] = await Promise.all([
          Hackathon.find(query).select(LIST_PROJECTION).sort(sortObj).skip(skip).limit(limitNum).maxTimeMS(3500).lean(),
          Hackathon.countDocuments(query).maxTimeMS(3500),
        ]);
        hackathons = rows;
        total = count;
      }

      return {
        hackathons: dedupeHackathons(hackathons),
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum),
      };
    });

    res.set('X-Cache', hit ? 'HIT' : 'MISS');
    res.set('Cache-Control', 'public, max-age=30, s-maxage=300, stale-while-revalidate=3600');
    res.set('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.set('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.json(value);
  } catch (err) {
    return handleRouteError(res, err, 'Unable to load hackathon data right now.');
  }
}

router.get('/', optionalAuth, listExploreHackathons);
router.get('/explore', optionalAuth, listExploreHackathons);
router.post('/', requireAuth, requireAdmin, createHackathonHandler);
router.put('/:id', requireAuth, requireAdmin, updateHackathonHandler);
router.delete('/:id', requireAuth, requireAdmin, deleteHackathonHandler);

// Official organizer portal availability check (non-blocking helper for broken/offline URLs)
router.get('/:slugOrId/portal-check', async (req, res) => {
  try {
    const { slugOrId } = req.params;
    const query = mongoose.Types.ObjectId.isValid(slugOrId) ? { _id: slugOrId } : { slug: slugOrId };
    const h = await Hackathon.findOne(query)
      .select('officialRegistrationUrl registrationDeadline eventEndDate isArchived status')
      .maxTimeMS(2500)
      .lean();
    if (!h) {
      return res.status(404).json({ valid: false, reachable: false, reason: 'Hackathon not found.' });
    }
    const url = String(h.officialRegistrationUrl || '').trim();
    if (!isValidPublicPortalUrl(url)) {
      return res.json({
        valid: false,
        reachable: false,
        reason: 'Official registration URL is invalid or missing.',
      });
    }

    const effectiveDeadline = h.registrationDeadline || h.eventEndDate;
    if (h.isArchived || h.status === 'expired' || (effectiveDeadline && new Date(effectiveDeadline) < new Date())) {
      return res.json({
        valid: true,
        reachable: false,
        expired: true,
        reason: 'Registration deadline has passed.',
      });
    }

    const cacheKey = `portal:check:${url}`;
    const { value } = await appCache.getOrSet(cacheKey, 120_000, async () => {
      const headers = {
        'User-Agent': 'Mozilla/5.0 (compatible; HACKYSY-LinkCheck/1.0)',
        Accept: 'text/html,application/xhtml+xml,*/*',
      };
      try {
        let resp = await fetch(url, {
          method: 'HEAD',
          redirect: 'follow',
          headers,
          signal: AbortSignal.timeout(4500),
        });
        if (resp.status === 405 || resp.status === 501) {
          resp = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            headers,
            signal: AbortSignal.timeout(4500),
          });
        }
        if (resp.status < 400) {
          return { valid: true, reachable: true, statusCode: resp.status };
        }
        // Cloudflare/WAF anti-bot gateways often return 403/429 to server checks while loading cleanly in browsers
        if (resp.status === 403 || resp.status === 429) {
          return {
            valid: true,
            reachable: true,
            botProtected: true,
            statusCode: resp.status,
          };
        }
        return {
          valid: true,
          reachable: false,
          statusCode: resp.status,
          reason: `Organizer portal returned HTTP ${resp.status}.`,
        };
      } catch (err) {
        return {
          valid: true,
          reachable: false,
          networkError: true,
          reason: err?.name === 'TimeoutError'
            ? 'Organizer portal timed out.'
            : 'Organizer portal could not be reached.',
        };
      }
    });

    return res.json(value);
  } catch (err) {
    return handleRouteError(res, err, 'Could not verify portal availability.');
  }
});

// Hackathon Details Page API
router.get('/:slugOrId', optionalAuth, async (req, res) => {
  try {
    const { slugOrId } = req.params;
    const cacheKey = `hackathons:detail:${slugOrId}`;

    const { value: populated, hit } = await appCache.getOrSet(cacheKey, 60_000, async () => {
      let hackathon = null;

      if (mongoose.Types.ObjectId.isValid(slugOrId)) {
        hackathon = await Hackathon.findById(slugOrId);
      }
      if (!hackathon) {
        hackathon = await Hackathon.findOne({ slug: slugOrId });
      }
      if (!hackathon) {
        return null;
      }

      if (hackathon.sourcePlatform === 'unstop' && (!hackathon.schedule || hackathon.schedule.length === 0)) {
        await enrichUnstopDetail(hackathon);
      }

      return Hackathon.findById(hackathon._id).populate('organizerId').lean();
    });

    if (!populated) {
      return res.status(404).json({ error: 'Hackathon not found.' });
    }

    let isSaved = false;
    let registration = null;
    if (req.user) {
      const [savedDoc, regDoc] = await Promise.all([
        SavedHackathon.findOne({ userId: req.user._id, hackathonId: populated._id }).lean(),
        Registration.findOne({ userId: req.user._id, hackathonId: populated._id }).lean(),
      ]);
      isSaved = Boolean(savedDoc);
      registration = normalizeRegistrationDoc(regDoc);
    }

    res.set('X-Cache', hit ? 'HIT' : 'MISS');
    if (!req.user) {
      res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    } else {
      res.set('Cache-Control', 'private, no-store');
    }
    res.json({
      hackathon: populated,
      isSaved,
      registration,
    });
  } catch (err) {
    return handleRouteError(res, err, 'Unable to load hackathon data right now.');
  }
});

export default router;
