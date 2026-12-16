import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Compass, Filter, RotateCcw, Search } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useSound } from '../context/SoundContext';
import HackathonCard from './HackathonCard';

const DOMAIN_OPTIONS = [
  'all',
  'AI/ML',
  'Web Development',
  'App Development',
  'Data Science',
  'Cybersecurity',
  'Blockchain',
  'Cloud',
  'Open Source',
  'IoT',
  'Competitive Programming',
];

export default function ExploreSection({ excludeIds = [], externalSearch = '', externalDomain = 'all', onDomainChange }) {
  const { playSound } = useSound();
  const [search, setSearch] = useState(externalSearch);
  const [domain, setDomain] = useState(externalDomain);
  const [minPrize, setMinPrize] = useState('0');
  const [deadlineBefore, setDeadlineBefore] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [mode, setMode] = useState('all');
  const [organizerType, setOrganizerType] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [level, setLevel] = useState('all');
  const [sort, setSort] = useState('highest_prize');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);

  const [result, setResult] = useState({ hackathons: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (externalSearch !== undefined) {
      setSearch(externalSearch);
      setPage(1);
    }
  }, [externalSearch]);

  useEffect(() => {
    if (externalDomain !== undefined) {
      setDomain(externalDomain);
      setPage(1);
    }
  }, [externalDomain]);

  const fetchExplore = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      const activeDomain = domain || 'all';
      if (search.trim()) params.set('search', search.trim());
      if (activeDomain !== 'all') params.set('domain', activeDomain);
      if (Number(minPrize) > 0) params.set('minPrize', minPrize);
      if (deadlineBefore) params.set('deadlineBefore', deadlineBefore);
      if (locationFilter.trim()) params.set('location', locationFilter.trim());
      if (mode !== 'all') params.set('mode', mode);
      if (organizerType !== 'all') params.set('organizerType', organizerType);
      if (difficulty !== 'all') params.set('difficulty', difficulty);
      if (level !== 'all') params.set('level', level);
      params.set('sort', sort);
      params.set('archived', archived ? 'true' : 'false');
      params.set('page', String(page));
      params.set('limit', '20');

      if (!archived && excludeIds.length > 0 && !search.trim() && activeDomain === 'all') {
        params.set('excludeIds', excludeIds.join(','));
      }

      const data = await apiFetch(`/hackathons/explore?${params.toString()}`);
      setResult(data);
    } catch (err) {
      setError(err.message || 'Failed to load hackathons.');
    } finally {
      setLoading(false);
    }
  }, [
    search,
    domain,
    minPrize,
    deadlineBefore,
    locationFilter,
    mode,
    organizerType,
    difficulty,
    level,
    sort,
    archived,
    page,
    excludeIds,
  ]);

  useEffect(() => {
    const t = setTimeout(fetchExplore, 350);
    return () => clearTimeout(t);
  }, [fetchExplore]);

  const resetFilters = () => {
    setSearch('');
    setDomain('all');
    if (onDomainChange) onDomainChange('all');
    setMinPrize('0');
    setDeadlineBefore('');
    setLocationFilter('');
    setMode('all');
    setOrganizerType('all');
    setDifficulty('all');
    setLevel('all');
    setSort('highest_prize');
    setArchived(false);
    setPage(1);
  };

  return (
    <section id="explore" className="scroll-mt-20 py-14">
      <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7049F5]/30 bg-[#7049F5]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-purple-300">
            <Compass className="h-3.5 w-3.5" />
            Complete Directory
          </span>
          <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-3xl">
            All Upcoming Hackathons
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Remaining verified competitions excluding already-featured hackathons, 20 per page.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#293047] bg-[#171E30] p-1">
          <button
            type="button"
            onClick={() => {
              playSound('toggle');
              setArchived(false);
              setPage(1);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              !archived ? 'bg-gradient-to-r from-[#7049F5] to-[#398BFF] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Upcoming &amp; Open
          </button>
          <button
            type="button"
            onClick={() => {
              playSound('toggle');
              setArchived(true);
              setPage(1);
            }}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              archived ? 'bg-[#202A40] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Expired / Archive
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="rounded-2xl border border-[#293047] bg-[#171E30] p-4 shadow-lg">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by hackathon name, technology, college, or organizer..."
              className="w-full rounded-xl border border-[#293047] bg-[#090D18] py-2 pl-9 pr-3 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#7049F5] focus:outline-none"
            />
          </div>

          <input
            type="text"
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Location (City, State, or Country)"
            className="w-full rounded-xl border border-[#293047] bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#7049F5] focus:outline-none"
          />

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-[#293047] bg-[#090D18] px-3 py-2 text-sm font-medium text-[#F8FAFC] focus:border-[#7049F5] focus:outline-none"
          >
            <option value="highest_prize">Sort: Highest Prize Pool</option>
            <option value="nearest_deadline">Sort: Nearest Deadline</option>
            <option value="recently_added">Sort: Recently Added</option>
            <option value="upcoming_event">Sort: Upcoming Event Date</option>
          </select>
        </div>

        <div className="mt-3 grid gap-2.5 border-t border-[#293047] pt-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7">
          <select
            value={domain}
            onChange={(e) => {
              setDomain(e.target.value);
              if (onDomainChange) onDomainChange(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#293047] bg-[#090D18] px-2.5 py-2 text-xs font-medium text-[#F8FAFC]"
          >
            {DOMAIN_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d === 'all' ? 'Tech: All Domains' : d}
              </option>
            ))}
          </select>

          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#293047] bg-[#090D18] px-2.5 py-2 text-xs font-medium text-[#F8FAFC]"
          >
            <option value="all">Mode: All</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="hybrid">Hybrid</option>
          </select>

          <select
            value={minPrize}
            onChange={(e) => {
              setMinPrize(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#293047] bg-[#090D18] px-2.5 py-2 text-xs font-medium text-[#F8FAFC]"
          >
            <option value="0">Prize: Any</option>
            <option value="10000">₹10,000+</option>
            <option value="50000">₹50,000+</option>
            <option value="100000">₹1,00,000+</option>
            <option value="500000">₹5,00,000+</option>
          </select>

          <select
            value={organizerType}
            onChange={(e) => {
              setOrganizerType(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#293047] bg-[#090D18] px-2.5 py-2 text-xs font-medium text-[#F8FAFC]"
          >
            <option value="all">Organizer: All</option>
            <option value="College">College</option>
            <option value="Company">Company</option>
            <option value="Community">Community</option>
          </select>

          <select
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#293047] bg-[#090D18] px-2.5 py-2 text-xs font-medium text-[#F8FAFC]"
          >
            <option value="all">Level: All</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>

          <select
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#293047] bg-[#090D18] px-2.5 py-2 text-xs font-medium text-[#F8FAFC]"
          >
            <option value="all">Scope: All</option>
            <option value="College">College-Level</option>
            <option value="National">National</option>
            <option value="International">International</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={deadlineBefore}
              onChange={(e) => {
                setDeadlineBefore(e.target.value);
                setPage(1);
              }}
              title="Deadline before"
              className="w-full rounded-xl border border-[#293047] bg-[#090D18] px-2 py-1.5 text-xs text-[#F8FAFC]"
            />
            <button
              type="button"
              onClick={resetFilters}
              title="Reset Filters"
              className="shrink-0 rounded-xl border border-[#293047] bg-[#202A40] p-2 text-[#94A3B8] transition hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="mt-5 flex items-center justify-between text-xs text-[#94A3B8]">
        <span className="flex items-center gap-1.5 font-medium">
          <Filter className="h-3.5 w-3.5 text-[#398BFF]" />
          Showing <strong className="text-[#F8FAFC]">{result.hackathons.length}</strong> of{' '}
          <strong className="text-[#F8FAFC]">{result.total}</strong> {archived ? 'archived' : 'upcoming'} hackathons
        </span>
      </div>

      {/* Grid */}
      <div className="mt-4">
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-80 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30] p-5">
                <div className="h-24 rounded-xl bg-[#202A40]" />
                <div className="mt-4 h-5 w-3/4 rounded bg-[#202A40]" />
                <div className="mt-4 h-16 rounded-xl bg-[#111827]" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/40 bg-[#171E30] p-6 text-center text-sm text-rose-300">
            <p>{error}</p>
            <button
              type="button"
              onClick={fetchExplore}
              className="mt-3 rounded-xl bg-[#7049F5] px-4 py-2 text-xs font-bold text-white hover:brightness-110"
            >
              Retry Search
            </button>
          </div>
        ) : result.hackathons.length === 0 ? (
          <div className="rounded-2xl border border-[#293047] bg-[#171E30] p-10 text-center">
            <Compass className="mx-auto h-10 w-10 text-[#94A3B8]/40" />
            <h3 className="mt-3 text-base font-bold text-[#F8FAFC]">No hackathons matched your filters</h3>
            <p className="mt-1 text-sm text-[#94A3B8]">Clear one or more filters to view all opportunities.</p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-xl bg-[#7049F5] px-4 py-2 text-xs font-bold text-white"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {result.hackathons.map((h) => (
              <HackathonCard key={h._id} hackathon={h} />
            ))}
          </div>
        )}
      </div>

      {/* Pagination */}
      {result.totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-xl border border-[#293047] bg-[#171E30] px-4 py-2 text-xs font-bold text-[#F8FAFC] transition hover:bg-[#202A40] disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs font-semibold text-[#94A3B8]">
            Page <strong className="text-[#F8FAFC]">{result.page}</strong> of {result.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= result.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-xl border border-[#293047] bg-[#171E30] px-4 py-2 text-xs font-bold text-[#F8FAFC] transition hover:bg-[#202A40] disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
