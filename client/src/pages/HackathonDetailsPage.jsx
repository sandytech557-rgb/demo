import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BadgeCheck,
  Bookmark,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  GraduationCap,
  HelpCircle,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';
import AnimatedCounter from '../components/AnimatedCounter';
import RegistrationConfirmModal from '../components/RegistrationConfirmModal';
import {
  formatDate,
  formatDateTime,
  formatINR,
  getCountdownParts,
  getModeBadge,
  getRegistrationStateMeta,
  getStatusBadge,
  getUrlHostname,
  isValidOfficialUrl,
} from '../utils/format';

const NearbyMap = lazy(() => import('../components/NearbyMap'));

export default function HackathonDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    user,
    savedIds,
    toggleSave,
    recordRegistrationVisit,
    confirmSelfRegistration,
    removeRegistration,
    getRegistrationForHackathon,
  } = useAuth();
  const { playSound } = useSound();
  const { showToast } = useToast();
  const [bookmarkAnim, setBookmarkAnim] = useState('');

  const [hackathon, setHackathon] = useState(null);
  const [registration, setRegistration] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trackNotice, setTrackNotice] = useState('');
  const [portalWarning, setPortalWarning] = useState('');
  const [actionError, setActionError] = useState('');
  const [savingBookmark, setSavingBookmark] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [removingReg, setRemovingReg] = useState(false);
  const [countdown, setCountdown] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setPortalWarning('');
      setActionError('');
      setTrackNotice('');
      try {
        const res = await apiFetch(`/hackathons/${id}`);
        if (!active) return;
        setHackathon(res.hackathon);
        setRegistration(res.registration || null);
      } catch (err) {
        if (active) setError(err.message || 'Hackathon not found.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, user?._id]);

  // Keep live countdown ticking
  useEffect(() => {
    if (!hackathon?.registrationDeadline) return undefined;
    const update = () => setCountdown(getCountdownParts(hackathon.registrationDeadline));
    update();
    const timer = setInterval(update, 30000);
    return () => clearInterval(timer);
  }, [hackathon?.registrationDeadline]);

  if (loading) {
    return (
      <div className="w-full px-4 py-10 sm:px-6 lg:px-10">
        <div className="h-72 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]" />
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="h-96 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30] lg:col-span-8" />
          <div className="h-96 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30] lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (error || !hackathon) {
    return (
      <div className="w-full px-4 py-20 text-center sm:px-6 lg:px-10">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#293047] bg-[#171E30] p-8">
          <h1 className="text-2xl font-extrabold text-[#F8FAFC]">Hackathon Not Found</h1>
          <p className="mt-2 text-sm text-[#94A3B8]">{error || 'This hackathon may have been removed.'}</p>
          <Link
            to="/"
            className="hs-btn-primary mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Hackathons
          </Link>
        </div>
      </div>
    );
  }

  const activeRegistration = registration ?? getRegistrationForHackathon(hackathon._id);
  const regStateMeta = getRegistrationStateMeta(activeRegistration);
  const isSelfOrVerified = regStateMeta.state === 'self_reported' || regStateMeta.state === 'verified';

  const isSaved = savedIds.includes(hackathon._id);
  const statusBadge = getStatusBadge(hackathon.status);
  const modeBadge = getModeBadge(hackathon.mode);
  const hasValidOfficialUrl = isValidOfficialUrl(hackathon.officialRegistrationUrl);
  const effectiveDeadline = hackathon.registrationDeadline || hackathon.eventEndDate;
  const deadlinePassed = Boolean(effectiveDeadline) && new Date(effectiveDeadline) < new Date();
  const isClosed = hackathon.isArchived || hackathon.status === 'expired' || deadlinePassed;
  const cannotRegister = isClosed || !hasValidOfficialUrl;

  const handleSave = async () => {
    if (savingBookmark) return;
    setActionError('');
    setSavingBookmark(true);
    try {
      const nowSaved = await toggleSave(hackathon._id);
      setBookmarkAnim(nowSaved ? 'pop' : 'unpop');
      setTimeout(() => setBookmarkAnim(''), 340);
      playSound(nowSaved ? 'bookmark' : 'bookmarkRemove');
      showToast(
        nowSaved ? 'Saved to your bookmarked hackathons.' : 'Removed from saved hackathons.',
        nowSaved ? 'success' : 'info',
        { silent: true }
      );
    } catch (err) {
      if (err.message === 'AUTH_REQUIRED') {
        showToast('Sign in to bookmark hackathons.', 'info');
        navigate(`/auth?next=/hackathons/${hackathon.slug || hackathon._id}`);
      } else {
        const msg = err.message || 'Could not update bookmark. Please retry.';
        setActionError(msg);
        showToast(msg, 'error');
      }
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleRegisterClick = async (e) => {
    setActionError('');
    setPortalWarning('');

    if (!hasValidOfficialUrl) {
      e.preventDefault();
      const msg = 'Official registration URL is missing or invalid for this event.';
      setActionError(msg);
      showToast(msg, 'error');
      return;
    }
    if (isClosed) {
      e.preventDefault();
      const msg = 'Registration deadline has passed for this hackathon.';
      setActionError(msg);
      showToast(msg, 'error');
      return;
    }

    playSound('registerRedirect');

    // Run non-blocking availability check so unreachable organizer portals display helpful fallback links
    apiFetch(`/hackathons/${hackathon._id}/portal-check`)
      .then((res) => {
        if (res && (!res.valid || res.reachable === false)) {
          setPortalWarning(
            `${res.reason || 'Organizer portal appears unavailable right now.'} You can also try the Official Event Website or Original Source links below.`
          );
        }
      })
      .catch(() => {});

    if (!user) {
      setTrackNotice(
        `Opened ${getUrlHostname(hackathon.officialRegistrationUrl)} in a new tab. Sign in if you want to track visits and registration status.`
      );
      return;
    }

    // Only record link_visited (NEVER auto-mark as registered on click or tab focus)
    const visitResult = await recordRegistrationVisit(hackathon._id);
    if (!visitResult.ok) {
      setActionError(
        'Opened the official portal, but could not save the link visit status due to a network issue.'
      );
      return;
    }

    if (visitResult.registration) {
      setRegistration(visitResult.registration);
      if (visitResult.registration.status === 'link_visited') {
        setTrackNotice(
          'Official registration link opened. Click "Mark as Registered" once you complete registration on the organizer portal.'
        );
      }
    }
  };

  const handleOpenMarkRegistered = () => {
    setActionError('');
    if (!hasValidOfficialUrl) {
      const msg = 'Cannot mark registration: official registration URL is unavailable for this event.';
      setActionError(msg);
      showToast(msg, 'error');
      return;
    }
    if (isClosed) {
      const msg = 'Registration deadline has passed for this hackathon.';
      setActionError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!user) {
      showToast('Please sign in to track your registration status.', 'info');
      navigate(`/auth?next=/hackathons/${hackathon.slug || hackathon._id}`);
      return;
    }
    setConfirmError('');
    setConfirmModalOpen(true);
  };

  const handleConfirmRegistration = async (payload) => {
    if (confirmSubmitting) return;
    setConfirmError('');
    setConfirmSubmitting(true);
    try {
      const savedReg = await confirmSelfRegistration(hackathon._id, payload);
      setRegistration(savedReg);
      setConfirmModalOpen(false);
      setTrackNotice('Saved as Self-Reported Registration in your Student Dashboard.');
      playSound('bookmark');
      showToast('Saved as Self-Reported Registration.', 'success', { silent: true });
    } catch (err) {
      const msg = err.message || 'Could not save self-reported registration. Please retry.';
      setConfirmError(msg);
      showToast(msg, 'error');
    } finally {
      setConfirmSubmitting(false);
    }
  };

  const handleResetRegistration = async () => {
    if (!user || removingReg) return;
    setRemovingReg(true);
    setActionError('');
    try {
      await removeRegistration(hackathon._id);
      setRegistration(null);
      setTrackNotice('Registration status reset to Not Registered.');
      showToast('Removed from tracked registrations.', 'info');
    } catch (err) {
      const msg = err.message || 'Could not remove registration.';
      setActionError(msg);
      showToast(msg, 'error');
    } finally {
      setRemovingReg(false);
    }
  };

  return (
    <div className="bg-[#090D18] pb-28 text-[#F8FAFC] lg:pb-16">
      {/* LARGE DARK EVENT BANNER HEADER */}
      <div className="relative overflow-hidden border-b border-[#293047] bg-[#111827]">
        {hackathon.coverImage && (
          <img
            src={hackathon.coverImage}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"
            loading="eager"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#090D18]/75 via-[#111827]/90 to-[#090D18]" />

        <div className="relative w-full px-4 py-10 sm:px-6 lg:px-10">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8] transition hover:text-[#F8FAFC]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Discover Hackathons
          </Link>

          <div className="mt-6 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="min-w-0 flex-1 max-w-4xl">
              <div className="flex flex-wrap items-center gap-2">
                {hackathon.featured && (
                  <span className="hs-btn-primary inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold">
                    <Sparkles className="h-3.5 w-3.5" />
                    Featured Opportunity
                  </span>
                )}
                {hackathon.verified ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#22C55E]/30 bg-[#22C55E]/15 px-3 py-1 text-xs font-semibold text-[#22C55E]">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified Source ({hackathon.sourcePlatform?.toUpperCase()})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
                    Unverified Listing ({hackathon.sourcePlatform?.toUpperCase() || 'EXTERNAL'})
                  </span>
                )}
                <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${modeBadge.cls}`}>
                  {modeBadge.label}
                </span>
                <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusBadge.cls}`}>
                  {statusBadge.label}
                </span>
              </div>

              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-4xl">
                {hackathon.title}
              </h1>

              {hackathon.tagline && (
                <p className="mt-2 text-base text-[#94A3B8]">{hackathon.tagline}</p>
              )}

              <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[#94A3B8]">
                <Building2 className="h-4 w-4 text-[#398BFF]" />
                <span>
                  Organized by <strong className="text-[#F8FAFC]">{hackathon.organizerName}</strong> ({hackathon.organizerType})
                </span>
                {hackathon.level && (
                  <>
                    <span>•</span>
                    <span className="text-[#F8FAFC]">{hackathon.level}-Level</span>
                  </>
                )}
              </p>
            </div>

            {/* Live Deadline Countdown Pill */}
            <div className="shrink-0 rounded-2xl border border-[#293047] bg-[#171E30]/95 px-5 py-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                Registration Countdown
              </p>
              {countdown && !countdown.expired ? (
                <div className="mt-2 flex items-center gap-3 text-center">
                  <div className="rounded-lg border border-[#293047] bg-[#202A40] px-2.5 py-1.5">
                    <span className="block text-lg font-extrabold text-[#F8FAFC]">{countdown.days}</span>
                    <span className="text-[10px] uppercase text-[#94A3B8]">Days</span>
                  </div>
                  <div className="rounded-lg border border-[#293047] bg-[#202A40] px-2.5 py-1.5">
                    <span className="block text-lg font-extrabold text-[#F8FAFC]">{countdown.hours}</span>
                    <span className="text-[10px] uppercase text-[#94A3B8]">Hrs</span>
                  </div>
                  <div className="rounded-lg border border-[#293047] bg-[#202A40] px-2.5 py-1.5">
                    <span className="block text-lg font-extrabold text-[#F8FAFC]">{countdown.minutes}</span>
                    <span className="text-[10px] uppercase text-[#94A3B8]">Min</span>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 text-sm font-bold text-rose-400">
                  {countdown?.expired ? 'Registration Closed' : formatDate(hackathon.registrationDeadline)}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BODY CONTENT + STICKY SIDEBAR */}
      <div className="w-full px-4 py-10 sm:px-6 lg:px-10">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* LEFT 8 COLUMNS */}
          <div className="space-y-6 lg:col-span-8">
            {/* 1. About Hackathon */}
            <section className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
              <h2 className="text-lg font-extrabold text-[#F8FAFC]">1. About the Hackathon</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#94A3B8]">
                {hackathon.description || hackathon.tagline}
              </p>
            </section>

            {/* 2. Problem Statement & Theme */}
            <section className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
              <h2 className="text-lg font-extrabold text-[#F8FAFC]">2. Problem Statement &amp; Theme</h2>
              <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#7049F5]/30 bg-[#7049F5]/10 px-3 py-1.5 text-xs font-bold text-purple-300">
                Theme: {hackathon.theme || 'Open Innovation'}
              </div>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#94A3B8]">
                {hackathon.problemStatement ||
                  'Build an innovative, working software/AI solution addressing the official problem statement or open tracks announced by the organizer.'}
              </p>
            </section>

            {/* 3. Prize Pool & Breakdown */}
            <section className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
                <Trophy className="h-5 w-5 text-amber-400" />
                3. Prize Pool &amp; Breakdown
              </h2>

              <div className="mt-4 rounded-xl border border-[#7049F5]/30 bg-[#202A40] p-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                  Total Prize Pool
                </span>
                <p className="mt-1 text-2xl font-extrabold text-[#F8FAFC]">
                  {hackathon.prizePoolAmount > 0 ? (
                    <AnimatedCounter value={hackathon.prizePoolAmount} formatter={formatINR} />
                  ) : (
                    hackathon.prizePoolDisplay
                  )}
                </p>
                {hackathon.prizePoolAmount > 0 && hackathon.prizeCurrency !== 'INR' && (
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Original declared amount: {hackathon.prizePoolDisplay}
                  </p>
                )}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Award className="h-4 w-4" />
                    1st Prize
                  </span>
                  <p className="mt-1.5 text-sm font-bold text-[#F8FAFC]">
                    {hackathon.prizeBreakdown?.first || 'Refer official prize tiers'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#293047] bg-[#111827] p-4">
                  <span className="text-xs font-bold text-[#94A3B8]">2nd Prize</span>
                  <p className="mt-1.5 text-sm font-bold text-[#F8FAFC]">
                    {hackathon.prizeBreakdown?.second || 'Refer official prize tiers'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#293047] bg-[#111827] p-4">
                  <span className="text-xs font-bold text-[#94A3B8]">3rd Prize</span>
                  <p className="mt-1.5 text-sm font-bold text-[#F8FAFC]">
                    {hackathon.prizeBreakdown?.third || 'Refer official prize tiers'}
                  </p>
                </div>
              </div>

              {hackathon.prizeBreakdown?.otherPrizes?.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">Additional Awards</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#94A3B8]">
                    {hackathon.prizeBreakdown.otherPrizes.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* 4. Eligibility, Required Skills & Team Rules */}
            <section className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
              <h2 className="text-lg font-extrabold text-[#F8FAFC]">
                4. Eligibility, Required Skills &amp; Team Rules
              </h2>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#293047] bg-[#111827] p-4">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#94A3B8]">
                    <GraduationCap className="h-4 w-4 text-[#7049F5]" />
                    Eligible B.Tech Branches
                  </span>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(hackathon.eligibleBranches && hackathon.eligibleBranches.length > 0
                      ? hackathon.eligibleBranches
                      : ['See official eligibility rules']
                    ).map(
                      (b) => (
                        <span
                          key={b}
                          className="rounded-md border border-[#7049F5]/30 bg-[#7049F5]/10 px-2.5 py-1 text-xs font-semibold text-purple-300"
                        >
                          {b}
                        </span>
                      )
                    )}
                  </div>
                  {hackathon.eligibilityText && (
                    <p className="mt-2.5 text-xs text-[#94A3B8]">{hackathon.eligibilityText}</p>
                  )}
                </div>

                <div className="rounded-xl border border-[#293047] bg-[#111827] p-4">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#94A3B8]">
                    <Users className="h-4 w-4 text-[#398BFF]" />
                    Participation &amp; Team Size
                  </span>
                  <p className="mt-2 text-sm font-bold text-[#F8FAFC]">{hackathon.participationType}</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Team size:{' '}
                    <strong className="text-[#F8FAFC]">
                      {hackathon.teamMin === hackathon.teamMax
                        ? `${hackathon.teamMax} member(s)`
                        : `${hackathon.teamMin || 1} to ${hackathon.teamMax || 4} members`}
                    </strong>
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Difficulty: <strong className="text-[#F8FAFC]">{hackathon.difficulty || 'Intermediate'}</strong>
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                  Required Skills &amp; Technologies
                </h3>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {[...(hackathon.skills || []), ...(hackathon.domains || [])]
                    .filter((v, i, arr) => arr.indexOf(v) === i)
                    .map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-[#398BFF]/30 bg-[#398BFF]/10 px-3 py-1 text-xs font-semibold text-sky-300"
                      >
                        {item}
                      </span>
                    ))}
                </div>
              </div>
            </section>

            {/* 5. Schedule */}
            <section className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
                <Calendar className="h-5 w-5 text-[#398BFF]" />
                5. Hackathon Schedule &amp; Rounds
              </h2>

              {hackathon.schedule?.length > 0 ? (
                <div className="mt-4 space-y-4">
                  {hackathon.schedule.map((item, idx) => (
                    <div key={idx} className="relative border-l-2 border-[#7049F5] pl-4">
                      <span className="text-xs font-bold uppercase text-[#398BFF]">{item.date || 'TBA'}</span>
                      <h3 className="text-sm font-bold text-[#F8FAFC]">{item.phase}</h3>
                      {item.description && <p className="mt-1 text-xs text-[#94A3B8]">{item.description}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#293047] bg-[#111827] p-3.5 text-xs">
                    <span className="font-semibold text-[#94A3B8]">Registration Window</span>
                    <p className="mt-1 font-bold text-[#F8FAFC]">
                      {formatDate(hackathon.registrationStartDate)} → {formatDate(hackathon.registrationDeadline)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#293047] bg-[#111827] p-3.5 text-xs">
                    <span className="font-semibold text-[#94A3B8]">Hackathon Dates</span>
                    <p className="mt-1 font-bold text-[#F8FAFC]">
                      {formatDate(hackathon.eventStartDate)} → {formatDate(hackathon.eventEndDate)}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* 6. Rules & FAQs */}
            <section className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
                <HelpCircle className="h-5 w-5 text-[#7049F5]" />
                6. Rules &amp; FAQs
              </h2>

              {hackathon.rules?.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">Official Rules</h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[#94A3B8]">
                    {hackathon.rules.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {hackathon.faqs?.length > 0 ? (
                <div className="mt-5 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
                    Frequently Asked Questions
                  </h3>
                  {hackathon.faqs.map((faq, idx) => (
                    <div key={idx} className="rounded-xl border border-[#293047] bg-[#111827] p-4">
                      <p className="text-sm font-bold text-[#F8FAFC]">{faq.question}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#94A3B8]">
                  For track-specific FAQs and submission guidelines, check the official organizer portal.
                </p>
              )}
            </section>
          </div>

          {/* RIGHT 4 COLUMNS: STICKY SIDEBAR CTA + KEY DATES + VENUE MAP + ORGANIZER */}
          <aside className="lg:col-span-4">
            <div className="space-y-6 lg:sticky lg:top-24">
              {/* Primary Sticky CTA Card */}
              <div className="rounded-[16px] border border-[var(--accent-primary-border)] bg-[#171E30] p-5 shadow-sm">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-300">
                  Total Prize Pool
                </span>
                <p className="mt-1 text-2xl font-extrabold text-[#F8FAFC]">
                  {hackathon.prizePoolAmount > 0 ? (
                    <AnimatedCounter value={hackathon.prizePoolAmount} formatter={formatINR} />
                  ) : (
                    hackathon.prizePoolDisplay
                  )}
                </p>
                {hackathon.prizePoolAmount > 0 && hackathon.prizeCurrency !== 'INR' && (
                  <p className="text-xs text-[#94A3B8]">{hackathon.prizePoolDisplay}</p>
                )}

                <div className="mt-4 flex flex-col gap-2.5">
                  {cannotRegister ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-[#293047] bg-[#202A40] px-5 py-3 text-sm font-bold text-[#94A3B8]"
                    >
                      {!hasValidOfficialUrl ? 'Official Link Unavailable' : 'Registration Closed'}
                      <ExternalLink className="h-4 w-4" />
                    </button>
                  ) : (
                    <a
                      href={hackathon.officialRegistrationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleRegisterClick}
                      className="hs-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold"
                    >
                      {isSelfOrVerified ? 'Visit Official Portal' : 'Register Now'}
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}

                  {!isSelfOrVerified && !cannotRegister && (
                    <button
                      type="button"
                      onClick={handleOpenMarkRegistered}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#398BFF]/40 bg-[#398BFF]/15 px-4 py-2.5 text-sm font-bold text-[#F8FAFC] transition hover:bg-[#398BFF]/25"
                    >
                      <CheckCircle2 className="h-4 w-4 text-[#398BFF]" />
                      Mark as Registered
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={savingBookmark}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                      bookmarkAnim === 'pop'
                        ? 'animate-bookmark-pop'
                        : bookmarkAnim === 'unpop'
                          ? 'animate-bookmark-unpop'
                          : ''
                    } ${
                      isSaved
                        ? 'border-[#7049F5] bg-[#7049F5]/15 text-purple-200'
                        : 'border-[#293047] bg-[#111827] text-[#F8FAFC] hover:bg-[#202A40]'
                    } disabled:opacity-60`}
                  >
                    <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-[#7049F5] text-[#7049F5]' : ''}`} />
                    {savingBookmark ? 'Saving...' : isSaved ? 'Saved in Bookmarks' : 'Save Hackathon'}
                  </button>
                </div>

                {/* 4-State Registration Tracking Box */}
                <div className="mt-4 rounded-xl border border-[#293047] bg-[#111827] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                      Your Status
                    </span>
                    <span
                      data-testid="registration-status-badge"
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${regStateMeta.badgeCls}`}
                    >
                      {regStateMeta.state === 'verified' && <BadgeCheck className="h-3.5 w-3.5" />}
                      {regStateMeta.state === 'self_reported' && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {regStateMeta.label}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">{regStateMeta.description}</p>
                  {activeRegistration?.verification?.referenceId && regStateMeta.state === 'verified' && (
                    <p className="mt-1.5 text-[11px] font-semibold text-[#22C55E]">
                      Ref: {activeRegistration.verification.referenceId}
                    </p>
                  )}
                  {regStateMeta.state === 'self_reported' && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#293047] pt-2 text-[11px]">
                      <Link to="/dashboard" className="font-bold text-[#398BFF] hover:underline">
                        Manage in Dashboard →
                      </Link>
                      <button
                        type="button"
                        onClick={handleResetRegistration}
                        disabled={removingReg}
                        className="font-semibold text-[#94A3B8] hover:text-rose-400 disabled:opacity-50"
                      >
                        {removingReg ? 'Resetting...' : 'Reset Status'}
                      </button>
                    </div>
                  )}
                  {!user && (
                    <div className="mt-2 border-t border-[#293047] pt-2 text-[11px]">
                      <Link
                        to={`/auth?next=/hackathons/${hackathon.slug || hackathon._id}`}
                        className="font-bold text-[#398BFF] hover:underline"
                      >
                        Sign in to track personal registration status →
                      </Link>
                    </div>
                  )}
                </div>

                {trackNotice && (
                  <p className="mt-2.5 rounded-lg border border-[#398BFF]/30 bg-[#398BFF]/10 px-2.5 py-1.5 text-xs text-sky-200">
                    {trackNotice}
                  </p>
                )}
                {portalWarning && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{portalWarning}</span>
                  </div>
                )}
                {actionError && (
                  <p className="mt-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
                    {actionError}
                  </p>
                )}
              </div>

              {/* Key Dates */}
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                  <Clock className="h-4 w-4 text-[#7049F5]" />
                  Important Dates
                </h3>
                <dl className="mt-4 space-y-3 text-xs">
                  <div className="flex justify-between gap-2 border-b border-[#293047] pb-2">
                    <dt className="text-[#94A3B8]">Registration Starts</dt>
                    <dd className="font-semibold text-[#F8FAFC]">{formatDate(hackathon.registrationStartDate)}</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#293047] pb-2">
                    <dt className="text-[#94A3B8]">Registration Ends</dt>
                    <dd className="font-bold text-rose-400">{formatDate(hackathon.registrationDeadline)}</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#293047] pb-2">
                    <dt className="text-[#94A3B8]">Event Starts</dt>
                    <dd className="font-semibold text-[#F8FAFC]">{formatDate(hackathon.eventStartDate)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#94A3B8]">Event Ends</dt>
                    <dd className="font-semibold text-[#F8FAFC]">{formatDate(hackathon.eventEndDate)}</dd>
                  </div>
                </dl>
              </div>

              {/* Venue & Map */}
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                  <MapPin className="h-4 w-4 text-rose-400" />
                  Venue Details
                </h3>
                <p className="mt-3 text-sm font-semibold text-[#F8FAFC]">
                  {hackathon.mode === 'online'
                    ? 'Online / Remote Participation'
                    : hackathon.location?.venue || 'Venue details on official page'}
                </p>
                {(hackathon.location?.city || hackathon.location?.state) && (
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    {[hackathon.location.city, hackathon.location.state, hackathon.location.country]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                {hackathon.availableSeats != null && (
                  <p className="mt-2 inline-block rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/15 px-2.5 py-1 text-xs font-bold text-[#22C55E]">
                    Verified Available Seats: {hackathon.availableSeats}
                  </p>
                )}

                {hackathon.location?.lat != null && hackathon.location?.lng != null && (
                  <div className="mt-4">
                    <Suspense
                      fallback={<div className="h-48 animate-pulse rounded-2xl border border-[#293047] bg-[#111827]" />}
                    >
                      <NearbyMap userLocation={null} hackathons={[hackathon]} heightClass="h-48" />
                    </Suspense>
                  </div>
                )}
              </div>

              {/* Organizer Info & Verified Sources */}
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                  <Building2 className="h-4 w-4 text-[#398BFF]" />
                  Organizer &amp; Official Links
                </h3>
                <p className="mt-3 text-base font-bold text-[#F8FAFC]">{hackathon.organizerName}</p>
                <p className="text-xs font-medium text-[#94A3B8]">{hackathon.organizerType} Organizer</p>
                {hackathon.organizerId?.contactEmail && (
                  <p className="mt-2 text-xs text-[#94A3B8]">Contact: {hackathon.organizerId.contactEmail}</p>
                )}

                <div className="mt-4 space-y-2.5">
                  <a
                    href={hackathon.officialWebsiteUrl || hackathon.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#293047] bg-[#111827] px-4 py-2.5 text-xs font-bold text-[#F8FAFC] transition hover:bg-[#202A40]"
                  >
                    <Globe className="h-3.5 w-3.5 text-[#398BFF]" />
                    Official Event Website
                  </a>

                  <a
                    href={hackathon.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-[#94A3B8] transition hover:text-[#398BFF]"
                  >
                    Original Source ({hackathon.sourcePlatform})
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-[#293047] pt-3 text-[11px] text-[#94A3B8]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#22C55E]" />
                  <span>Last verified: {formatDateTime(hackathon.lastVerifiedAt)}</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* MOBILE STICKY BOTTOM CTA */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#293047] bg-[#111827] px-4 py-3 shadow-md lg:hidden">
        <div className="flex w-full items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#94A3B8]">Prize Pool</p>
            <p className="truncate text-sm font-extrabold text-[#F8FAFC]">
              {hackathon.prizePoolAmount > 0 ? formatINR(hackathon.prizePoolAmount) : hackathon.prizePoolDisplay}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={savingBookmark}
              aria-label="Save hackathon"
              className={`rounded-xl border p-2.5 transition ${
                isSaved
                  ? 'border-[#7049F5] bg-[#7049F5]/20 text-purple-200'
                  : 'border-[#293047] bg-[#171E30] text-[#94A3B8]'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-[#7049F5] text-[#7049F5]' : ''}`} />
            </button>
            {!isSelfOrVerified && !cannotRegister && (
              <button
                type="button"
                onClick={handleOpenMarkRegistered}
                className="rounded-xl border border-[#398BFF]/40 bg-[#398BFF]/15 px-3 py-2.5 text-xs font-bold text-[#F8FAFC]"
              >
                Mark Registered
              </button>
            )}
            {cannotRegister ? (
              <button
                type="button"
                disabled
                className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border border-[#293047] bg-[#202A40] px-4 py-2.5 text-xs font-bold text-[#94A3B8]"
              >
                {!hasValidOfficialUrl ? 'Unavailable' : 'Closed'}
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            ) : (
              <a
                href={hackathon.officialRegistrationUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleRegisterClick}
                className="hs-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
              >
                {isSelfOrVerified ? 'Official Portal' : 'Register Now'}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>

      <RegistrationConfirmModal
        isOpen={confirmModalOpen}
        hackathon={hackathon}
        onClose={() => {
          if (!confirmSubmitting) setConfirmModalOpen(false);
        }}
        onConfirm={handleConfirmRegistration}
        submitting={confirmSubmitting}
        error={confirmError}
        initialTeamName={activeRegistration?.teamName || ''}
        initialNotes={activeRegistration?.notes || ''}
      />
    </div>
  );
}
