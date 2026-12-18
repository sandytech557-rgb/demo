export function formatINR(amount) {
  if (!amount || amount <= 0) return 'Perks / Refer Official';
  return '₹' + Math.round(amount).toLocaleString('en-IN');
}

export function formatDate(dateVal) {
  if (!dateVal) return 'TBA';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return 'TBA';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateVal) {
  if (!dateVal) return 'TBA';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return 'TBA';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getDaysLeftLabel(dateVal) {
  if (!dateVal) return 'Check official page';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return 'Check official page';
  const diffMs = d.getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days < 0) return 'Closed';
  if (days === 0) return 'Closes today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}

export function getCountdownParts(dateVal) {
  if (!dateVal) return null;
  const target = new Date(dateVal).getTime();
  if (Number.isNaN(target)) return null;
  const diff = target - Date.now();
  if (diff <= 0) return { expired: true, days: 0, hours: 0, minutes: 0 };
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return { expired: false, days, hours, minutes };
}

export function getStatusBadge(status) {
  switch (status) {
    case 'closing_soon':
      return { label: 'Closing Soon', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
    case 'upcoming':
      return { label: 'Upcoming', cls: 'bg-[#398BFF]/15 text-[#398BFF] border-[#398BFF]/30' };
    case 'expired':
      return { label: 'Expired', cls: 'bg-slate-500/15 text-[#94A3B8] border-[#293047]' };
    default:
      return { label: 'Open', cls: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30' };
  }
}

export function getModeBadge(mode) {
  switch ((mode || 'online').toLowerCase()) {
    case 'offline':
      return { label: 'Offline', cls: 'bg-[#7049F5]/15 text-purple-300 border-[#7049F5]/30' };
    case 'hybrid':
      return { label: 'Hybrid', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30' };
    default:
      return { label: 'Online', cls: 'bg-[#398BFF]/15 text-sky-300 border-[#398BFF]/30' };
  }
}

export function isValidOfficialUrl(url = '') {
  try {
    const raw = String(url || '').trim();
    if (!raw || /\s/.test(raw)) return false;
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return Boolean(host && host.includes('.'));
  } catch {
    return false;
  }
}

export function getUrlHostname(url = '') {
  try {
    return new URL(String(url || '').trim()).hostname.replace(/^www\./, '');
  } catch {
    return 'official portal';
  }
}

export function getRegistrationStateMeta(regOrStatus, needsReviewOverride = false) {
  const rawStatus =
    typeof regOrStatus === 'string'
      ? regOrStatus
      : regOrStatus?.status || 'not_registered';
  const needsReview =
    typeof regOrStatus === 'object' && regOrStatus !== null
      ? Boolean(regOrStatus.needsReview)
      : Boolean(needsReviewOverride);

  if (rawStatus === 'verified') {
    return {
      state: 'verified',
      label: 'Verified Registration',
      shortLabel: 'Verified',
      badgeCls: 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]',
      description: 'Confirmed through an authentic organizer confirmation or integration.',
    };
  }

  if (rawStatus === 'self_reported' || rawStatus === 'participating' || rawStatus === 'submitted') {
    return {
      state: 'self_reported',
      label: 'Self-Reported Registration',
      shortLabel: 'Self-Reported',
      badgeCls: 'border-[#398BFF]/40 bg-[#398BFF]/15 text-sky-300',
      description:
        'Manually confirmed by you after applying externally. Verified status is reserved for official organizer confirmations.',
    };
  }

  if (rawStatus === 'link_visited' || rawStatus === 'clicked_official' || rawStatus === 'registered') {
    return {
      state: 'link_visited',
      label: 'Registration Link Visited',
      shortLabel: 'Link Visited',
      badgeCls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      description: needsReview
        ? 'Previously recorded when clicking the link. Confirm below only if you completed registration on the official portal.'
        : 'Official registration portal was opened. Click "Mark as Registered" after completing your application.',
    };
  }

  return {
    state: 'not_registered',
    label: 'Not Registered',
    shortLabel: 'Not Registered',
    badgeCls: 'border-[#293047] bg-[#111827] text-[#94A3B8]',
    description: 'Click "Register Now" to apply on the official organizer website, then confirm your status here.',
  };
}
