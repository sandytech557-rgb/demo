import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Globe,
  GraduationCap,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { formatINR } from '../utils/format';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import HackathonCard from './HackathonCard';
import Pagination from './Pagination';

const NearbyMap = lazy(() => import('./NearbyMap'));

const RADIUS_OPTIONS = [
  { value: '10', label: 'Within 10 km' },
  { value: '25', label: 'Within 25 km' },
  { value: '50', label: 'Within 50 km' },
  { value: '100', label: 'Within 100 km' },
  { value: 'same_city', label: 'Same City' },
  { value: 'same_state', label: 'Same State' },
  { value: 'all', label: 'All India' },
];

export default function NearbySection({ onShownIdsChange }) {
  const { user, collegeProfile } = useAuth();
  const { playSound } = useSound();

  const [geoStatus, setGeoStatus] = useState('prompt'); // 'prompt' | 'college' | 'detecting' | 'granted' | 'denied' | 'manual'
  const [coords, setCoords] = useState({ lat: null, lng: null });
  const [resolvedLoc, setResolvedLoc] = useState({ city: '', state: '', pinCode: '' });

  const [manualCity, setManualCity] = useState('');
  const [manualState, setManualState] = useState('');
  const [manualPin, setManualPin] = useState('');
  const [radiusKm, setRadiusKm] = useState('50');
  const [minPrize, setMinPrize] = useState('0');
  const [mode, setMode] = useState('all');
  const [eventDate, setEventDate] = useState('');

  const [data, setData] = useState({ hackathons: [], onlineHackathons: [], stats: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nearbyPage, setNearbyPage] = useState(1);
  const NEARBY_PAGE_SIZE = 12;
  const mapSlotRef = useRef(null);
  const [shouldLoadMap, setShouldLoadMap] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (shouldLoadMap) return undefined;
    const el = mapSlotRef.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoadMap(true);
          obs.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [shouldLoadMap]);

  const fetchNearby = useCallback(
    async ({ lat, lng, city, state, pinCode, radius = radiusKm, prize = minPrize, m = mode, evDate = eventDate }) => {
      setLoading(true);
      setError('');
      setNearbyPage(1);
      try {
        const params = new URLSearchParams();
        if (lat != null && lng != null) {
          params.set('lat', String(lat));
          params.set('lng', String(lng));
        }
        if (city) params.set('city', city);
        if (state) params.set('state', state);
        if (pinCode) params.set('pinCode', pinCode);
        params.set('radiusKm', radius);
        if (Number(prize) > 0) params.set('minPrize', prize);
        if (m && m !== 'all') params.set('mode', m);
        if (evDate) params.set('eventDate', evDate);

        const res = await apiFetch(`/hackathons/nearby?${params.toString()}`);
        setData({
          hackathons: res.hackathons || [],
          onlineHackathons: res.onlineHackathons || [],
          stats: res.stats || null,
        });
        if (res.resolvedLocation) {
          setResolvedLoc((prev) => ({
            city: res.resolvedLocation.city || prev.city,
            state: res.resolvedLocation.state || prev.state,
            pinCode: res.resolvedLocation.pinCode || prev.pinCode,
            lat: res.resolvedLocation.lat ?? prev.lat,
            lng: res.resolvedLocation.lng ?? prev.lng,
          }));
        }
        if (onShownIdsChange) {
          onShownIdsChange((res.hackathons || []).map((h) => h._id));
        }
      } catch (err) {
        setError(err.message || 'Could not load nearby hackathons.');
      } finally {
        setLoading(false);
      }
    },
    [radiusKm, minPrize, mode, eventDate, onShownIdsChange]
  );

  const detectBrowserLocation = useCallback(() => {
    playSound('buttonClick');
    if (!navigator.geolocation) {
      setGeoStatus('denied');
      fetchNearby({ radius: 'all' });
      return;
    }

    setGeoStatus('detecting');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng });
        setGeoStatus('granted');

        try {
          const rev = await apiFetch(`/location/reverse?lat=${lat}&lng=${lng}`);
          const loc = rev.location || {};
          setResolvedLoc({ city: loc.city || '', state: loc.state || '', pinCode: loc.pinCode || '', lat, lng });
          setManualCity(loc.city || '');
          setManualState(loc.state || '');
          setManualPin(loc.pinCode || '');
          await fetchNearby({ lat, lng, city: loc.city, state: loc.state });
        } catch {
          await fetchNearby({ lat, lng });
        }
      },
      () => {
        setGeoStatus('denied');
        const pref = user?.locationPreference;
        if (pref?.city || pref?.state || pref?.pinCode) {
          setManualCity(pref.city || '');
          setManualState(pref.state || '');
          setManualPin(pref.pinCode || '');
          setCoords({ lat: pref.lat ?? null, lng: pref.lng ?? null });
          fetchNearby({
            lat: pref.lat,
            lng: pref.lng,
            city: pref.city,
            state: pref.state,
            pinCode: pref.pinCode,
            radius: String(pref.radiusKm || 100),
          });
        } else {
          setRadiusKm('all');
          fetchNearby({ radius: 'all' });
        }
      },
      { enableHighAccuracy: false, timeout: 6500, maximumAge: 300000 }
    );
  }, [fetchNearby, playSound, user]);

  // Privacy-first initialization: prioritize Student's College Location if saved; never silently probe GPS
  useEffect(() => {
    if (collegeProfile?.collegeCity || collegeProfile?.latitude != null) {
      setGeoStatus('college');
      setManualCity(collegeProfile.collegeCity || '');
      setManualState(collegeProfile.collegeState || '');
      setManualPin(collegeProfile.collegePincode || '');
      setCoords({ lat: collegeProfile.latitude ?? null, lng: collegeProfile.longitude ?? null });
      setRadiusKm('50');
      fetchNearby({
        lat: collegeProfile.latitude,
        lng: collegeProfile.longitude,
        city: collegeProfile.collegeCity,
        state: collegeProfile.collegeState,
        pinCode: collegeProfile.collegePincode,
        radius: '50',
      });
      return;
    }

    if (user?.locationPreference?.city) {
      const pref = user.locationPreference;
      setGeoStatus('manual');
      setManualCity(pref.city || '');
      setManualState(pref.state || '');
      setManualPin(pref.pinCode || '');
      setCoords({ lat: pref.lat ?? null, lng: pref.lng ?? null });
      setRadiusKm(String(pref.radiusKm || 100));
      fetchNearby({
        lat: pref.lat,
        lng: pref.lng,
        city: pref.city,
        state: pref.state,
        pinCode: pref.pinCode,
        radius: String(pref.radiusKm || 100),
      });
      return;
    }

    setGeoStatus('prompt');
    setRadiusKm('all');
    fetchNearby({ radius: 'all' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collegeProfile?.collegeCity, collegeProfile?.collegePincode, collegeProfile?.latitude]);

  const handleManualLocationSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const pin = String(manualPin || '').trim();
    if (pin && !/^\d{6}$/.test(pin)) {
      setError('Please enter a valid 6-digit Indian PIN code (e.g. 110001).');
      return;
    }
    setGeoStatus('manual');
    if (manualCity || manualState || pin) {
      try {
        const q = new URLSearchParams();
        if (manualCity) q.set('city', manualCity);
        if (manualState) q.set('state', manualState);
        if (pin) q.set('pinCode', pin);
        const res = await apiFetch(`/location/resolve?${q.toString()}`);
        const loc = res.location;
        if (loc) {
          setCoords({ lat: loc.lat, lng: loc.lng });
          setResolvedLoc(loc);
          await fetchNearby({
            lat: loc.lat,
            lng: loc.lng,
            city: loc.city || manualCity,
            state: loc.state || manualState,
            pinCode: loc.pinCode || pin,
          });
          return;
        }
      } catch {
        // Fallback to text matching
      }
    }
    await fetchNearby({ lat: null, lng: null, city: manualCity, state: manualState, pinCode: pin });
  };

  const handleQuickCity = async (city, state) => {
    playSound('toggle');
    setManualCity(city);
    setManualState(state);
    setManualPin('');
    setGeoStatus('manual');
    const nextRadius = radiusKm === 'all' ? '100' : radiusKm;
    setRadiusKm(nextRadius);
    try {
      const res = await apiFetch(`/location/resolve?city=${encodeURIComponent(city)}&state=${encodeURIComponent(state)}`);
      const loc = res.location;
      if (loc) {
        setCoords({ lat: loc.lat, lng: loc.lng });
        setResolvedLoc(loc);
        await fetchNearby({ lat: loc.lat, lng: loc.lng, city, state, radius: nextRadius });
        return;
      }
    } catch {
      // ignore
    }
    await fetchNearby({ city, state, radius: nextRadius });
  };

  const applyFilters = () => {
    playSound('buttonClick');
    fetchNearby({
      lat: coords.lat,
      lng: coords.lng,
      city: manualCity || resolvedLoc.city,
      state: manualState || resolvedLoc.state,
      pinCode: manualPin,
      radius: radiusKm,
      prize: minPrize,
      m: mode,
      evDate: eventDate,
    });
  };

  const activeUserPoint =
    coords.lat != null && coords.lng != null
      ? { lat: coords.lat, lng: coords.lng, city: manualCity || resolvedLoc.city, state: manualState || resolvedLoc.state }
      : null;

  return (
    <section id="nearby" className="scroll-mt-20 border-b border-[#293047] py-12">
      <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#6366F1]">
            02 · Regional Discovery
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
            Nearby Hackathons
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Offline and hybrid hackathons ordered by distance from your campus or selected city.
          </p>
        </div>

        <button
          type="button"
          onClick={detectBrowserLocation}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#398BFF]/40 bg-[#171E30] px-4 py-2 text-xs font-semibold text-[#398BFF] transition hover:bg-[#202A40] md:self-auto"
        >
          <LocateFixed className="h-4 w-4" />
          {geoStatus === 'detecting' ? 'Detecting GPS...' : 'Detect My Location'}
        </button>
      </div>

      {/* Controls Card */}
      <div className="rounded-xl border border-[#293047] bg-[#171E30] p-5 shadow-sm">
        {geoStatus === 'prompt' && (
          <div className="mb-4 flex flex-col justify-between gap-3 rounded-xl border border-[#398BFF]/35 bg-[#398BFF]/10 px-4 py-3 text-xs text-sky-200 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <LocateFixed className="mt-0.5 h-4 w-4 shrink-0 text-[#398BFF]" />
              <div>
                <strong className="text-[#F8FAFC]">Want distances tailored to your campus or current city?</strong>{' '}
                Allow device location detection when ready, set your College Campus in Profile, or enter a city/PIN below.
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link
                to="/profile"
                className="rounded-lg border border-[#7049F5]/40 bg-[#7049F5]/20 px-3 py-1.5 font-bold text-purple-200 hover:bg-[#7049F5]/30"
              >
                Set College Location
              </Link>
            </div>
          </div>
        )}

        {geoStatus === 'college' && collegeProfile && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#7049F5]/40 bg-[#7049F5]/15 px-4 py-2.5 text-xs text-purple-200">
            <span className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#7049F5]" />
              Distances calculated from your College:{' '}
              <strong className="text-[#F8FAFC]">
                {collegeProfile.collegeName} ({collegeProfile.collegeCity}, {collegeProfile.collegePincode})
              </strong>
            </span>
            <Link to="/profile" className="font-bold text-[#398BFF] hover:underline">
              Edit College
            </Link>
          </div>
        )}

        {geoStatus === 'denied' && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <strong>Location permission denied or unavailable.</strong> Select a city hub or enter your City, State, or
              PIN code below to view distances.
            </div>
          </div>
        )}

        {geoStatus === 'granted' && (resolvedLoc.city || coords.lat) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 px-4 py-2.5 text-xs text-emerald-200">
            <span className="flex items-center gap-2">
              <LocateFixed className="h-4 w-4 text-[#22C55E]" />
              Detected Location:{' '}
              <strong className="text-[#F8FAFC]">
                {resolvedLoc.city
                  ? `${resolvedLoc.city}${resolvedLoc.state ? ', ' + resolvedLoc.state : ''}`
                  : `${coords.lat?.toFixed(3)}, ${coords.lng?.toFixed(3)}`}
              </strong>
            </span>
            <span className="text-[#22C55E]">Haversine GPS active</span>
          </div>
        )}

        <form onSubmit={handleManualLocationSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="nearby-city-input" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">City</label>
            <input
              id="nearby-city-input"
              type="text"
              value={manualCity}
              onChange={(e) => setManualCity(e.target.value)}
              placeholder="e.g. Pune, Bengaluru"
              className="w-full rounded-xl border border-[#293047] bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#7049F5] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="nearby-state-input" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">State</label>
            <input
              id="nearby-state-input"
              type="text"
              value={manualState}
              onChange={(e) => setManualState(e.target.value)}
              placeholder="e.g. Maharashtra"
              className="w-full rounded-xl border border-[#293047] bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#7049F5] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="nearby-pin-input" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">PIN Code</label>
            <input
              id="nearby-pin-input"
              type="text"
              value={manualPin}
              onChange={(e) => setManualPin(e.target.value)}
              placeholder="e.g. 411001"
              className="w-full rounded-xl border border-[#293047] bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 focus:border-[#7049F5] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="nearby-radius-select" className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">Distance</label>
            <select
              id="nearby-radius-select"
              value={radiusKm}
              onChange={(e) => {
                setRadiusKm(e.target.value);
                fetchNearby({
                  lat: coords.lat,
                  lng: coords.lng,
                  city: manualCity || resolvedLoc.city,
                  state: manualState || resolvedLoc.state,
                  pinCode: manualPin,
                  radius: e.target.value,
                });
              }}
              className="w-full rounded-xl border border-[#293047] bg-[#090D18] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#7049F5] focus:outline-none"
            >
              {RADIUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="hs-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold"
            >
              <Search className="h-4 w-4" />
              Apply Location
            </button>
          </div>
        </form>

        {/* Quick Cities & Filters */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#293047] pt-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-[#94A3B8]">Quick Cities:</span>
            {[
              ['Pune', 'Maharashtra'],
              ['Bengaluru', 'Karnataka'],
              ['Delhi', 'Delhi'],
              ['Chennai', 'Tamil Nadu'],
              ['Hyderabad', 'Telangana'],
              ['Mumbai', 'Maharashtra'],
            ].map(([c, s]) => (
              <button
                key={c}
                type="button"
                onClick={() => handleQuickCity(c, s)}
                className={`rounded-full border px-2.5 py-1 font-medium transition ${
                  manualCity.toLowerCase() === c.toLowerCase()
                    ? 'border-[#398BFF] bg-[#398BFF]/15 text-[#398BFF]'
                    : 'border-[#293047] bg-[#202A40] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-[#94A3B8]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </span>
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                fetchNearby({
                  lat: coords.lat,
                  lng: coords.lng,
                  city: manualCity || resolvedLoc.city,
                  state: manualState || resolvedLoc.state,
                  pinCode: manualPin,
                  m: e.target.value,
                });
              }}
              className="rounded-lg border border-[#293047] bg-[#090D18] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC]"
            >
              <option value="all">Offline &amp; Hybrid</option>
              <option value="offline">Offline Only</option>
              <option value="hybrid">Hybrid Only</option>
              <option value="online">Include Online</option>
            </select>
            <select
              value={minPrize}
              onChange={(e) => {
                setMinPrize(e.target.value);
                fetchNearby({
                  lat: coords.lat,
                  lng: coords.lng,
                  city: manualCity || resolvedLoc.city,
                  state: manualState || resolvedLoc.state,
                  pinCode: manualPin,
                  prize: e.target.value,
                });
              }}
              className="rounded-lg border border-[#293047] bg-[#090D18] px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC]"
            >
              <option value="0">Any Prize</option>
              <option value="10000">₹10,000+</option>
              <option value="50000">₹50,000+</option>
              <option value="100000">₹1,00,000+</option>
            </select>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              onBlur={applyFilters}
              className="rounded-lg border border-[#293047] bg-[#090D18] px-2.5 py-1 text-xs text-[#F8FAFC]"
            />
          </div>
        </div>
      </div>

      {/* Average Prize Benchmark + Interactive Map */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-[#293047] bg-[#171E30] p-6 shadow-sm lg:col-span-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7049F5]/40 bg-[#7049F5]/15 px-3 py-1 text-xs font-semibold text-purple-200">
              <BarChart3 className="h-3.5 w-3.5" />
              Nearby Prize Benchmark
            </span>
            <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Average Nearby Prize Pool
            </p>
            <p className="mt-1 text-3xl font-extrabold text-[#F8FAFC] sm:text-4xl">
              {data.stats?.averagePrizePoolInr > 0 ? formatINR(data.stats.averagePrizePoolInr) : 'Undisclosed'}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#94A3B8]">
              {data.stats?.calculationExplanation || 'Calculating verified prize average for your area...'}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#293047] pt-4 text-xs">
            <div className="rounded-xl border border-[#293047] bg-[#090D18]/70 p-3">
              <span className="text-[#94A3B8]">Nearby Events</span>
              <p className="mt-0.5 text-lg font-bold text-[#F8FAFC]">{data.stats?.totalNearbyCount ?? 0}</p>
            </div>
            <div className="rounded-xl border border-[#293047] bg-[#090D18]/70 p-3">
              <span className="text-[#94A3B8]">Verified in Avg</span>
              <p className="mt-0.5 text-lg font-bold text-[#22C55E]">
                {data.stats?.includedInAverageCount ?? 0} events
              </p>
            </div>
          </div>
        </div>

        <div ref={mapSlotRef} className="lg:col-span-7">
          {shouldLoadMap ? (
            <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30] lg:h-full min-h-[270px]" />}>
              <NearbyMap userLocation={activeUserPoint} hackathons={data.hackathons} heightClass="h-72 lg:h-full min-h-[270px]" />
            </Suspense>
          ) : (
            <div className="h-72 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30] lg:h-full min-h-[270px]" />
          )}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="mt-6">
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {[1, 2, 3].map((i) => (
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
              onClick={applyFilters}
              className="mt-3 rounded-xl bg-[#7049F5] px-4 py-2 text-xs font-bold text-white hover:brightness-110"
            >
              Retry Nearby Search
            </button>
          </div>
        ) : data.hackathons.length === 0 ? (
          mode === 'online' && data.onlineHackathons?.length > 0 ? null : (
            <div className="rounded-2xl border border-[#293047] bg-[#171E30] p-8 text-center">
              <MapPin className="mx-auto h-10 w-10 text-[#94A3B8]/40" />
              <h3 className="mt-3 text-base font-bold text-[#F8FAFC]">No nearby hackathons in this radius</h3>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Expand your distance filter to <strong>Within 100 km</strong> or <strong>All India</strong>.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRadiusKm('all');
                  fetchNearby({ lat: coords.lat, lng: coords.lng, city: manualCity, state: manualState, radius: 'all' });
                }}
                className="mt-4 rounded-xl bg-[#398BFF] px-4 py-2 text-xs font-bold text-white"
              >
                Show All Indian Offline &amp; Hybrid Events
              </button>
            </div>
          )
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {data.hackathons
                .slice((nearbyPage - 1) * NEARBY_PAGE_SIZE, nearbyPage * NEARBY_PAGE_SIZE)
                .map((h) => (
                  <HackathonCard
                    key={h._id}
                    hackathon={h}
                    variant="nearby"
                    averagePrizePoolInr={data.stats?.averagePrizePoolInr || 0}
                  />
                ))}
            </div>
            <Pagination
              currentPage={nearbyPage}
              totalPages={Math.max(1, Math.ceil(data.hackathons.length / NEARBY_PAGE_SIZE))}
              totalItems={data.hackathons.length}
              pageSize={NEARBY_PAGE_SIZE}
              scrollTargetId="nearby"
              onPageChange={(nextPage) => setNearbyPage(nextPage)}
            />
          </>
        )}
      </div>

      {/* Separate Online Hackathons Subsection (geographical distance not applicable) */}
      {data.onlineHackathons?.length > 0 && (
        <div className="mt-10 border-t border-[#293047] pt-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#398BFF]/30 bg-[#398BFF]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#398BFF]">
                <Globe className="h-3.5 w-3.5" />
                Online Hackathons (Distance Not Applicable)
              </span>
              <h3 className="mt-2 text-lg font-extrabold text-[#F8FAFC]">
                Top Online Hackathons Open Anywhere
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Shown separately from offline/hybrid nearby events so virtual events never skew distance sorting.
              </p>
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {data.onlineHackathons.map((h) => (
              <HackathonCard key={h._id} hackathon={h} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
