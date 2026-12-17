import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Code2,
  Compass,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { formatINR } from '../utils/format';
import { useSound } from '../context/SoundContext';
import AnimatedCounter from '../components/AnimatedCounter';
import RevealSection from '../components/RevealSection';
import HackathonCard from '../components/HackathonCard';

const NearbySection = lazy(() => import('../components/NearbySection'));
const TechCategoriesSection = lazy(() => import('../components/TechCategoriesSection'));
const ExploreSection = lazy(() => import('../components/ExploreSection'));

function AbstractTechVisual() {
  return (
    <div className="relative hidden select-none lg:block" aria-hidden="true">
      <div className="relative rounded-2xl border border-[#293047] bg-[#111827]/90 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#293047] pb-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
          </div>
          <span className="rounded-md border border-[#293047] bg-[#171E30] px-2.5 py-0.5 font-mono text-[11px] text-[#94A3B8]">
            hacksphere://cse-radar
          </span>
        </div>

        <svg viewBox="0 0 360 220" className="mt-3 h-auto w-full">
          <defs>
            <linearGradient id="hsLineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7049F5" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#398BFF" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="hsBarGrad" x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#7049F5" />
              <stop offset="100%" stopColor="#398BFF" />
            </linearGradient>
          </defs>

          {/* Subtle Grid */}
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="16" y1={y} x2="344" y2={y} stroke="#293047" strokeDasharray="3 4" strokeWidth="1" />
          ))}

          {/* Network Topology Nodes */}
          <path
            d="M44 152 L118 96 L194 128 L270 58 L322 86"
            fill="none"
            stroke="url(#hsLineGrad)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {[
            { cx: 44, cy: 152, r: 6, color: '#398BFF' },
            { cx: 118, cy: 96, r: 7, color: '#7049F5' },
            { cx: 194, cy: 128, r: 6, color: '#398BFF' },
            { cx: 270, cy: 58, r: 8, color: '#22C55E' },
            { cx: 322, cy: 86, r: 6, color: '#7049F5' },
          ].map((node, idx) => (
            <g key={idx}>
              <circle cx={node.cx} cy={node.cy} r={node.r + 6} fill={node.color} fillOpacity="0.16" />
              <circle cx={node.cx} cy={node.cy} r={node.r} fill="#090D18" stroke={node.color} strokeWidth="2.5" />
            </g>
          ))}

          {/* Bottom Activity Bars */}
          {[32, 48, 40, 62, 54, 78, 66, 86, 72, 92].map((h, idx) => (
            <rect
              key={idx}
              x={28 + idx * 31}
              y={205 - h * 0.42}
              width="14"
              height={h * 0.42}
              rx="4"
              fill="url(#hsBarGrad)"
              fillOpacity={0.35 + idx * 0.06}
            />
          ))}
        </svg>

        <div className="mt-3 grid grid-cols-3 gap-2 text-left">
          <div className="rounded-xl border border-[#293047] bg-[#171E30] px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">Track</p>
            <p className="mt-0.5 text-xs font-bold text-[#F8FAFC]">AI / ML &amp; Sys</p>
          </div>
          <div className="rounded-xl border border-[#293047] bg-[#171E30] px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">Eligibility</p>
            <p className="mt-0.5 text-xs font-bold text-[#22C55E]">B.Tech CSE/IT</p>
          </div>
          <div className="rounded-xl border border-[#293047] bg-[#171E30] px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">Links</p>
            <p className="mt-0.5 text-xs font-bold text-[#398BFF]">Official Only</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const { playSound } = useSound();
  const navigate = useNavigate();
  const [heroSearch, setHeroSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedDomain, setSelectedDomain] = useState('all');
  const [nearbyIds, setNearbyIds] = useState([]);

  // Quick live dropdown inside hero search
  const [quickResults, setQuickResults] = useState([]);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const heroSearchBoxRef = useRef(null);

  const [featured, setFeatured] = useState([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [featuredError, setFeaturedError] = useState('');
  const [stats, setStats] = useState(null);

  const loadTop = useCallback(async () => {
    setFeaturedLoading(true);
    setFeaturedError('');
    try {
      const [featRes, statsRes] = await Promise.all([
        apiFetch('/hackathons/featured?limit=6'),
        apiFetch('/hackathons/stats'),
      ]);
      setFeatured(featRes.hackathons || []);
      setStats(statsRes);
    } catch (err) {
      setFeaturedError(err.message || 'Failed to load featured hackathons.');
    } finally {
      setFeaturedLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTop();
  }, [loadTop]);

  // Debounced quick search dropdown for Hero search bar
  useEffect(() => {
    const q = heroSearch.trim();
    if (q.length < 2) {
      setQuickResults([]);
      setQuickError('');
      setActiveIndex(-1);
      setQuickOpen(false);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setQuickLoading(true);
      setQuickError('');
      setQuickOpen(true);
      try {
        const res = await apiFetch(`/hackathons?search=${encodeURIComponent(q)}&limit=6`, {
          signal: controller.signal,
        });
        setQuickResults(res.hackathons || []);
        setActiveIndex(-1);
      } catch (err) {
        if (err.name === 'AbortError') return;
        setQuickResults([]);
        setQuickError('Unable to fetch search suggestions right now. Press Explore Hackathons to filter.');
      } finally {
        setQuickLoading(false);
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [heroSearch]);

  useEffect(() => {
    const onOutside = (e) => {
      if (heroSearchBoxRef.current && !heroSearchBoxRef.current.contains(e.target)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleNearbyIds = useCallback((ids) => {
    setNearbyIds(ids || []);
  }, []);

  // Exclude featured IDs (and localized nearby IDs when <= 15) from Section E so cards are not duplicated
  const excludeFeaturedIds = useMemo(() => {
    const featIds = featured.map((h) => h._id);
    if (nearbyIds.length > 0 && nearbyIds.length <= 15) {
      return Array.from(new Set([...featIds, ...nearbyIds]));
    }
    return featIds;
  }, [featured, nearbyIds]);

  const handleHeroSearchSubmit = (e) => {
    e.preventDefault();
    playSound('buttonClick');
    if (quickOpen && activeIndex >= 0 && quickResults[activeIndex]) {
      const target = quickResults[activeIndex];
      setQuickOpen(false);
      navigate(`/hackathons/${target.slug || target._id}`);
      return;
    }
    setQuickOpen(false);
    setAppliedSearch(heroSearch.trim());
    document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleHeroKeyDown = (e) => {
    if (!quickOpen && e.key === 'ArrowDown' && quickResults.length > 0) {
      setQuickOpen(true);
      setActiveIndex(0);
      return;
    }
    if (!quickOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1 < quickResults.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : quickResults.length - 1));
    } else if (e.key === 'Escape') {
      setQuickOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleSelectTechCategory = (domainFilter) => {
    playSound('toggle');
    setSelectedDomain((prev) => (prev === domainFilter ? 'all' : domainFilter));
    document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="bg-[#090D18] text-[#F8FAFC]">
      {/* A. HERO SECTION */}
      <section className="relative overflow-visible border-b border-[#293047] bg-[#090D18]">
        {/* Decorative glows & floating tech particles (clipped inside background layer only) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="animate-hero-glow absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#7049F5]/18 blur-3xl" />
          <div
            className="animate-hero-glow absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-[#398BFF]/18 blur-3xl"
            style={{ animationDelay: '3s' }}
          />
          <span className="animate-float-particle absolute left-[12%] top-[22%] h-2 w-2 rounded-full bg-[#7049F5]/45" />
          <span
            className="animate-float-particle absolute left-[46%] top-[16%] h-1.5 w-1.5 rounded-full bg-[#398BFF]/55"
            style={{ animationDelay: '1.8s' }}
          />
          <span
            className="animate-float-particle absolute right-[18%] top-[28%] h-2.5 w-2.5 rounded-full border border-[#7049F5]/40"
            style={{ animationDelay: '3.2s' }}
          />
          <span
            className="animate-float-particle absolute left-[28%] bottom-[18%] h-1.5 w-1.5 rounded-full bg-[#22C55E]/45"
            style={{ animationDelay: '4.4s' }}
          />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-[#7049F5]/35 bg-[#7049F5]/10 px-3.5 py-1.5 text-xs font-semibold text-purple-300">
                <Code2 className="h-3.5 w-3.5 text-[#398BFF]" />
                Exclusively for B.Tech CSE, IT, AI/ML, Data Science &amp; Cyber Security
              </div>

              <h1
                className="animate-fade-up mt-5 text-4xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-5xl lg:text-[3.4rem] lg:leading-[1.1]"
                style={{ animationDelay: '60ms' }}
              >
                Discover. Build.{' '}
                <span className="bg-gradient-to-r from-[#7049F5] to-[#398BFF] bg-clip-text text-transparent">
                  Compete. Win.
                </span>
              </h1>

              <p
                className="animate-fade-up mt-4 max-w-2xl text-base leading-relaxed text-[#94A3B8] sm:text-lg"
                style={{ animationDelay: '120ms' }}
              >
                Your gateway to the best hackathons, coding competitions and innovation challenges.
              </p>

              {/* Large Search Bar + Live Dropdown */}
              <div ref={heroSearchBoxRef} className="animate-fade-up relative z-40 mt-7" style={{ animationDelay: '180ms' }}>
                <form
                  onSubmit={handleHeroSearchSubmit}
                  className="flex flex-col gap-2.5 rounded-2xl border border-[#293047] bg-[#171E30] p-2 shadow-xl transition focus-within:border-[#7049F5]/70 sm:flex-row sm:items-center"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-3 h-5 w-5 text-[#94A3B8]" />
                    <input
                      type="text"
                      value={heroSearch}
                      onChange={(e) => setHeroSearch(e.target.value)}
                      onKeyDown={handleHeroKeyDown}
                      onFocus={() => heroSearch.trim().length >= 2 && setQuickOpen(true)}
                      placeholder="Search by hackathon name, technology or organizer..."
                      aria-label="Search hackathons by name, technology or organizer"
                      aria-expanded={quickOpen}
                      aria-autocomplete="list"
                      className="w-full rounded-xl bg-transparent py-2.5 pl-11 pr-9 text-sm text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none"
                    />
                    {heroSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeroSearch('');
                          setAppliedSearch('');
                          setQuickResults([]);
                          setQuickError('');
                          setActiveIndex(-1);
                          setQuickOpen(false);
                        }}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-2.5 rounded-md p-1 text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#7049F5]/20 transition hover:brightness-110"
                  >
                    Explore Hackathons
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                {/* Live Search Dropdown */}
                {quickOpen && (
                  <div
                    role="listbox"
                    className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-[#293047] bg-[#171E30] shadow-2xl"
                  >
                    {quickLoading ? (
                      <div className="flex items-center gap-2 px-4 py-3.5 text-xs text-[#94A3B8]">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#7049F5]" />
                        Searching verified hackathons...
                      </div>
                    ) : quickError ? (
                      <div className="px-4 py-3.5 text-xs text-rose-400">{quickError}</div>
                    ) : quickResults.length === 0 ? (
                      <div className="px-4 py-3.5 text-xs text-[#94A3B8]">
                        No instant match for &ldquo;{heroSearch}&rdquo;. Press Explore Hackathons to filter all events.
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#293047]">
                        {quickResults.map((item, idx) => {
                          const prizeVal = item.prizePoolAmount || item.prizePoolInr || 0;
                          const isHighlighted = idx === activeIndex;
                          return (
                            <li key={item._id} role="option" aria-selected={isHighlighted}>
                              <Link
                                to={`/hackathons/${item.slug || item._id}`}
                                onClick={() => setQuickOpen(false)}
                                className={`flex items-center justify-between gap-3 px-4 py-3 text-sm transition ${
                                  isHighlighted ? 'bg-[#202A40]' : 'hover:bg-[#202A40]'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold text-[#F8FAFC]">{item.title}</p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                                    <span className="truncate">{item.organizerName}</span>
                                    <span className="rounded border border-[#293047] px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                                      {item.mode || 'online'}
                                    </span>
                                  </div>
                                </div>
                                <span className="shrink-0 rounded-md border border-[#7049F5]/30 bg-[#7049F5]/10 px-2.5 py-1 text-xs font-bold text-purple-300">
                                  {prizeVal > 0 ? formatINR(prizeVal) : item.prizePoolDisplay || 'Perks'}
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="animate-fade-up mt-5 flex flex-wrap items-center gap-3" style={{ animationDelay: '230ms' }}>
                <a
                  href="#featured"
                  onClick={() => playSound('navClick')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#293047] bg-[#171E30] px-4 py-2.5 text-xs font-bold text-[#F8FAFC] transition hover:-translate-y-0.5 hover:border-[#7049F5] hover:bg-[#202A40]"
                >
                  <Sparkles className="h-4 w-4 text-[#7049F5]" />
                  Featured Prize Pools
                </a>
                <a
                  href="#nearby"
                  onClick={() => playSound('navClick')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#293047] bg-[#171E30] px-4 py-2.5 text-xs font-bold text-[#F8FAFC] transition hover:-translate-y-0.5 hover:border-[#398BFF] hover:bg-[#202A40]"
                >
                  <Compass className="h-4 w-4 text-[#398BFF]" />
                  View Nearby Events
                </a>
                <div className="hidden items-center gap-1.5 pl-2 text-xs text-[#94A3B8] sm:inline-flex">
                  <BadgeCheck className="h-4 w-4 text-[#22C55E]" />
                  <span>Direct official organizer links only</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <AbstractTechVisual />
            </div>
          </div>

          {/* Real Database Statistics Strip */}
          {stats && (
            <div className="mt-12 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
              <div className="rounded-2xl border border-[#293047] bg-[#171E30] p-4 transition hover:border-[#7049F5]/40">
                <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                  <BadgeCheck className="h-4 w-4 text-[#22C55E]" />
                  Verified Active
                </div>
                <p className="mt-1.5 text-2xl font-extrabold text-[#F8FAFC]">
                  <AnimatedCounter value={stats.activeVerified || 0} />
                </p>
              </div>
              <div className="rounded-2xl border border-[#293047] bg-[#171E30] p-4 transition hover:border-[#7049F5]/40">
                <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  Verified Prize Pool
                </div>
                <p className="mt-1.5 text-xl font-extrabold text-[#F8FAFC] sm:text-2xl">
                  {stats.totalPrizePoolInr > 0 ? (
                    <AnimatedCounter value={stats.totalPrizePoolInr} formatter={formatINR} />
                  ) : (
                    'Active'
                  )}
                </p>
              </div>
              <div className="rounded-2xl border border-[#293047] bg-[#171E30] p-4 transition hover:border-[#7049F5]/40">
                <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                  <MapPin className="h-4 w-4 text-[#398BFF]" />
                  Host Cities
                </div>
                <p className="mt-1.5 text-2xl font-extrabold text-[#F8FAFC]">
                  <AnimatedCounter value={stats.citiesCount || 0} />
                </p>
              </div>
              <div className="rounded-2xl border border-[#293047] bg-[#171E30] p-4 transition hover:border-[#7049F5]/40">
                <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                  <Building2 className="h-4 w-4 text-[#7049F5]" />
                  Prize-Pool Events
                </div>
                <p className="mt-1.5 text-2xl font-extrabold text-[#F8FAFC]">
                  <AnimatedCounter value={stats.featuredCount || 0} />
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* MAIN CONTENT SECTIONS */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* B. FEATURED HIGH PRIZE POOL HACKATHONS */}
        <section id="featured" className="scroll-mt-20 border-b border-[#293047] py-14">
          <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#7049F5]/35 bg-[#7049F5]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-purple-300">
                <Sparkles className="h-3.5 w-3.5 text-[#7049F5]" />
                Highest Prize Pools First
              </div>
              <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-3xl">
                Featured High Prize Pool Hackathons
              </h2>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Sorted strictly from highest verified prize pool to lowest. Click any hackathon to view complete problem statements and official links.
              </p>
            </div>
            <a
              href="#explore"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#398BFF] transition hover:text-[#7049F5]"
            >
              Browse All Upcoming
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          {featuredLoading ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-[430px] animate-pulse rounded-[16px] border border-[#293047] bg-[#171E30]" />
              ))}
            </div>
          ) : featuredError ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
              <p className="text-sm font-semibold text-rose-300">{featuredError}</p>
              <button
                type="button"
                onClick={loadTop}
                className="mt-3 inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-[#171E30] px-4 py-2 text-xs font-bold text-[#F8FAFC] hover:bg-[#202A40]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : featured.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#293047] bg-[#111827] p-12 text-center">
              <Trophy className="mx-auto h-10 w-10 text-[#94A3B8]" />
              <p className="mt-3 text-base font-bold text-[#F8FAFC]">No verified featured hackathons right now</p>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Check the upcoming explore section below or sync verified hackathons from the Admin console.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featured.map((hackathon, idx) => (
                <RevealSection key={hackathon._id} delayMs={Math.min(idx * 55, 275)}>
                  <HackathonCard hackathon={hackathon} variant="featured" />
                </RevealSection>
              ))}
            </div>
          )}
        </section>

        {/* C. NEARBY HACKATHONS */}
        <Suspense fallback={<div className="my-8 h-48 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]/60" />}>
          <RevealSection>
            <NearbySection onShownIdsChange={handleNearbyIds} />
          </RevealSection>
        </Suspense>

        {/* D. EXPLORE BY TECHNOLOGY */}
        <Suspense fallback={<div className="my-8 h-40 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]/60" />}>
          <RevealSection>
            <TechCategoriesSection
              activeDomain={selectedDomain}
              onSelectCategory={handleSelectTechCategory}
            />
          </RevealSection>
        </Suspense>

        {/* E. ALL UPCOMING HACKATHONS */}
        <Suspense fallback={<div className="my-8 h-48 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]/60" />}>
          <RevealSection>
            <ExploreSection
              excludeIds={excludeFeaturedIds}
              externalSearch={appliedSearch}
              externalDomain={selectedDomain}
              onDomainChange={setSelectedDomain}
            />
          </RevealSection>
        </Suspense>
      </main>
    </div>
  );
}
