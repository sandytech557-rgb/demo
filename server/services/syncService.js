import { Hackathon } from '../models/Hackathon.js';
import { Organizer } from '../models/Organizer.js';
import { connectDB, withDbRetry } from '../db.js';
import { lookupLocalCoords } from '../utils/geo.js';
import { invalidateHackathonCaches } from '../utils/cache.js';

const enrichInFlight = new Map();

const USD_TO_INR = 85;
const EUR_TO_INR = 92;

export function formatINR(amount) {
  if (!amount || amount <= 0) return 'Refer Official Page';
  return '₹' + Math.round(amount).toLocaleString('en-IN');
}

export function stripHtml(html = '') {
  if (!html) return '';
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

export function slugify(text = '') {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function computeHackathonStatus({ registrationStartDate, registrationDeadline, eventEndDate }) {
  const now = new Date();
  const effectiveDeadline = registrationDeadline || eventEndDate;
  if (effectiveDeadline && new Date(effectiveDeadline) < now) {
    return { status: 'expired', isArchived: true };
  }
  if (registrationStartDate && new Date(registrationStartDate) > now) {
    return { status: 'upcoming', isArchived: false };
  }
  if (effectiveDeadline) {
    const diffDays = (new Date(effectiveDeadline).getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays <= 5) {
      return { status: 'closing_soon', isArchived: false };
    }
  }
  return { status: 'open', isArchived: false };
}

export async function markExpiredHackathons() {
  const { expireRes, closingRes } = await withDbRetry(
    async () => {
      const now = new Date();
      const closingCutoff = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);

      // Bulk-archive hackathons whose effective deadline has passed (single atomic write)
      const expired = await Hackathon.updateMany(
        {
          isArchived: false,
          $or: [
            { registrationDeadline: { $ne: null, $lt: now } },
            { registrationDeadline: null, eventEndDate: { $ne: null, $lt: now } },
          ],
        },
        { $set: { status: 'expired', isArchived: true } }
      );

      // Bulk-promote hackathons closing within 5 days to 'closing_soon'
      const closing = await Hackathon.updateMany(
        {
          isArchived: false,
          status: { $in: ['open', 'upcoming'] },
          registrationDeadline: { $gte: now, $lte: closingCutoff },
        },
        { $set: { status: 'closing_soon' } }
      );

      return { expireRes: expired, closingRes: closing };
    },
    { retries: 2, delayMs: 800 }
  );

  if (expireRes.modifiedCount > 0 || closingRes.modifiedCount > 0) {
    invalidateHackathonCaches();
  }
  return expireRes.modifiedCount || 0;
}

function inferDomainsAndSkills(text = '', themes = []) {
  const combined = `${text} ${themes.join(' ')}`.toLowerCase();
  const domains = new Set();
  const skills = new Set();

  if (/\b(ai|ml|machine learning|deep learning|llm|agentic|generative|genai|nlp|computer vision)\b/.test(combined)) {
    domains.add('AI/ML');
    skills.add('Python');
    skills.add('AI / LLM APIs');
  }
  if (/\b(web|react|next\.js|node|fullstack|full stack|frontend|backend|javascript|typescript)\b/.test(combined)) {
    domains.add('Web Development');
    skills.add('React / Next.js');
    skills.add('Node.js');
  }
  if (/\b(android|ios|flutter|react native|mobile app|app dev)\b/.test(combined)) {
    domains.add('App Development');
    skills.add('Flutter / React Native');
  }
  if (/\b(cyber|security|ctf|infosec|vulnerability|privacy|cryptography)\b/.test(combined)) {
    domains.add('Cybersecurity');
    skills.add('Network Security');
  }
  if (/\b(blockchain|web3|solidity|ethereum|smart contract|defi|zk|onchain|crypto)\b/.test(combined)) {
    domains.add('Blockchain');
    skills.add('Solidity / Web3');
  }
  if (/\b(open source|open-source|github|foss)\b/.test(combined)) {
    domains.add('Open Source');
    skills.add('Git & GitHub');
  }
  if (/\b(data science|analytics|sql|big data|pandas)\b/.test(combined)) {
    domains.add('Data Science');
    skills.add('Python / SQL');
  }
  if (/\b(cloud|aws|gcp|azure|devops|kubernetes|docker)\b/.test(combined)) {
    domains.add('Cloud & DevOps');
    skills.add('Cloud / Docker');
  }
  if (/\b(competitive programming|dsa|algorithm|coding challenge|icpc)\b/.test(combined)) {
    domains.add('Competitive Programming');
    skills.add('C++ / Java / DSA');
  }

  for (const t of themes) {
    if (t && typeof t === 'string' && t.length < 32) {
      domains.add(t);
    }
  }

  if (domains.size === 0) domains.add('Software Engineering');
  if (skills.size === 0) {
    skills.add('Problem Solving');
    skills.add('Full-Stack / APIs');
  }

  return {
    domains: Array.from(domains).slice(0, 6),
    skills: Array.from(skills).slice(0, 6),
  };
}

function inferOrganizerType(name = '') {
  const n = name.toLowerCase();
  if (
    /\b(iit|nit|iiit|bits|vit|srm|mit|college|university|institute|school|campus|technika|ait|krmu|pict|coep|dtu|nsut|jadavpur|manipal|amity|thapar|pes|rvce)\b/.test(
      n
    )
  ) {
    return 'College';
  }
  if (/\b(community|club|gdg|mlh|acm|ieee|foss|chapter|dao)\b/.test(n)) {
    return 'Community';
  }
  return 'Company';
}

function inferBranchesFromText(text = '') {
  const t = text.toLowerCase();
  const branches = ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security'];
  if (t.includes('all') || t.includes('btech') || t.includes('engineering') || t.includes('student')) {
    return branches;
  }
  return ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security'];
}

async function upsertOrganizer({ name, type, website, logoUrl, contactEmail, city, state, country, sourcePlatform }) {
  const cleanName = (name || 'Hackathon Organizer').trim();
  const orgSlug = slugify(`${cleanName}-${sourcePlatform}`) || `org-${Date.now()}`;
  try {
    return await Organizer.findOneAndUpdate(
      { slug: orgSlug },
      {
        $setOnInsert: {
          name: cleanName,
          slug: orgSlug,
          type: type || inferOrganizerType(cleanName),
          website: website || '',
          logoUrl: logoUrl || '',
          contactEmail: contactEmail || '',
          city: city || '',
          state: state || '',
          country: country || 'India',
          verified: true,
          sourcePlatform,
        },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err?.code === 11000) {
      return Organizer.findOne({ slug: orgSlug });
    }
    throw err;
  }
}

function escapeRegex(s = '') {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCanonicalUrlRegex(rawUrl = '') {
  const normalized = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!normalized) return null;
  return new RegExp(`^${escapeRegex(normalized)}/?$`, 'i');
}

function mergeNonDestructiveHackathon(existing, record, orgId, computedStatus) {
  const incomingLoc = record.location || {};
  const existingLoc = existing.location?.toObject?.() || existing.location || {};
  let locLat = incomingLoc.lat ?? existingLoc.lat ?? null;
  let locLng = incomingLoc.lng ?? existingLoc.lng ?? null;
  const locCity = incomingLoc.city || existingLoc.city || '';
  const locState = incomingLoc.state || existingLoc.state || '';
  if ((locLat == null || locLng == null) && record.mode !== 'online' && (locCity || locState)) {
    const local = lookupLocalCoords(locCity, locState);
    if (local) {
      locLat = local.lat;
      locLng = local.lng;
    }
  }

  return {
    title: record.title || existing.title,
    tagline: record.tagline || existing.tagline,
    description:
      record.description && record.description.length >= (existing.description?.length || 0)
        ? record.description
        : existing.description || record.description,
    problemStatement: record.problemStatement || existing.problemStatement,
    theme: record.theme || existing.theme,
    organizerId: orgId,
    organizerName: record.organizerName || existing.organizerName,
    organizerType: record.organizerType || existing.organizerType,
    organizerLogo: record.organizerLogo || existing.organizerLogo,
    sourceUrl: record.sourceUrl || existing.sourceUrl,
    officialRegistrationUrl: record.officialRegistrationUrl || existing.officialRegistrationUrl,
    officialWebsiteUrl: record.officialWebsiteUrl || existing.officialWebsiteUrl,
    coverImage: record.coverImage || existing.coverImage,
    prizePoolAmount: record.prizePoolAmount > 0 ? record.prizePoolAmount : existing.prizePoolAmount || 0,
    prizeCurrency: record.prizePoolAmount > 0 ? record.prizeCurrency : existing.prizeCurrency || record.prizeCurrency,
    prizeOriginalAmount: record.prizeOriginalAmount || existing.prizeOriginalAmount || null,
    prizePoolDisplay:
      record.prizePoolAmount > 0 || !existing.prizePoolDisplay ? record.prizePoolDisplay : existing.prizePoolDisplay,
    prizeBreakdown: {
      first: record.prizeBreakdown?.first || existing.prizeBreakdown?.first || '',
      second: record.prizeBreakdown?.second || existing.prizeBreakdown?.second || '',
      third: record.prizeBreakdown?.third || existing.prizeBreakdown?.third || '',
      otherPrizes:
        record.prizeBreakdown?.otherPrizes?.length > 0
          ? record.prizeBreakdown.otherPrizes
          : existing.prizeBreakdown?.otherPrizes || [],
    },
    registrationStartDate: record.registrationStartDate || existing.registrationStartDate,
    registrationDeadline: record.registrationDeadline || existing.registrationDeadline,
    eventStartDate: record.eventStartDate || existing.eventStartDate,
    eventEndDate: record.eventEndDate || existing.eventEndDate,
    mode: record.mode || existing.mode,
    location: {
      venue: incomingLoc.venue || existingLoc.venue || '',
      city: locCity,
      state: locState,
      country: incomingLoc.country || existingLoc.country || 'India',
      pinCode: incomingLoc.pinCode || existingLoc.pinCode || '',
      lat: locLat,
      lng: locLng,
    },
    skills: record.skills?.length > 0 ? record.skills : existing.skills,
    domains: record.domains?.length > 0 ? record.domains : existing.domains,
    registrationsCount: record.registrationsCount ?? existing.registrationsCount ?? null,
    status: computedStatus.status,
    isArchived: computedStatus.isArchived,
    featured: Boolean(existing.featured || record.featured),
    lastVerifiedAt: new Date(),
  };
}

async function upsertHackathonFromFeed(record) {
  const canonicalUrl = String(record.officialRegistrationUrl || record.sourceUrl || '').trim();
  const urlRx = buildCanonicalUrlRegex(canonicalUrl);
  const cleanTitle = String(record.title || '').trim();
  const matchOr = [{ externalId: record.externalId }];
  if (urlRx) {
    matchOr.push({ officialRegistrationUrl: urlRx }, { sourceUrl: urlRx });
  }
  if (cleanTitle && record.sourcePlatform) {
    matchOr.push({
      sourcePlatform: record.sourcePlatform,
      title: new RegExp(`^${escapeRegex(cleanTitle)}$`, 'i'),
    });
  }
  const existing = await Hackathon.findOne({ $or: matchOr });

  // Never overwrite manual admin-edited hackathons
  if (existing && existing.sourcePlatform === 'manual') {
    return { action: 'skipped', hackathon: existing };
  }

  const org = await upsertOrganizer({
    name: record.organizerName,
    type: record.organizerType,
    website: record.officialWebsiteUrl,
    logoUrl: record.organizerLogo,
    contactEmail: record.contactEmail || '',
    city: record.location?.city || '',
    state: record.location?.state || '',
    country: record.location?.country || 'India',
    sourcePlatform: record.sourcePlatform,
  });

  const computedStatus = computeHackathonStatus({
    registrationStartDate: record.registrationStartDate,
    registrationDeadline: record.registrationDeadline,
    eventEndDate: record.eventEndDate,
  });

  if (existing) {
    Object.assign(existing, mergeNonDestructiveHackathon(existing, record, org._id, computedStatus));
    await existing.save();
    return { action: 'updated', hackathon: existing };
  }

  // Ensure unique slug and backfill coordinates for offline/hybrid hubs if missing
  if (record.mode !== 'online' && (record.location?.lat == null || record.location?.lng == null)) {
    const local = lookupLocalCoords(record.location?.city || '', record.location?.state || '');
    if (local) {
      record.location = { ...record.location, lat: local.lat, lng: local.lng };
    }
  }

  let candidateSlug = slugify(record.title) || slugify(record.externalId);
  const slugConflict = await Hackathon.findOne({ slug: candidateSlug });
  if (slugConflict) {
    candidateSlug = `${candidateSlug}-${slugify(record.externalId).slice(-8)}`;
  }

  try {
    const created = await Hackathon.create({
      ...record,
      slug: candidateSlug,
      organizerId: org._id,
      status: computedStatus.status,
      isArchived: computedStatus.isArchived,
      lastVerifiedAt: new Date(),
    });
    return { action: 'created', hackathon: created };
  } catch (err) {
    if (err?.code === 11000) {
      const fallback = await Hackathon.findOne({ $or: [{ slug: candidateSlug }, { externalId: record.externalId }] });
      if (fallback) return { action: 'skipped', hackathon: fallback };
    }
    throw err;
  }
}

function parseUnstopItem(item) {
  const publicPath = item.public_url || '';
  const sourceUrl = publicPath.startsWith('http') ? publicPath : `https://unstop.com/${publicPath.replace(/^\//, '')}`;
  const regReqs = item.regnRequirements || {};
  const addr = item.address_with_country_logo || {};

  const prizes = Array.isArray(item.prizes) ? item.prizes : [];
  let totalInr = 0;
  let originalAmount = 0;
  let currency = 'INR';
  let first = '';
  let second = '';
  let third = '';
  const otherPrizes = [];

  const totalDeclaredPrize = prizes.find((p) => /total\s*prize\s*pool/i.test(p.rank || '') && p.cash);
  if (totalDeclaredPrize) {
    currency = totalDeclaredPrize.currencyCode || 'INR';
    originalAmount = Number(totalDeclaredPrize.cash) || 0;
    const mult = currency === 'USD' ? USD_TO_INR : currency === 'EUR' ? EUR_TO_INR : 1;
    totalInr = originalAmount * mult;
    first = `${totalDeclaredPrize.rank}: ${currency === 'USD' ? '$' : '₹'}${originalAmount.toLocaleString('en-IN')}`;
  } else {
    for (const p of prizes) {
      const cash = Number(p.cash) || 0;
      const pCurr = p.currencyCode || 'INR';
      const mult = pCurr === 'USD' ? USD_TO_INR : pCurr === 'EUR' ? EUR_TO_INR : 1;
      if (cash > 0) {
        totalInr += cash * mult;
        originalAmount += cash;
        if (pCurr !== 'INR') currency = pCurr;
      }
      const rankLower = (p.rank || '').toLowerCase();
      const label = cash > 0 ? `${pCurr === 'USD' ? '$' : '₹'}${cash.toLocaleString('en-IN')}` : p.others || 'Certificate / Perks';
      if (
        !first &&
        ((rankLower.includes('winner') && !rankLower.includes('runner')) ||
          rankLower === '1' ||
          rankLower.includes('first prize') ||
          rankLower.includes('1st place'))
      ) {
        first = `${p.rank?.trim() || '1st Prize'}: ${label}`;
      } else if (!second && (rankLower.includes('1st runner') || rankLower.includes('second') || rankLower === '2' || rankLower.includes('2nd place'))) {
        second = `${p.rank?.trim() || '2nd Prize'}: ${label}`;
      } else if (!third && (rankLower.includes('2nd runner') || rankLower.includes('third') || rankLower === '3' || rankLower.includes('3rd place'))) {
        third = `${p.rank?.trim() || '3rd Prize'}: ${label}`;
      } else if (p.others || cash > 0) {
        otherPrizes.push(`${p.rank?.trim() || 'Award'}: ${label}`);
      }
    }
  }

  let prizePoolDisplay = 'Certificates / Perks (Cash undisclosed)';
  if (totalInr > 0) {
    prizePoolDisplay =
      currency === 'INR'
        ? formatINR(totalInr)
        : `${currency} ${originalAmount.toLocaleString('en-US')} (~${formatINR(totalInr)})`;
  } else if (prizes.some((p) => p.others)) {
    prizePoolDisplay = prizes.find((p) => p.others)?.others?.slice(0, 60) || 'Certificates & Career Perks';
  }

  const city = (addr.city || item.city || '').trim();
  const state = (addr.state || item.state || '').trim();
  let lat = addr.lat ? Number(addr.lat) : null;
  let lng = addr.lng ? Number(addr.lng) : null;
  if ((!lat || !lng) && (city || state)) {
    const local = lookupLocalCoords(city, state);
    if (local) {
      lat = local.lat;
      lng = local.lng;
    }
  }

  const regionLower = (item.region || 'online').toLowerCase();
  const mode = regionLower === 'offline' ? 'offline' : regionLower === 'hybrid' ? 'hybrid' : 'online';
  const cleanDesc = stripHtml(item.details || '') || `${item.title} hosted on Unstop.`;
  const orgName = item.organisation?.name || 'Unstop Organizer';
  const orgType = inferOrganizerType(orgName);
  const { domains, skills } = inferDomainsAndSkills(`${item.title} ${cleanDesc}`);

  const regStart = regReqs.start_regn_dt ? new Date(regReqs.start_regn_dt) : null;
  const regEnd = regReqs.end_regn_dt ? new Date(regReqs.end_regn_dt) : null;
  const eventStart = item.start_date ? new Date(item.start_date) : regEnd;
  const eventEnd = item.end_date ? new Date(item.end_date) : eventStart;

  return {
    externalId: `unstop-${item.id}`,
    title: (item.title || '').trim(),
    tagline: orgName ? `Hosted by ${orgName}` : '',
    description: cleanDesc,
    problemStatement: cleanDesc.split('\n').slice(0, 3).join('\n'),
    theme: domains[0] || 'Innovation & Coding',
    organizerName: orgName,
    organizerType: orgType,
    organizerLogo: item.organisation?.logoUrl2 || item.organisation?.logoUrl || '',
    sourcePlatform: 'unstop',
    sourceUrl,
    officialRegistrationUrl: sourceUrl,
    officialWebsiteUrl: sourceUrl,
    verified: true,
    featured: totalInr >= 100000,
    prizePoolAmount: Math.round(totalInr),
    prizeCurrency: currency,
    prizeOriginalAmount: originalAmount || null,
    prizePoolDisplay,
    prizeBreakdown: {
      first,
      second,
      third,
      otherPrizes: otherPrizes.slice(0, 5),
    },
    registrationStartDate: regStart,
    registrationDeadline: regEnd,
    eventStartDate: eventStart,
    eventEndDate: eventEnd,
    mode,
    location: {
      venue: addr.address || (city ? `${city}${state ? ', ' + state : ''}` : mode === 'online' ? 'Online' : 'India'),
      city: city || (mode === 'online' ? 'Online' : ''),
      state,
      country: 'India',
      pinCode: addr.zip || '',
      lat,
      lng,
    },
    eligibleBranches: inferBranchesFromText(cleanDesc),
    eligibilityText: 'B.Tech / B.E. (CSE, IT, AI/ML, Data Science, Cyber Security) & Engineering Students',
    skills,
    domains,
    participationType:
      regReqs.max_team_size === 1 ? 'Individual' : regReqs.min_team_size === 1 ? 'Individual or Team' : 'Team',
    teamMin: regReqs.min_team_size || 1,
    teamMax: regReqs.max_team_size || 4,
    difficulty: totalInr >= 100000 ? 'Intermediate' : 'Beginner',
    level: orgType === 'College' ? 'College' : 'National',
    availableSeats: null,
    registrationsCount: item.registerCount || null,
    coverImage: item.banner_mobile?.image_url || item.logoUrl2 || '',
    rules: [
      'Original source code and solution must be built during the hackathon window.',
      'All team members must satisfy eligibility criteria on the official Unstop listing.',
    ],
  };
}

function parseDevfolioItem(item) {
  const setting = item.hackathon_setting || {};
  const sourceUrl = `https://${item.slug}.devfolio.co/`;
  const officialWebsiteUrl = setting.site || sourceUrl;
  const desc = (item.desc || item.tagline || `${item.name} hosted on Devfolio.`).trim();

  // Extract disclosed prize pool from description if explicitly stated (never invent)
  let prizePoolAmount = 0;
  let prizeCurrency = 'INR';
  let prizeOriginalAmount = null;
  let prizePoolDisplay = 'Refer Official Devfolio Page';

  const usdtMatch = desc.match(/([\d,]+)\s*(USDT|USDC|USD|\$)/i);
  const inrMatch = desc.match(/(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d+)?)\s*(Lakh|Lakhs|K)?/i);

  if (inrMatch) {
    let val = parseFloat(inrMatch[1].replace(/,/g, ''));
    const suffix = (inrMatch[2] || '').toLowerCase();
    if (suffix.startsWith('lakh')) val *= 100000;
    else if (suffix === 'k') val *= 1000;
    if (!Number.isNaN(val) && val > 0) {
      prizePoolAmount = Math.round(val);
      prizeOriginalAmount = prizePoolAmount;
      prizeCurrency = 'INR';
      prizePoolDisplay = formatINR(prizePoolAmount);
    }
  } else if (usdtMatch) {
    const val = parseFloat(usdtMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(val) && val > 0) {
      prizeOriginalAmount = val;
      prizeCurrency = usdtMatch[2].toUpperCase() === '$' ? 'USD' : usdtMatch[2].toUpperCase();
      prizePoolAmount = Math.round(val * USD_TO_INR);
      prizePoolDisplay = `${prizeOriginalAmount.toLocaleString('en-US')} ${prizeCurrency} (~${formatINR(prizePoolAmount)})`;
    }
  }

  const city = (item.city || '').trim();
  const state = (item.state || '').trim();
  const country = (item.country || (item.is_online ? 'Global' : 'India')).trim();
  let lat = setting.location_latitude ? Number(setting.location_latitude) : null;
  let lng = setting.location_longitude ? Number(setting.location_longitude) : null;
  if ((!lat || !lng) && (city || state)) {
    const local = lookupLocalCoords(city, state);
    if (local) {
      lat = local.lat;
      lng = local.lng;
    }
  }

  const mode = item.is_online ? 'online' : setting.is_hybrid ? 'hybrid' : 'offline';
  const orgName = item.name;
  const orgType = inferOrganizerType(`${item.name} ${item.location || ''} ${setting.contact_email || ''}`);
  const { domains, skills } = inferDomainsAndSkills(`${item.name} ${desc}`);

  return {
    externalId: `devfolio-${item.uuid || item.slug}`,
    title: item.name.trim(),
    tagline: item.tagline || (city ? `${city}, ${country}` : 'Devfolio Verified Hackathon'),
    description: desc,
    problemStatement: desc.split('\n\n').slice(0, 2).join('\n\n'),
    theme: domains[0] || 'Open Innovation',
    organizerName: orgName,
    organizerType: orgType,
    organizerLogo: setting.logo || item.favicon || '',
    contactEmail: setting.contact_email || '',
    sourcePlatform: 'devfolio',
    sourceUrl,
    officialRegistrationUrl: setting.external_apply_url || sourceUrl,
    officialWebsiteUrl,
    verified: Boolean(item.verified ?? true),
    featured: prizePoolAmount >= 500000,
    prizePoolAmount,
    prizeCurrency,
    prizeOriginalAmount,
    prizePoolDisplay,
    prizeBreakdown: {
      first: '',
      second: '',
      third: '',
      otherPrizes: [],
    },
    registrationStartDate: setting.reg_starts_at ? new Date(setting.reg_starts_at) : null,
    registrationDeadline: setting.reg_ends_at ? new Date(setting.reg_ends_at) : null,
    eventStartDate: item.starts_at ? new Date(item.starts_at) : null,
    eventEndDate: item.ends_at ? new Date(item.ends_at) : null,
    mode,
    location: {
      venue: item.location || (city ? `${city}, ${state || country}` : mode === 'online' ? 'Online' : ''),
      city: city || (mode === 'online' ? 'Online' : ''),
      state,
      country,
      pinCode: '',
      lat,
      lng,
    },
    eligibleBranches: ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security'],
    eligibilityText: 'Open to B.Tech CSE/IT/AI-ML/Cyber Security students & developers',
    skills,
    domains,
    participationType: (item.team_min || 1) === 1 && (item.team_size || 4) > 1 ? 'Individual or Team' : 'Team',
    teamMin: item.team_min || 1,
    teamMax: item.team_size || 4,
    difficulty: 'Intermediate',
    level: country.toLowerCase() === 'india' ? (orgType === 'College' ? 'College' : 'National') : 'International',
    availableSeats: null,
    registrationsCount: item.approx_participant ? Number(item.approx_participant) || null : null,
    coverImage: item.cover_img || '',
    rules: [
      setting.coc_url ? `Code of Conduct: ${setting.coc_url}` : 'Follow Devfolio & organizer Code of Conduct.',
      `Judging criteria: ${setting.judging_factors || 'Technicality, Originality, Practicality, Aesthetics'}.`,
    ],
  };
}

function parseDevpostItem(item) {
  const prizeText = stripHtml(item.prize_amount || '');
  const numericMatch = prizeText.match(/[\d,]+/);
  const usdVal = numericMatch ? parseFloat(numericMatch[0].replace(/,/g, '')) : 0;
  const inrVal = Math.round(usdVal * USD_TO_INR);

  const themes = (item.themes || []).map((t) => t.name).filter(Boolean);
  const locText = item.displayed_location?.location || 'Online';
  const isOnline = locText.toLowerCase() === 'online';

  // Parse "Oct 27 - Dec 22, 2026" or "Nov 11, 2026 - Jan 11, 2027"
  let regDeadline = null;
  let eventStart = null;
  if (item.submission_period_dates) {
    const parts = item.submission_period_dates.split(' - ');
    if (parts.length === 2) {
      const endStr = parts[1].trim();
      const endParsed = new Date(endStr);
      if (!Number.isNaN(endParsed.getTime())) {
        regDeadline = endParsed;
        const year = endParsed.getFullYear();
        const startCandidate = parts[0].includes(',') ? parts[0] : `${parts[0]}, ${year}`;
        const startParsed = new Date(startCandidate);
        if (!Number.isNaN(startParsed.getTime())) eventStart = startParsed;
      }
    }
  }

  const orgName = item.organization_name || 'Devpost Partner';
  const { domains, skills } = inferDomainsAndSkills(`${item.title} ${themes.join(' ')}`, themes);
  const cover = item.thumbnail_url
    ? item.thumbnail_url.startsWith('//')
      ? `https:${item.thumbnail_url}`
      : item.thumbnail_url
    : '';

  return {
    externalId: `devpost-${item.id}`,
    title: item.title.trim(),
    tagline: `Organized by ${orgName} · ${item.submission_period_dates || 'Devpost'}`,
    description: `${item.title} is an official coding competition hosted by ${orgName} on Devpost.\n\nThemes: ${themes.join(', ') || 'Software & AI'}.\nSubmission Window: ${item.submission_period_dates || 'See official page'}.\nRegistered Participants: ${(item.registrations_count || 0).toLocaleString('en-IN')}+.`,
    problemStatement: `Build an original project aligned with ${themes.join(', ') || 'the challenge tracks'} organized by ${orgName}.`,
    theme: themes[0] || domains[0] || 'AI & Software Engineering',
    organizerName: orgName,
    organizerType: inferOrganizerType(orgName),
    organizerLogo: cover,
    sourcePlatform: 'devpost',
    sourceUrl: item.url,
    officialRegistrationUrl: item.url,
    officialWebsiteUrl: item.url,
    verified: true,
    featured: Boolean(item.featured) || inrVal >= 500000,
    prizePoolAmount: inrVal,
    prizeCurrency: 'USD',
    prizeOriginalAmount: usdVal || null,
    prizePoolDisplay: usdVal > 0 ? `$${usdVal.toLocaleString('en-US')} (~${formatINR(inrVal)})` : 'Refer Official Devpost Page',
    prizeBreakdown: {
      first: usdVal > 0 ? `Cash prize pool across ${item.prizes_counts?.cash || 1} winning tier(s)` : '',
      second: '',
      third: '',
      otherPrizes: item.prizes_counts?.other ? [`${item.prizes_counts.other} additional non-cash / partner prize(s)`] : [],
    },
    registrationStartDate: eventStart,
    registrationDeadline: regDeadline,
    eventStartDate: eventStart,
    eventEndDate: regDeadline,
    mode: isOnline ? 'online' : 'hybrid',
    location: {
      venue: locText,
      city: isOnline ? 'Online' : locText,
      state: '',
      country: isOnline ? 'Global' : '',
      pinCode: '',
      lat: null,
      lng: null,
    },
    eligibleBranches: ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security'],
    eligibilityText: item.invite_only
      ? item.eligibility_requirement_invite_only_description || 'Invite-only challenge — verify on Devpost'
      : 'Open globally to eligible developers & B.Tech CS students (check official Devpost rules)',
    skills,
    domains,
    participationType: 'Individual or Team',
    teamMin: 1,
    teamMax: 4,
    difficulty: usdVal >= 25000 ? 'Advanced' : 'Intermediate',
    level: 'International',
    availableSeats: null,
    registrationsCount: item.registrations_count || null,
    coverImage: cover,
    rules: [
      'Submit project via Devpost before the official submission deadline.',
      'All submissions must include working code/demo as specified in the Devpost rules tab.',
    ],
  };
}

function parseHackerEarthItem(item) {
  const cleanDesc = stripHtml(item.description || '') || `${item.title} on HackerEarth.`;
  const start = item.start_utc_tz ? new Date(item.start_utc_tz) : null;
  const end = item.end_utc_tz ? new Date(item.end_utc_tz) : null;
  const { domains, skills } = inferDomainsAndSkills(`${item.title} ${cleanDesc}`);
  const externalSlug = slugify(item.title || item.url);

  return {
    externalId: `hackerearth-${externalSlug}`,
    title: item.title.trim(),
    tagline: `${item.challenge_type || 'HackerEarth Challenge'} · ${item.status || 'Active'}`,
    description: cleanDesc,
    problemStatement: cleanDesc,
    theme: domains[0] || 'Engineering Challenge',
    organizerName: item.is_hackerearth ? 'HackerEarth' : 'HackerEarth Partner',
    organizerType: 'Company',
    organizerLogo: item.thumbnail || '',
    sourcePlatform: 'hackerearth',
    sourceUrl: item.url,
    officialRegistrationUrl: item.subscribe || item.url,
    officialWebsiteUrl: item.url,
    verified: true,
    featured: false,
    prizePoolAmount: 0,
    prizeCurrency: 'INR',
    prizeOriginalAmount: null,
    prizePoolDisplay: 'Refer Official HackerEarth Page',
    prizeBreakdown: { first: '', second: '', third: '', otherPrizes: [] },
    registrationStartDate: start,
    registrationDeadline: end,
    eventStartDate: start,
    eventEndDate: end,
    mode: 'online',
    location: {
      venue: 'Online (HackerEarth Platform)',
      city: 'Online',
      state: '',
      country: 'Global',
      pinCode: '',
      lat: null,
      lng: null,
    },
    eligibleBranches: ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security'],
    eligibilityText: 'B.Tech CSE/IT/AI-ML students & software developers',
    skills,
    domains,
    participationType: 'Individual or Team',
    teamMin: 1,
    teamMax: 4,
    difficulty: 'Intermediate',
    level: 'International',
    availableSeats: null,
    registrationsCount: null,
    coverImage: item.cover_image || item.thumbnail || '',
    rules: ['Follow official HackerEarth challenge guidelines and submission deadlines.'],
  };
}

export async function enrichUnstopDetail(hackathon) {
  if (!hackathon || hackathon.sourcePlatform !== 'unstop' || !hackathon.externalId?.startsWith('unstop-')) {
    return hackathon;
  }
  const key = String(hackathon._id);
  if (enrichInFlight.has(key)) {
    return enrichInFlight.get(key);
  }

  const job = (async () => {
    const numericId = hackathon.externalId.replace('unstop-', '');
    try {
      const res = await fetch(`https://unstop.com/api/public/competition/${numericId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return hackathon;
      const json = await res.json();
      const comp = json?.data?.competition;
      if (!comp) return hackathon;

      const schedule = [];
      if (Array.isArray(comp.rounds)) {
        for (const r of comp.rounds) {
          const d = r.details?.[0] || {};
          const startStr = d.start_date
            ? new Date(d.start_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
            : '';
          const endStr = d.end_date
            ? new Date(d.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
            : '';
          schedule.push({
            phase: d.title || `Round ${r.round_order || schedule.length + 1}`,
            date: startStr && endStr ? `${startStr} – ${endStr}` : endStr || startStr || 'TBA',
            description: stripHtml(d.display_text || d.description || '').slice(0, 400),
          });
        }
      }

      const faqs = Array.isArray(comp.faqs)
        ? comp.faqs
            .filter((f) => f.question && f.answer)
            .map((f) => ({ question: stripHtml(f.question), answer: stripHtml(f.answer) }))
        : [];

      if (schedule.length > 0) hackathon.schedule = schedule;
      if (faqs.length > 0) hackathon.faqs = faqs;
      if (comp.web_url) hackathon.officialWebsiteUrl = comp.web_url;
      if (comp.regn_url) hackathon.officialRegistrationUrl = comp.regn_url;
      if (comp.details) {
        const fullDesc = stripHtml(comp.details);
        if (fullDesc.length > hackathon.description.length) {
          hackathon.description = fullDesc;
        }
      }
      hackathon.lastVerifiedAt = new Date();
      await hackathon.save();
      invalidateHackathonCaches();
    } catch {
      // Non-fatal enrichment error
    }
    return hackathon;
  })().finally(() => enrichInFlight.delete(key));

  enrichInFlight.set(key, job);
  return job;
}

let activeSyncPromise = null;

export async function syncAllSources() {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }
  activeSyncPromise = runSyncAllSources().finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

async function runSyncAllSources() {
  await connectDB();

  const report = {
    startedAt: new Date().toISOString(),
    sources: {},
    created: 0,
    updated: 0,
    expiredMarked: 0,
    errors: [],
  };

  // 1. Unstop (2 pages = up to 70 Indian & global hackathons)
  try {
    let unstopItems = [];
    for (const page of [1, 2]) {
      const url = `https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons&per_page=35&page=${page}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        const json = await res.json();
        const rows = json?.data?.data || [];
        unstopItems = unstopItems.concat(rows);
      }
    }
    let count = 0;
    for (const item of unstopItems) {
      if (!item?.title) continue;
      const parsed = parseUnstopItem(item);
      const result = await upsertHackathonFromFeed(parsed);
      if (result.action === 'created') report.created++;
      if (result.action === 'updated') report.updated++;
      count++;
    }
    report.sources.unstop = { fetched: count, ok: true };
  } catch (err) {
    report.sources.unstop = { fetched: 0, ok: false, error: err.message };
    report.errors.push(`Unstop: ${err.message}`);
  }

  // 2. Devfolio
  try {
    const url = 'https://api.devfolio.co/api/hackathons?filter=application_open&page=1&limit=30';
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    });
    if (res.ok) {
      const json = await res.json();
      const rows = json?.result || [];
      let count = 0;
      for (const item of rows) {
        if (!item?.name) continue;
        const parsed = parseDevfolioItem(item);
        const result = await upsertHackathonFromFeed(parsed);
        if (result.action === 'created') report.created++;
        if (result.action === 'updated') report.updated++;
        count++;
      }
      report.sources.devfolio = { fetched: count, ok: true };
    }
  } catch (err) {
    report.sources.devfolio = { fetched: 0, ok: false, error: err.message };
    report.errors.push(`Devfolio: ${err.message}`);
  }

  // 3. Devpost
  try {
    const url = 'https://devpost.com/api/hackathons?page=1&per_page=25&status[]=upcoming&status[]=open';
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    });
    if (res.ok) {
      const json = await res.json();
      const rows = json?.hackathons || [];
      let count = 0;
      for (const item of rows) {
        if (!item?.title) continue;
        const parsed = parseDevpostItem(item);
        const result = await upsertHackathonFromFeed(parsed);
        if (result.action === 'created') report.created++;
        if (result.action === 'updated') report.updated++;
        count++;
      }
      report.sources.devpost = { fetched: count, ok: true };
    }
  } catch (err) {
    report.sources.devpost = { fetched: 0, ok: false, error: err.message };
    report.errors.push(`Devpost: ${err.message}`);
  }

  // 4. HackerEarth
  try {
    const url = 'https://www.hackerearth.com/chrome-extension/events/';
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    });
    if (res.ok) {
      const json = await res.json();
      const rows = (json?.response || []).slice(0, 15);
      let count = 0;
      for (const item of rows) {
        if (!item?.title) continue;
        const parsed = parseHackerEarthItem(item);
        const result = await upsertHackathonFromFeed(parsed);
        if (result.action === 'created') report.created++;
        if (result.action === 'updated') report.updated++;
        count++;
      }
      report.sources.hackerearth = { fetched: count, ok: true };
    }
  } catch (err) {
    report.sources.hackerearth = { fetched: 0, ok: false, error: err.message };
    report.errors.push(`HackerEarth: ${err.message}`);
  }

  report.expiredMarked = await markExpiredHackathons();
  invalidateHackathonCaches();
  report.finishedAt = new Date().toISOString();
  return report;
}
