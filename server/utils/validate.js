export function isValidEmail(email = '') {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

export function isValidHttpUrl(url = '') {
  try {
    const raw = String(url).trim();
    if (!raw || /\s/.test(raw)) return false;
    const parsed = new URL(raw);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isValidPublicPortalUrl(url = '') {
  try {
    const raw = String(url).trim();
    if (!raw || /\s/.test(raw)) return false;
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes('.')) return false;
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function validateHackathonPayload(body = {}, { partial = false } = {}) {
  const errors = [];

  if (!partial || body.title !== undefined) {
    if (!String(body.title || '').trim()) {
      errors.push('Hackathon title is required.');
    }
  }

  const orgName = body.organizerName ?? body.organizer;
  if (!partial || orgName !== undefined) {
    if (!String(orgName || '').trim()) {
      errors.push('Organizer name is required.');
    }
  }

  const regLink = body.officialRegistrationUrl ?? body.officialRegistrationLink;
  if (!partial || regLink !== undefined) {
    if (!isValidHttpUrl(regLink)) {
      errors.push('A valid official registration URL (http/https) is required.');
    }
  }

  const sourceUrl = body.sourceUrl ?? regLink;
  if (!partial || body.sourceUrl !== undefined) {
    if (!isValidHttpUrl(sourceUrl)) {
      errors.push('A valid original source URL (http/https) is required.');
    }
  }

  if (body.officialWebsiteUrl !== undefined && body.officialWebsiteUrl !== '' && !isValidHttpUrl(body.officialWebsiteUrl)) {
    errors.push('Official website URL must be a valid http/https URL.');
  }
  if (body.officialWebsite !== undefined && body.officialWebsite !== '' && !isValidHttpUrl(body.officialWebsite)) {
    errors.push('Official website URL must be a valid http/https URL.');
  }

  const prizeVal = body.prizePoolAmount ?? body.prizePool;
  if (prizeVal !== undefined && prizeVal !== '' && (Number.isNaN(Number(prizeVal)) || Number(prizeVal) < 0)) {
    errors.push('Prize pool must be a non-negative number.');
  }

  if (body.mode !== undefined && !['online', 'offline', 'hybrid'].includes(String(body.mode).toLowerCase())) {
    errors.push('Mode must be online, offline, or hybrid.');
  }

  return errors;
}
