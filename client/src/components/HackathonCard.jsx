import React, { memo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
  Bookmark,
  Calendar,
  Clock,
  Code2,
  MapPin,
  Navigation,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';
import AnimatedCounter from './AnimatedCounter';
import { formatDate, formatINR, getDaysLeftLabel, getModeBadge, getStatusBadge } from '../utils/format';

function HackathonCard({
  hackathon,
  variant = 'default', // 'featured' | 'nearby' | 'default'
  averagePrizePoolInr = 0,
}) {
  const { savedIds, toggleSave } = useAuth();
  const { playSound } = useSound();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [bookmarkAnim, setBookmarkAnim] = useState('');
  const rawBannerUrl = hackathon.coverImage || hackathon.organizerLogo || '';
  const highResUrl = rawBannerUrl.replace(/\/datas\/(?:medium|small)_square\.(png|jpe?g|webp)$/i, '/datas/large.$1');
  const [bannerUrl, setBannerUrl] = useState(highResUrl);
  const [imgError, setImgError] = useState(false);
  const [isSquareMedia, setIsSquareMedia] = useState(() => /square|logo|avatar|icon/i.test(rawBannerUrl));

  const isSaved = savedIds.includes(hackathon._id);
  const statusBadge = getStatusBadge(hackathon.status);
  const modeBadge = getModeBadge(hackathon.mode);
  const detailPath = `/hackathons/${hackathon.slug || hackathon._id}`;

  const locationLabel =
    hackathon.mode === 'online'
      ? 'Online'
      : [hackathon.location?.city, hackathon.location?.state].filter(Boolean).join(', ') ||
        hackathon.location?.venue ||
        'India';

  const handleBookmark = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (saving) return;
    setSaving(true);
    try {
      const nowSaved = await toggleSave(hackathon._id);
      setBookmarkAnim(nowSaved ? 'pop' : 'unpop');
      setTimeout(() => setBookmarkAnim(''), 340);
      playSound(nowSaved ? 'bookmark' : 'bookmarkRemove');
      showToast(
        nowSaved ? 'Hackathon saved to bookmarks.' : 'Removed from saved hackathons.',
        nowSaved ? 'success' : 'info',
        { silent: true }
      );
    } catch (err) {
      if (err.message === 'AUTH_REQUIRED') {
        showToast('Please sign in to save hackathons.', 'info');
        navigate('/auth?next=/');
      } else {
        showToast(err.message || 'Could not update bookmark.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const isFeatured = variant === 'featured';

  return (
    <article
      onClick={() => {
        playSound('navClick');
        navigate(detailPath);
      }}
      className={`card-optimize group relative flex h-full w-full min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-[#171E30] transition-all duration-200 hover:-translate-y-1 active:scale-[0.985] ${
        isFeatured
          ? 'border-[#7049F5]/45 shadow-lg shadow-[#7049F5]/10 hover:border-[#7049F5] hover:shadow-[0_14px_34px_rgba(112,73,245,0.22)]'
          : 'border-[#293047] shadow-md hover:border-[#7049F5]/65 hover:shadow-[0_12px_28px_rgba(112,73,245,0.16)]'
      }`}
    >
      {/* Event Banner (uniform full-width 16:9 container across all cards) */}
      <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-[#293047] bg-[#111827]">
        {bannerUrl && !imgError ? (
          isSquareMedia ? (
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0F172A] p-2.5">
              {/* Subtle color-matched ambient background filling the remaining 16:9 space */}
              <img
                src={bannerUrl}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-35 blur-2xl saturate-150"
              />
              <div className="pointer-events-none absolute inset-0 bg-[#0F172A]/40" />
              <img
                src={bannerUrl}
                alt={hackathon.title}
                loading="lazy"
                decoding="async"
                onLoad={(e) => {
                  const { naturalWidth, naturalHeight } = e.currentTarget;
                  if (naturalWidth && naturalHeight && naturalWidth / naturalHeight >= 1.35 && naturalWidth >= 360) {
                    setIsSquareMedia(false);
                  }
                }}
                onError={() => {
                  if (bannerUrl !== rawBannerUrl && rawBannerUrl) setBannerUrl(rawBannerUrl);
                  else setImgError(true);
                }}
                className="relative z-0 h-full w-full object-contain object-center drop-shadow-md transition duration-300 group-hover:scale-[1.03]"
              />
            </div>
          ) : (
            <img
              src={bannerUrl}
              alt={hackathon.title}
              loading="lazy"
              decoding="async"
              onLoad={(e) => {
                const { naturalWidth, naturalHeight } = e.currentTarget;
                if (naturalWidth && naturalHeight && (naturalWidth / naturalHeight < 1.35 || naturalWidth < 320)) {
                  setIsSquareMedia(true);
                }
              }}
              onError={() => {
                if (bannerUrl !== rawBannerUrl && rawBannerUrl) setBannerUrl(rawBannerUrl);
                else setImgError(true);
              }}
              className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-[1.02]"
            />
          )
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#111827] px-5 pt-6">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#293047] bg-[#171E30] text-[#7049F5]">
                <Code2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  {hackathon.theme || hackathon.domains?.[0] || 'Engineering Challenge'}
                </p>
                <p className="truncate text-[11px] text-[#64748B]">{hackathon.organizerName}</p>
              </div>
            </div>
          </div>
        )}

        {/* Top Badges Overlay */}
        <div className="absolute left-3 right-3 top-3 z-10 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {hackathon.featured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
                <Sparkles className="h-3 w-3" />
                Featured
              </span>
            )}
            {hackathon.verified ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#22C55E]/40 bg-[#090D18]/80 px-2 py-0.5 text-[11px] font-semibold text-[#22C55E] backdrop-blur">
                <BadgeCheck className="h-3 w-3" />
                Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-[#090D18]/80 px-2 py-0.5 text-[11px] font-semibold text-amber-300 backdrop-blur">
                Unverified
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleBookmark}
            disabled={saving}
            aria-label={isSaved ? 'Remove bookmark' : 'Save hackathon'}
            className={`shrink-0 rounded-xl border p-2 backdrop-blur transition ${
              bookmarkAnim === 'pop'
                ? 'animate-bookmark-pop'
                : bookmarkAnim === 'unpop'
                  ? 'animate-bookmark-unpop'
                  : ''
            } ${
              isSaved
                ? 'border-[#7049F5] bg-[#7049F5]/25 text-white'
                : 'border-[#293047] bg-[#090D18]/75 text-[#94A3B8] hover:border-[#7049F5]/60 hover:text-white'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${modeBadge.cls}`}>
              {modeBadge.label}
            </span>
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
            <span className="rounded-full border border-[#293047] bg-[#202A40] px-2 py-0.5 text-[11px] font-medium text-[#94A3B8]">
              {hackathon.organizerType || 'Organizer'}
            </span>
          </div>

          <Link
            to={detailPath}
            onClick={(e) => {
              e.stopPropagation();
              playSound('navClick');
            }}
            className="mt-3 line-clamp-2 min-h-[3.25rem] text-lg font-bold leading-snug text-[#F8FAFC] transition group-hover:text-[#398BFF]"
          >
            {hackathon.title}
          </Link>

          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#94A3B8]">
            {hackathon.organizerLogo && (
              <img
                src={hackathon.organizerLogo}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-4 w-4 shrink-0 rounded object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            )}
            <span className="truncate">{hackathon.organizerName}</span>
          </p>

          {/* Prize Pool Block */}
          <div className="mt-4 flex min-h-[5.5rem] flex-col justify-center rounded-xl border border-[#293047] bg-[#111827] p-3.5">
            <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  Total Prize Pool
                </span>
                <p className={`mt-0.5 font-extrabold text-[#F8FAFC] ${isFeatured ? 'text-xl' : 'text-lg'}`}>
                  {hackathon.prizePoolAmount > 0 ? (
                    <AnimatedCounter value={hackathon.prizePoolAmount} formatter={formatINR} />
                  ) : (
                    hackathon.prizePoolDisplay
                  )}
                </p>
                {hackathon.prizePoolAmount > 0 && hackathon.prizeCurrency && hackathon.prizeCurrency !== 'INR' && (
                  <p className="text-[11px] text-[#94A3B8]">{hackathon.prizePoolDisplay}</p>
                )}
              </div>

              {hackathon.prizeBreakdown?.first && (
                <div className="w-full min-w-0 rounded-lg border border-[#7049F5]/30 bg-[#171E30] px-2.5 py-1.5 sm:w-auto sm:max-w-[46%] sm:text-right">
                  <span className="flex items-center justify-start gap-1 text-[10px] font-bold uppercase text-purple-300 sm:justify-end">
                    <Award className="h-3 w-3 shrink-0" />
                    1st Prize
                  </span>
                  <p className="truncate text-xs font-bold text-[#F8FAFC]">{hackathon.prizeBreakdown.first}</p>
                </div>
              )}
            </div>

            {variant === 'nearby' && averagePrizePoolInr > 0 && (
              <div className="mt-2.5 flex w-full items-center justify-between gap-2 border-t border-[#293047] pt-2 text-[11px]">
                <span className="text-[#94A3B8]">Area average:</span>
                <span className="font-bold text-[#398BFF]">{formatINR(averagePrizePoolInr)}</span>
              </div>
            )}
          </div>

          {variant === 'nearby' && hackathon.distanceKm != null && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#398BFF]/30 bg-[#398BFF]/15 px-2.5 py-1 font-semibold text-[#398BFF]">
                <Navigation className="h-3.5 w-3.5" />
                {hackathon.distanceKm} km away
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-[#94A3B8]">
            <div className="flex items-center gap-1.5 truncate">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#7049F5]" />
              <span className="truncate">
                Deadline: <strong className="text-[#F8FAFC]">{formatDate(hackathon.registrationDeadline)}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#398BFF]" />
              <span className="truncate">
                Event: <strong className="text-[#F8FAFC]">{formatDate(hackathon.eventStartDate)}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span className="truncate" title={hackathon.location?.venue || locationLabel}>
                {variant === 'nearby' && hackathon.location?.venue ? hackathon.location.venue : locationLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <Users className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
              <span className="truncate">
                {hackathon.teamMin === hackathon.teamMax
                  ? hackathon.teamMax === 1
                    ? 'Solo (1)'
                    : `${hackathon.teamMax} members`
                  : `${hackathon.teamMin || 1}–${hackathon.teamMax || 4} members`}
              </span>
            </div>
          </div>

          {hackathon.domains?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {hackathon.domains.slice(0, 3).map((d) => (
                <span
                  key={d}
                  className="rounded-md border border-[#293047] bg-[#202A40] px-2 py-0.5 text-[11px] font-medium text-[#94A3B8]"
                >
                  {d}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="mt-4 flex items-center justify-between border-t border-[#293047] pt-3">
          <span className="text-xs font-semibold text-amber-300">
            {hackathon.registrationDeadline ? getDaysLeftLabel(hackathon.registrationDeadline) : 'Open now'}
          </span>
          <span className="text-xs font-bold text-[#398BFF] group-hover:underline">View Details →</span>
        </div>
      </div>
    </article>
  );
}

export default memo(HackathonCard);
