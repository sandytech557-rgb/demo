import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Compass,
  RefreshCw,
  Search,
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
    <div className="w-full flex-1 bg-[#090D18] text-[#F8FAFC]">
      {/* A. HERO SECTION */}
      <section className="relative overflow-visible border-b border-[#293047] bg-[#090D18]">
        <div className="w-full px-4 py-10 sm:px-6 sm:py-14 lg:px-10">
          <div className="max-w-4xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#6366F1]">
              Hackathon Index · B.Tech CSE, IT &amp; Engineering
            </p>

            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-5xl sm:leading-[1.12]">
              Verified hackathons for B.Tech CS students.
            </h1>

            <p className="mt-3.5 max-w-2xl text-base leading-relaxed text-[#94A3B8]">
              Compare verified prize pools, check eligibility and team sizes, locate nearby campus events, and register directly on official organizer portals.
            </p>

            {/* Search Bar + Live Dropdown */}
            <div ref={heroSearchBoxRef} className="relative z-40 mt-6">
              <form
                onSubmit={handleHeroSearchSubmit}
                className="flex flex-col gap-2 rounded-xl border border-[#293047] bg-[#171E30] p-1.5 shadow-sm transition focus-within:border-[#6366F1] sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={heroSearch}
                    onChange={(e) => setHeroSearch(e.target.value)}
                    onKeyDown={handleHeroKeyDown}
                    onFocus={() => heroSearch.trim().length >= 2 && setQuickOpen(true)}
                    placeholder="Search by hackathon name, technology, or organizer..."
                    aria-label="Search hackathons by name, technology or organizer"
                    aria-expanded={quickOpen}
                    aria-autocomplete="list"
                    className="w-full rounded-lg bg-transparent py-2.5 pl-10 pr-9 text-sm text-[#F8FAFC] placeholder-[#94A3B8] focus:outline-none"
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
                      className="absolute right-2.5 top-2 rounded-md p-1 text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#6366F1] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5558E6]"
                >
                  Search Hackathons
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

            {/* Quick Navigation & Data Source Note */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href="#featured"
                onClick={() => playSound('navClick')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#293047] bg-[#171E30] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] transition hover:border-[#6366F1] hover:bg-[#202A40]"
              >
                <Trophy className="h-3.5 w-3.5 text-[#6366F1]" />
                Featured Prize Pools
              </a>
              <a
                href="#nearby"
                onClick={() => playSound('navClick')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#293047] bg-[#171E30] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] transition hover:border-[#6366F1] hover:bg-[#202A40]"
              >
                <Compass className="h-3.5 w-3.5 text-[#398BFF]" />
                Nearby Campus Events
              </a>
              <span className="hidden items-center gap-1.5 pl-1 text-xs text-[#94A3B8] sm:inline-flex">
                <BadgeCheck className="h-3.5 w-3.5 text-[#22C55E]" />
                Direct official registration links
              </span>
            </div>
          </div>

          {/* Real Database Telemetry Strip (Single Crisp Bar) */}
          {stats && (
            <div className="mt-10 grid grid-cols-2 divide-y divide-[#293047] rounded-xl border border-[#293047] bg-[#111827] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">Verified Active</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#F8FAFC]">
                  <AnimatedCounter value={stats.activeVerified || 0} />
                </p>
              </div>
              <div className="px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">Disclosed Prize Pool</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#F8FAFC]">
                  {stats.totalPrizePoolInr > 0 ? (
                    <AnimatedCounter value={stats.totalPrizePoolInr} formatter={formatINR} />
                  ) : (
                    'Active'
                  )}
                </p>
              </div>
              <div className="px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">Host Cities</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#F8FAFC]">
                  <AnimatedCounter value={stats.citiesCount || 0} />
                </p>
              </div>
              <div className="px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">Prize-Pool Events</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#F8FAFC]">
                  <AnimatedCounter value={stats.featuredCount || 0} />
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* MAIN CONTENT SECTIONS */}
      <main className="w-full px-4 pb-10 sm:px-6 lg:px-10">
        {/* B. FEATURED HIGH PRIZE POOL HACKATHONS */}
        <section id="featured" className="scroll-mt-20 border-b border-[#293047] py-12">
          <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#6366F1]">
                01 · Prize Pools
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
                Featured High Prize Pool Hackathons
              </h2>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Sorted from highest verified prize pool to lowest. Open any listing for problem statements, schedule, and official links.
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
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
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
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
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
