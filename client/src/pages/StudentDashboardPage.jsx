import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BadgeCheck,
  Bell,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  ExternalLink,
  Github,
  LayoutDashboard,
  Linkedin,
  LogIn,
  MapPin,
  RefreshCw,
  Save,
  Settings,
  Sparkles,
  Trash2,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import {
  formatDate,
  formatINR,
  getDaysLeftLabel,
  getRegistrationStateMeta,
  isValidOfficialUrl,
} from '../utils/format';
import AnimatedCounter from '../components/AnimatedCounter';
import LightBackgroundSelector from '../components/LightBackgroundSelector';
import HackathonCard from '../components/HackathonCard';
import LocationPermissionCard from '../components/LocationPermissionCard';
import CollegeProfileCard from '../components/CollegeProfileCard';
import RegistrationConfirmModal from '../components/RegistrationConfirmModal';
import Pagination from '../components/Pagination';
import { resetScrollToTop } from '../components/ScrollManager';

const DASH_PAGE_SIZE = 12;

const BRANCHES = ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security', 'CS & Allied'];

const SIDEBAR_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'explore', label: 'Explore Hackathons', icon: Compass },
  { id: 'saved', label: 'Saved Hackathons', icon: Bookmark },
  { id: 'registrations', label: 'My Registrations', icon: ClipboardCheck },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const inputCls =
  'mt-1 w-full rounded-xl border border-[#293047] bg-[#111827] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none transition focus:border-[#7049F5]';
const labelCls = 'text-xs font-semibold text-[#94A3B8]';

export default function StudentDashboardPage({ initialTab = 'overview' }) {
  const {
    user,
    collegeProfile,
    loading: authLoading,
    updateProfile,
    saveCollegeProfile,
    clearSavedLocation,
    savedIds,
    confirmSelfRegistration,
    updateRegistration,
    removeRegistration,
    loadStudentData,
  } = useAuth();
  const { soundEnabled, volume, toggleSound, setVolume, playSound } = useSound();
  const { showToast } = useToast();
  const [deviceLocState, setDeviceLocState] = useState(null);
  const [locPermState, setLocPermState] = useState('prompt');
  const [confirmRegTarget, setConfirmRegTarget] = useState(null);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmError, setConfirmError] = useState('');

  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const validTabs = useMemo(
    () => new Set(['overview', 'explore', 'saved', 'registrations', 'notifications', 'profile', 'settings']),
    []
  );
  const resolvedInitialTab = urlTab && validTabs.has(urlTab) ? urlTab : initialTab;
  const [activeTab, setActiveTab] = useState(resolvedInitialTab);
  const [savedHackathons, setSavedHackathons] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [exploreList, setExploreList] = useState([]);
  const [explorePage, setExplorePage] = useState(1);
  const [exploreMeta, setExploreMeta] = useState({ total: 0, totalPages: 1 });
  const [exploreLoading, setExploreLoading] = useState(false);
  const [savedPage, setSavedPage] = useState(1);
  const [regPage, setRegPage] = useState(1);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashError, setDashError] = useState('');

  // Profile & Settings form state
  const [savingForm, setSavingForm] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    collegeName: '',
    degree: 'B.Tech',
    branch: 'CSE',
    currentYear: 3,
    graduationYear: 2027,
    city: '',
    state: '',
    pinCode: '',
    skills: '',
    githubUrl: '',
    linkedinUrl: '',
    radiusKm: 100,
    autoDetect: true,
  });

  useEffect(() => {
    const nextTab = urlTab && validTabs.has(urlTab) ? urlTab : initialTab;
    setActiveTab(nextTab);
  }, [initialTab, urlTab, validTabs]);

  useEffect(() => {
    if (collegeProfile) {
      setLocPermState(collegeProfile.locationPermission || 'prompt');
      setDeviceLocState(collegeProfile.deviceLocation || null);
    }
  }, [collegeProfile]);

  useEffect(() => {
    if (user) {
      setForm({
        fullName: user.fullName || '',
        collegeName: user.collegeName || '',
        degree: user.degree || 'B.Tech',
        branch: user.branch || 'CSE',
        currentYear: user.currentYear || 3,
        graduationYear: user.graduationYear || 2027,
        city: user.locationPreference?.city || user.city || '',
        state: user.locationPreference?.state || user.state || '',
        pinCode: user.locationPreference?.pinCode || user.pinCode || '',
        skills: (user.skills || []).join(', '),
        githubUrl: user.githubUrl || '',
        linkedinUrl: user.linkedinUrl || '',
        radiusKm: user.locationPreference?.radiusKm || 100,
        autoDetect: user.locationPreference?.autoDetect ?? true,
      });
    }
  }, [user]);

  const fetchDashboardData = useCallback(async () => {
    if (!user) return;
    setDashLoading(true);
    setDashError('');
    try {
      const [savedRes, regRes, notifRes, recRes, expRes] = await Promise.all([
        apiFetch('/student/saved'),
        apiFetch('/student/registrations'),
        apiFetch('/student/notifications'),
        apiFetch('/student/recommendations'),
        apiFetch('/hackathons?page=1&limit=12&sort=highest_prize'),
      ]);
      setSavedHackathons(savedRes.hackathons || []);
      setRegistrations(regRes.registrations || []);
      setNotifications(notifRes.notifications || []);
      setRecommendations(recRes.hackathons || []);
      setExploreList(expRes.hackathons || []);
      setExploreMeta({
        total: expRes.total ?? (expRes.hackathons?.length || 0),
        totalPages: expRes.totalPages || 1,
      });
      setExplorePage(expRes.page || 1);
    } catch (err) {
      setDashError(err.message || 'Could not load dashboard data.');
    } finally {
      setDashLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (collegeProfile) {
      setLocPermState(collegeProfile.locationPermission || 'prompt');
      setDeviceLocState(collegeProfile.deviceLocation || null);
    }
  }, [collegeProfile]);

  useEffect(() => {
    if (user) {
      fetchDashboardData();
    } else if (!authLoading) {
      setDashLoading(false);
    }
  }, [user, authLoading, fetchDashboardData]);

  const handleExplorePageChange = useCallback(
    async (nextPage) => {
      setExplorePage(nextPage);
      setExploreLoading(true);
      try {
        const expRes = await apiFetch(`/hackathons?page=${nextPage}&limit=12&sort=highest_prize`);
        setExploreList(expRes.hackathons || []);
        setExploreMeta({
          total: expRes.total ?? (expRes.hackathons?.length || 0),
          totalPages: expRes.totalPages || 1,
        });
      } catch (err) {
        showToast(err.message || 'Could not load hackathon page.', 'error');
      } finally {
        setExploreLoading(false);
      }
    },
    [showToast]
  );

  const visibleSavedHackathons = useMemo(
    () => savedHackathons.filter((h) => h && savedIds.includes(String(h._id))),
    [savedHackathons, savedIds]
  );

  // Real-data aggregations for overview charts
  const upcomingDeadlines = useMemo(() => {
    const now = Date.now();
    const seen = new Set();
    const items = [];
    for (const h of visibleSavedHackathons) {
      if (h && h.registrationDeadline && new Date(h.registrationDeadline).getTime() >= now && !seen.has(h._id)) {
        seen.add(h._id);
        items.push({ ...h, sourceType: 'Saved' });
      }
    }
    for (const r of registrations) {
      const h = r.hackathonId;
      if (h && h.registrationDeadline && new Date(h.registrationDeadline).getTime() >= now && !seen.has(h._id)) {
        seen.add(h._id);
        const sourceType =
          r.status === 'verified'
            ? 'Verified'
            : r.status === 'self_reported'
              ? 'Self-Reported'
              : 'Link Visited';
        items.push({ ...h, sourceType });
      }
    }
    items.sort((a, b) => new Date(a.registrationDeadline) - new Date(b.registrationDeadline));
    return items.slice(0, 5);
  }, [visibleSavedHackathons, registrations]);

  const registeredOnlyCount = useMemo(
    () => registrations.filter((r) => r.status === 'self_reported' || r.status === 'verified').length,
    [registrations]
  );

  const linkVisitedCount = useMemo(
    () => registrations.filter((r) => r.status === 'link_visited').length,
    [registrations]
  );

  const modeBreakdown = useMemo(() => {
    const counts = { online: 0, offline: 0, hybrid: 0 };
    for (const h of visibleSavedHackathons) {
      const m = (h.mode || 'online').toLowerCase();
      if (counts[m] !== undefined) counts[m] += 1;
    }
    const total = visibleSavedHackathons.length || 1;
    return [
      { label: 'Online', count: counts.online, pct: Math.round((counts.online / total) * 100), color: 'bg-[#398BFF]' },
      { label: 'Offline', count: counts.offline, pct: Math.round((counts.offline / total) * 100), color: 'bg-[#7049F5]' },
      { label: 'Hybrid', count: counts.hybrid, pct: Math.round((counts.hybrid / total) * 100), color: 'bg-[#22C55E]' },
    ];
  }, [visibleSavedHackathons]);

  const registrationStatusBreakdown = useMemo(() => {
    const counts = { verified: 0, self_reported: 0, link_visited: 0, not_registered: 0 };
    const trackedIds = new Set();
    for (const r of registrations) {
      const hId = String(r.hackathonId?._id || r.hackathonId || '');
      if (hId) trackedIds.add(hId);
      if (r.status === 'verified') counts.verified += 1;
      else if (r.status === 'self_reported') counts.self_reported += 1;
      else if (r.status === 'link_visited') counts.link_visited += 1;
    }
    for (const h of visibleSavedHackathons) {
      if (h?._id && !trackedIds.has(String(h._id))) {
        counts.not_registered += 1;
      }
    }
    const total = counts.verified + counts.self_reported + counts.link_visited + counts.not_registered || 1;
    return [
      { label: 'Verified Registration', count: counts.verified, pct: Math.round((counts.verified / total) * 100), color: 'bg-[#22C55E]' },
      { label: 'Self-Reported Registration', count: counts.self_reported, pct: Math.round((counts.self_reported / total) * 100), color: 'bg-[#398BFF]' },
      { label: 'Registration Link Visited', count: counts.link_visited, pct: Math.round((counts.link_visited / total) * 100), color: 'bg-amber-400' },
      { label: 'Not Registered (Saved Only)', count: counts.not_registered, pct: Math.round((counts.not_registered / total) * 100), color: 'bg-slate-400' },
    ];
  }, [registrations, visibleSavedHackathons]);

  const handleStageChange = async (hackathonId, progressStage) => {
    try {
      const updated = await updateRegistration(hackathonId, { progressStage });
      if (updated) {
        setRegistrations((prev) =>
          prev.map((r) => (r.hackathonId?._id === hackathonId ? { ...r, progressStage } : r))
        );
      }
      showToast('Participation stage updated.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not update progress stage.', 'error');
    }
  };

  const handleConfirmDashboardReg = async (payload) => {
    if (!confirmRegTarget || confirmSubmitting) return;
    setConfirmSubmitting(true);
    setConfirmError('');
    try {
      await confirmSelfRegistration(confirmRegTarget.hackathonId._id, payload);
      await fetchDashboardData();
      setConfirmRegTarget(null);
      showToast('Saved as Self-Reported Registration.', 'success');
    } catch (err) {
      const msg = err.message || 'Could not confirm self-reported registration.';
      setConfirmError(msg);
      showToast(msg, 'error');
    } finally {
      setConfirmSubmitting(false);
    }
  };

  const handleRemoveReg = async (hackathonId) => {
    try {
      await removeRegistration(hackathonId);
      setRegistrations((prev) => prev.filter((r) => r.hackathonId?._id !== hackathonId));
      showToast('Registration removed from tracker.', 'info');
    } catch (err) {
      showToast(err.message || 'Could not remove registration.', 'error');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (savingForm) return;
    setSavingForm(true);
    try {
      await updateProfile({
        fullName: form.fullName,
        collegeName: form.collegeName,
        degree: form.degree,
        branch: form.branch,
        currentYear: Number(form.currentYear),
        graduationYear: Number(form.graduationYear),
        city: form.city,
        state: form.state,
        pinCode: form.pinCode,
        skills: form.skills,
        githubUrl: form.githubUrl,
        linkedinUrl: form.linkedinUrl,
        locationPreference: {
          city: form.city,
          state: form.state,
          pinCode: form.pinCode,
          radiusKm: Number(form.radiusKm),
          autoDetect: form.autoDetect,
        },
      });
      showToast('Profile and preferences saved!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save changes.', 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const handleTabSwitch = useCallback(
    (tabId) => {
      playSound('toggle');
      setActiveTab(tabId);
      if (searchParams.get('tab')) {
        setSearchParams(tabId === 'overview' ? {} : { tab: tabId }, { replace: true });
      }
      resetScrollToTop();
    },
    [playSound, searchParams, setSearchParams]
  );

  if (authLoading) {
    return (
      <div className="w-full px-4 py-10 sm:px-6 lg:px-10">
        <div className="h-72 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="w-full px-4 py-20 text-center sm:px-6 lg:px-10">
        <div className="mx-auto max-w-xl rounded-2xl border border-[#293047] bg-[#171E30] p-8 shadow-xl">
          <User className="mx-auto h-12 w-12 text-[#7049F5]" />
          <h1 className="mt-4 text-2xl font-extrabold text-[#F8FAFC]">Student Workspace</h1>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Sign in with your HACKYSY student account to access saved hackathons, database-confirmed registrations, deadline alerts, and profile settings.
          </p>
          <Link
            to="/auth?next=/dashboard"
            className="hs-btn-primary mt-6 inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold"
          >
            <LogIn className="h-4 w-4" />
            Login / Sign Up
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-hidden px-4 py-8 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* SIDEBAR */}
        <aside className="w-full shrink-0 lg:w-64 xl:w-72">
          <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-4 lg:sticky lg:top-24">
            <div className="flex items-center gap-3 border-b border-[#293047] pb-4">
              <div className="hs-btn-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold">
                {user.fullName?.charAt(0)?.toUpperCase() || 'S'}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#F8FAFC]">{user.fullName}</p>
                <p className="truncate text-xs text-[#94A3B8]">
                  {user.degree} {user.branch}
                </p>
              </div>
            </div>

            <nav className="mt-4 flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTabSwitch(item.id)}
                    className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                      active
                        ? 'hs-btn-primary'
                        : 'text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.id === 'saved' && savedIds.length > 0 && (
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-[#202A40] text-[#F8FAFC]'}`}>
                        {savedIds.length}
                      </span>
                    )}
                    {item.id === 'registrations' && registeredOnlyCount > 0 && (
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-[#202A40] text-[#F8FAFC]'}`}>
                        {registeredOnlyCount}
                      </span>
                    )}
                    {item.id === 'notifications' && notifications.length > 0 && (
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-[#202A40] text-[#398BFF]'}`}>
                        {notifications.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* MAIN WORKSPACE */}
        <main className="min-w-0 flex-1 space-y-6">
          {dashError && activeTab !== 'saved' && activeTab !== 'explore' && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {dashError}
              </span>
              <button
                type="button"
                onClick={() => {
                  fetchDashboardData();
                  loadStudentData();
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-500/30 bg-[#171E30] px-3 py-1.5 font-bold text-[#F8FAFC]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="animate-fade-up space-y-6">
              {/* Welcome Card */}
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7049F5]/30 bg-[#7049F5]/10 px-3 py-1 text-[11px] font-bold text-purple-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      Student Dashboard
                    </span>
                    <h1 className="mt-2.5 text-2xl font-extrabold text-[#F8FAFC]">
                      Welcome back, {user.fullName}
                    </h1>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      {user.degree} {user.branch} • {user.collegeName || 'College not set'} •{' '}
                      {user.city ? `${user.city}, ${user.state}` : 'Location not set'}
                    </p>
                  </div>
                  <Link
                    to="/#explore"
                    className="hs-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
                  >
                    Discover Hackathons
                  </Link>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-[14px] border border-[#293047] bg-[#171E30] p-4">
                  <p className="text-xs font-medium text-[#94A3B8]">Total Saved</p>
                  <p className="mt-1.5 text-2xl font-extrabold text-[#F8FAFC]">
                    <AnimatedCounter value={visibleSavedHackathons.length} />
                  </p>
                </div>
                <div className="rounded-[14px] border border-[#293047] bg-[#171E30] p-4">
                  <p className="text-xs font-medium text-[#94A3B8]">Registered Events</p>
                  <p className="mt-1.5 text-2xl font-extrabold text-[#22C55E]">
                    <AnimatedCounter value={registeredOnlyCount} />
                  </p>
                  {linkVisitedCount > 0 && (
                    <p className="mt-0.5 text-[11px] font-medium text-amber-300">
                      +{linkVisitedCount} link visited
                    </p>
                  )}
                </div>
                <div className="rounded-[14px] border border-[#293047] bg-[#171E30] p-4">
                  <p className="text-xs font-medium text-[#94A3B8]">Upcoming Deadlines</p>
                  <p className="mt-1.5 text-2xl font-extrabold text-[#398BFF]">
                    <AnimatedCounter value={upcomingDeadlines.length} />
                  </p>
                </div>
                <div className="rounded-[14px] border border-[#293047] bg-[#171E30] p-4">
                  <p className="text-xs font-medium text-[#94A3B8]">Skill Matches</p>
                  <p className="mt-1.5 text-2xl font-extrabold text-[#7049F5]">
                    <AnimatedCounter value={recommendations.length} />
                  </p>
                </div>
              </div>

              {/* Real-Data Charts (Rendered ONLY when user has real data) */}
              {(visibleSavedHackathons.length > 0 || registrations.length > 0) && (
                <div className="grid gap-6 md:grid-cols-2">
                  {visibleSavedHackathons.length > 0 && (
                    <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                      <h2 className="text-sm font-extrabold text-[#F8FAFC]">Saved Hackathons by Mode</h2>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">Calculated from your {visibleSavedHackathons.length} bookmarked event(s)</p>
                      <div className="mt-4 space-y-3">
                        {modeBreakdown.map((item) => (
                          <div key={item.label}>
                            <div className="flex justify-between text-xs font-semibold">
                              <span className="text-[#F8FAFC]">{item.label}</span>
                              <span className="text-[#94A3B8]">
                                {item.count} ({item.pct}%)
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#111827]">
                              <div className={`animate-bar-grow h-full rounded-full ${item.color}`} style={{ width: `${item.pct}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {registrations.length > 0 && (
                    <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                      <h2 className="text-sm font-extrabold text-[#F8FAFC]">Registration Pipeline</h2>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">
                        {registeredOnlyCount} registered • {linkVisitedCount} link visit(s) awaiting confirmation
                      </p>
                      <div className="mt-4 space-y-3">
                        {registrationStatusBreakdown.map((item) => (
                          <div key={item.label}>
                            <div className="flex justify-between text-xs font-semibold">
                              <span className="text-[#F8FAFC]">{item.label}</span>
                              <span className="text-[#94A3B8]">
                                {item.count} ({item.pct}%)
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#111827]">
                              <div className={`animate-bar-grow h-full rounded-full ${item.color}`} style={{ width: `${item.pct}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Upcoming Deadlines + Recent Activity */}
              <div className="grid gap-6 md:grid-cols-2">
                <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#F8FAFC]">
                      <Clock className="h-4 w-4 text-amber-400" />
                      Upcoming Deadlines
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleTabSwitch('saved')}
                      className="text-xs font-semibold text-[#398BFF] hover:underline"
                    >
                      View all
                    </button>
                  </div>

                  {upcomingDeadlines.length === 0 ? (
                    <p className="mt-4 text-xs text-[#94A3B8]">
                      No saved or registered upcoming deadlines yet. Bookmark events to track closing dates here.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-2.5">
                      {upcomingDeadlines.map((h) => (
                        <li
                          key={h._id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#293047] bg-[#111827] px-3.5 py-2.5"
                        >
                          <Link to={`/hackathons/${h.slug || h._id}`} className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#F8FAFC] hover:text-[#398BFF]">
                              {h.title}
                            </p>
                            <p className="text-[11px] text-[#94A3B8]">
                              {h.sourceType} • {formatDate(h.registrationDeadline)}
                            </p>
                          </Link>
                          <span className="shrink-0 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                            {getDaysLeftLabel(h.registrationDeadline)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#F8FAFC]">
                      <Bell className="h-4 w-4 text-[#7049F5]" />
                      Recent Activity
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleTabSwitch('notifications')}
                      className="text-xs font-semibold text-[#398BFF] hover:underline"
                    >
                      All alerts
                    </button>
                  </div>

                  {dashLoading ? (
                <div className="mt-5 space-y-3">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-20 animate-pulse rounded-xl border border-[#293047] bg-[#111827]" />
                  ))}
                </div>
              ) : notifications.length === 0 ? (
                    <p className="mt-4 text-xs text-[#94A3B8]">
                      Activity from your saved events and confirmed registrations will appear here.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-2.5">
                      {notifications.slice(0, 4).map((n) => (
                        <li key={n.id} className="rounded-xl border border-[#293047] bg-[#111827] px-3.5 py-2.5">
                          <Link to={n.link} className="block text-xs font-bold text-[#F8FAFC] hover:text-[#398BFF]">
                            {n.title}
                          </Link>
                          <p className="mt-0.5 text-[11px] text-[#94A3B8]">{n.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Recommended Opportunities */}
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-[#F8FAFC]">Recommended for Your Profile</h2>
                    <p className="text-xs text-[#94A3B8]">
                      Matched from verified live hackathons using your B.Tech skills &amp; city
                    </p>
                  </div>
                  <Link to="/#explore" className="text-xs font-bold text-[#398BFF] hover:underline">
                    Explore more →
                  </Link>
                </div>

                {dashLoading ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="h-40 animate-pulse rounded-xl bg-[#111827]" />
                    <div className="h-40 animate-pulse rounded-xl bg-[#111827]" />
                  </div>
                ) : recommendations.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">Update your skills or city in Profile to refine recommendations.</p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {recommendations.slice(0, 4).map((h) => (
                      <Link
                        key={h._id}
                        to={`/hackathons/${h.slug || h._id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#293047] bg-[#111827] p-4 transition hover:border-[#7049F5]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#F8FAFC]">{h.title}</p>
                          <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                            {h.organizerName} • {h.mode}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg border border-[#7049F5]/30 bg-[#7049F5]/10 px-2.5 py-1 text-xs font-bold text-purple-300">
                          {h.prizePoolAmount > 0 ? formatINR(h.prizePoolAmount) : 'Perks'}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* EXPLORE TAB */}
          {activeTab === 'explore' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <div>
                  <h1 className="text-xl font-extrabold text-[#F8FAFC]">Explore Verified Hackathons</h1>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">Top live prize pools ready for B.Tech students</p>
                </div>
                <Link
                  to="/#explore"
                  className="hs-btn-primary rounded-xl px-4 py-2 text-xs font-bold"
                >
                  Open Full Filter Directory
                </Link>
              </div>
              {dashLoading || exploreLoading ? (
                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-72 animate-pulse rounded-[16px] border border-[#293047] bg-[#171E30]" />
                  ))}
                </div>
              ) : dashError ? (
                <div className="rounded-[16px] border border-rose-500/35 bg-[#171E30] p-10 text-center">
                  <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />
                  <p className="mt-3 text-base font-bold text-[#F8FAFC]">Could not load hackathons</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">{dashError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      fetchDashboardData();
                      loadStudentData();
                    }}
                    className="hs-btn-primary mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                </div>
              ) : exploreList.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-[#293047] bg-[#171E30] p-10 text-center">
                  <Compass className="mx-auto h-10 w-10 text-[#94A3B8]" />
                  <p className="mt-3 text-base font-bold text-[#F8FAFC]">No hackathons available right now</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">Check the full filter directory for additional tracks and modes.</p>
                  <Link
                    to="/#explore"
                    className="hs-btn-primary mt-5 inline-flex rounded-xl px-5 py-2.5 text-xs font-bold"
                  >
                    Explore Hackathons
                  </Link>
                </div>
              ) : (
                <>
                  <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {exploreList.map((h) => (
                      <HackathonCard key={h._id} hackathon={h} />
                    ))}
                  </div>
                  <Pagination
                    currentPage={explorePage}
                    totalPages={exploreMeta.totalPages || 1}
                    totalItems={exploreMeta.total}
                    pageSize={DASH_PAGE_SIZE}
                    onPageChange={handleExplorePageChange}
                  />
                </>
              )}
            </div>
          )}

          {/* SAVED HACKATHONS TAB */}
          {activeTab === 'saved' && (
            <div className="space-y-5">
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <h1 className="text-xl font-extrabold text-[#F8FAFC]">
                  {dashLoading || dashError ? 'Saved Hackathons' : `Saved Hackathons (${visibleSavedHackathons.length})`}
                </h1>
                <p className="mt-0.5 text-xs text-[#94A3B8]">Persisted across sessions in MongoDB Atlas</p>
              </div>

              {dashLoading ? (
                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-72 animate-pulse rounded-[16px] border border-[#293047] bg-[#171E30]" />
                  ))}
                </div>
              ) : dashError ? (
                <div className="rounded-[16px] border border-rose-500/35 bg-[#171E30] p-10 text-center">
                  <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />
                  <p className="mt-3 text-base font-bold text-[#F8FAFC]">Failed to load saved hackathons</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">{dashError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      fetchDashboardData();
                      loadStudentData();
                    }}
                    className="hs-btn-primary mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                </div>
              ) : visibleSavedHackathons.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-[#293047] bg-[#171E30] p-12 text-center">
                  <Bookmark className="mx-auto h-10 w-10 text-[#6366F1]" />
                  <p className="mt-3 text-base font-bold text-[#F8FAFC]">No saved hackathons yet</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Save interesting hackathons while browsing to compare prize pools, eligibility, and deadlines here.
                  </p>
                  <Link
                    to="/#explore"
                    className="hs-btn-primary mt-5 inline-flex rounded-xl px-5 py-2.5 text-xs font-bold"
                  >
                    Explore Hackathons
                  </Link>
                </div>
              ) : (
                <>
                  <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {visibleSavedHackathons
                      .slice(
                        (Math.min(savedPage, Math.max(1, Math.ceil(visibleSavedHackathons.length / DASH_PAGE_SIZE))) - 1) *
                          DASH_PAGE_SIZE,
                        Math.min(savedPage, Math.max(1, Math.ceil(visibleSavedHackathons.length / DASH_PAGE_SIZE))) *
                          DASH_PAGE_SIZE
                      )
                      .map((h) => (
                        <HackathonCard key={h._id} hackathon={h} />
                      ))}
                  </div>
                  <Pagination
                    currentPage={Math.min(savedPage, Math.max(1, Math.ceil(visibleSavedHackathons.length / DASH_PAGE_SIZE)))}
                    totalPages={Math.max(1, Math.ceil(visibleSavedHackathons.length / DASH_PAGE_SIZE))}
                    totalItems={visibleSavedHackathons.length}
                    pageSize={DASH_PAGE_SIZE}
                    onPageChange={(nextPage) => setSavedPage(nextPage)}
                  />
                </>
              )}
            </div>
          )}

          {/* MY REGISTRATIONS TAB */}
          {activeTab === 'registrations' && (
            <div className="space-y-4">
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <h1 className="text-xl font-extrabold text-[#F8FAFC]">
                  My Registrations ({registeredOnlyCount} Confirmed{linkVisitedCount > 0 ? ` • ${linkVisitedCount} Link Visited` : ''})
                </h1>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Distinct tracking across Not Registered, Link Visited, Self-Reported, and Official Verified states.
                </p>
              </div>

              {dashLoading ? (
                <div className="space-y-3">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-24 animate-pulse rounded-[16px] border border-[#293047] bg-[#171E30]" />
                  ))}
                </div>
              ) : registrations.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-[#293047] bg-[#171E30] p-12 text-center">
                  <ClipboardCheck className="mx-auto h-10 w-10 text-[#94A3B8]" />
                  <p className="mt-3 text-base font-bold text-[#F8FAFC]">No registrations recorded yet</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Visit the official organizer portal via &ldquo;Register Now&rdquo;, then click &ldquo;Mark as Registered&rdquo; once complete.
                  </p>
                </div>
              ) : (
                <>
                <div className="space-y-3">
                  {registrations
                    .slice(
                      (Math.min(regPage, Math.max(1, Math.ceil(registrations.length / DASH_PAGE_SIZE))) - 1) *
                        DASH_PAGE_SIZE,
                      Math.min(regPage, Math.max(1, Math.ceil(registrations.length / DASH_PAGE_SIZE))) *
                        DASH_PAGE_SIZE
                    )
                    .map((reg) => {
                    const h = reg.hackathonId;
                    if (!h) return null;
                    const meta = getRegistrationStateMeta(reg);
                    const hasValidPortal = isValidOfficialUrl(h.officialRegistrationUrl);
                    const effectiveDl = h.registrationDeadline || h.eventEndDate;
                    const isExpired = h.isArchived || h.status === 'expired' || (effectiveDl && new Date(effectiveDl) < new Date());
                    const dateLabel =
                      meta.state === 'verified'
                        ? `Verified ${formatDate(reg.verification?.confirmedAt || reg.registeredAt)}`
                        : meta.state === 'self_reported'
                          ? `Self-reported ${formatDate(reg.selfReportedAt || reg.registeredAt)}`
                          : `Link visited ${formatDate(reg.lastVisitedAt || reg.visitedAt || reg.createdAt)}`;

                    return (
                      <div
                        key={reg._id}
                        className="flex flex-col justify-between gap-4 rounded-[16px] border border-[#293047] bg-[#171E30] p-5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/hackathons/${h.slug || h._id}`}
                              className="text-base font-bold text-[#F8FAFC] hover:text-[#398BFF]"
                            >
                              {h.title}
                            </Link>
                            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeCls}`}>
                              {meta.state === 'verified' && <BadgeCheck className="h-3 w-3" />}
                              {meta.state === 'self_reported' && <CheckCircle2 className="h-3 w-3" />}
                              {meta.label}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#94A3B8]">
                            {h.organizerName} • Deadline: {formatDate(h.registrationDeadline)}
                          </p>
                          <p className="mt-1 text-[11px] text-[#94A3B8]">{dateLabel}</p>
                          {reg.needsReview && meta.state === 'link_visited' && (
                            <p className="mt-1 text-[11px] font-medium text-amber-300">
                              Confirm registration only if you completed your submission on {h.organizerName}&apos;s portal.
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {meta.state === 'link_visited' && !isExpired && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmError('');
                                setConfirmRegTarget(reg);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#398BFF]/40 bg-[#398BFF]/15 px-3 py-2 text-xs font-bold text-[#F8FAFC] hover:bg-[#398BFF]/25"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#398BFF]" />
                              Mark as Registered
                            </button>
                          )}

                          {meta.state === 'self_reported' && (
                            <select
                              aria-label="Update participation progress"
                              value={reg.progressStage && reg.progressStage !== 'none' ? reg.progressStage : 'registered'}
                              onChange={(e) => handleStageChange(h._id, e.target.value)}
                              className="rounded-xl border border-[#293047] bg-[#111827] px-3 py-2 text-xs font-semibold text-[#F8FAFC] outline-none focus:border-[#7049F5]"
                            >
                              <option value="registered">Self-Reported: Registered</option>
                              <option value="participating">Self-Reported: Participating</option>
                              <option value="submitted">Self-Reported: Submitted</option>
                            </select>
                          )}

                          {hasValidPortal ? (
                            <a
                              href={h.officialRegistrationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-xl border border-[#293047] bg-[#111827] px-3 py-2 text-xs font-bold text-[#398BFF] hover:bg-[#202A40]"
                            >
                              Portal
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : (
                            <span className="rounded-xl border border-[#293047] bg-[#111827] px-3 py-2 text-xs font-semibold text-[#94A3B8]">
                              Link Unavailable
                            </span>
                          )}

                          {meta.state !== 'verified' && (
                            <button
                              type="button"
                              onClick={() => handleRemoveReg(h._id)}
                              aria-label="Remove registration"
                              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-400 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <Pagination
                  currentPage={Math.min(regPage, Math.max(1, Math.ceil(registrations.length / DASH_PAGE_SIZE)))}
                  totalPages={Math.max(1, Math.ceil(registrations.length / DASH_PAGE_SIZE))}
                  totalItems={registrations.length}
                  pageSize={DASH_PAGE_SIZE}
                  onPageChange={(nextPage) => setRegPage(nextPage)}
                />
                </>
              )}
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
              <h1 className="text-xl font-extrabold text-[#F8FAFC]">Notifications &amp; Deadline Alerts</h1>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Generated directly from your saved hackathons closing within 7 days and tracked registrations.
              </p>

              {dashLoading ? (
                <div className="mt-5 space-y-3">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-20 animate-pulse rounded-xl border border-[#293047] bg-[#111827]" />
                  ))}
                </div>
              ) : notifications.length === 0 ? (
                <div className="mt-8 rounded-xl border border-dashed border-[#293047] bg-[#111827] p-8 text-center">
                  <Bell className="mx-auto h-9 w-9 text-[#94A3B8]" />
                  <p className="mt-2 text-sm font-bold text-[#F8FAFC]">All caught up</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">No closing-soon deadlines or new alerts right now.</p>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  {notifications.map((n) => (
                    <Link
                      key={n.id}
                      to={n.link}
                      className="flex items-start justify-between gap-4 rounded-xl border border-[#293047] bg-[#111827] p-4 transition hover:border-[#7049F5]"
                    >
                      <div>
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                            n.type === 'deadline'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-[#22C55E]/15 text-[#22C55E]'
                          }`}
                        >
                          {n.type}
                        </span>
                        <p className="mt-1.5 text-sm font-bold text-[#F8FAFC]">{n.title}</p>
                        <p className="mt-0.5 text-xs text-[#94A3B8]">{n.message}</p>
                      </div>
                      <span className="shrink-0 text-[11px] text-[#94A3B8]">{formatDate(n.date)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PROFILE TAB */}
          {activeTab === 'profile' && (
            <div className="animate-fade-up space-y-6">
              <LocationPermissionCard
                initialPermission={locPermState}
                initialDeviceLocation={deviceLocState}
                onDeviceLocationDetected={(loc) => setDeviceLocState(loc)}
                onClearLocation={clearSavedLocation}
                onPermissionChange={async (perm, devLoc) => {
                  setLocPermState(perm);
                  if (devLoc) setDeviceLocState(devLoc);
                  try {
                    await apiFetch('/student/location-permission', {
                      method: 'PATCH',
                      body: JSON.stringify({ locationPermission: perm, deviceLocation: devLoc }),
                    });
                  } catch {
                    // ignore non-critical telemetry save if profile isn't created yet
                  }
                }}
              />

              <CollegeProfileCard
                initialProfile={collegeProfile}
                fallbackUser={{
                  fullName: user.fullName || '',
                  collegeName: user.collegeName || '',
                  collegeCity: user.city || '',
                  collegeState: user.state || '',
                  collegePincode: user.pinCode || '',
                  course: user.degree || 'B.Tech',
                  branch: user.branch || 'CSE',
                  currentYear: `${user.currentYear || 3}${['st', 'nd', 'rd', 'th'][((user.currentYear || 3) - 1)] || 'th'}`,
                  studentEmail: user.email || '',
                }}
                locationPermission={locPermState}
                deviceLocation={deviceLocState}
                onSaveCollegeProfile={saveCollegeProfile}
              />

              <form onSubmit={handleSaveProfile} className="space-y-6">
                <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
                  <h2 className="text-lg font-extrabold text-[#F8FAFC]">Skills &amp; Developer Links</h2>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">Used to refine hackathon recommendations on your Overview.</p>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className={labelCls}>Technical Skills (comma-separated)</label>
                      <input
                        type="text"
                        value={form.skills}
                        onChange={(e) => setForm({ ...form, skills: e.target.value })}
                        placeholder="React, Node.js, PyTorch, Cybersecurity"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8]">
                        <Github className="h-3.5 w-3.5" /> GitHub Profile
                      </label>
                      <input
                        type="url"
                        value={form.githubUrl}
                        onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
                        placeholder="https://github.com/username"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8]">
                        <Linkedin className="h-3.5 w-3.5 text-[#398BFF]" /> LinkedIn Profile
                      </label>
                      <input
                        type="url"
                        value={form.linkedinUrl}
                        onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                        placeholder="https://linkedin.com/in/username"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingForm}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[#7049F5]/40 bg-[#7049F5]/15 px-5 py-2.5 text-xs font-bold text-purple-200 hover:bg-[#7049F5]/25 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {savingForm ? 'Saving...' : 'Save Skills & Links'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div className="animate-fade-up space-y-6">
              {/* Light Mode Background Templates */}
              <LightBackgroundSelector />

              {/* Sound Effects Preferences */}
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
                      {soundEnabled ? (
                        <Volume2 className="h-5 w-5 text-[#22C55E]" />
                      ) : (
                        <VolumeX className="h-5 w-5 text-[#94A3B8]" />
                      )}
                      UI Sound Effects &amp; Audio Feedback
                    </h2>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      Subtle digital feedback for clicks, bookmarks, logins, and transitions (saved locally in browser).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleSound}
                    aria-pressed={soundEnabled}
                    className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
                      soundEnabled
                        ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                        : 'border-[#293047] bg-[#111827] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    Sound: {soundEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="mt-4 max-w-sm">
                  <div className="flex justify-between text-xs text-[#94A3B8]">
                    <span>Feedback Volume</span>
                    <span className="font-bold text-[#F8FAFC]">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    value={Math.round(volume * 100)}
                    onChange={(e) => setVolume(Number(e.target.value) / 100)}
                    className="mt-2 w-full accent-[#7049F5]"
                  />
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-6">
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6">
                <h1 className="flex items-center gap-2 text-xl font-extrabold text-[#F8FAFC]">
                  <MapPin className="h-5 w-5 text-[#398BFF]" />
                  Location &amp; Nearby Hackathon Preferences
                </h1>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Configure your default city, state, PIN code, and search radius for Nearby Hackathons.
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelCls}>Preferred City</label>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      placeholder="Bengaluru"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>State</label>
                    <input
                      type="text"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      placeholder="Karnataka"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>PIN Code</label>
                    <input
                      type="text"
                      value={form.pinCode}
                      onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                      placeholder="560001"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Default Nearby Radius</label>
                    <select
                      value={form.radiusKm}
                      onChange={(e) => setForm({ ...form, radiusKm: Number(e.target.value) })}
                      className={inputCls}
                    >
                      {[10, 25, 50, 100, 250].map((r) => (
                        <option key={r} value={r} className="bg-[#111827] text-[#F8FAFC]">
                          Within {r} km
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="mt-4 flex items-center gap-2.5 text-xs font-semibold text-[#F8FAFC]">
                  <input
                    type="checkbox"
                    checked={form.autoDetect}
                    onChange={(e) => setForm({ ...form, autoDetect: e.target.checked })}
                    className="h-4 w-4 rounded border-[#293047] bg-[#111827] text-[#7049F5]"
                  />
                  Automatically request browser geolocation on Nearby section
                </label>

                <button
                  type="submit"
                  disabled={savingForm}
                  className="hs-btn-primary mt-6 inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {savingForm ? 'Updating...' : 'Save Preferences'}
                </button>
              </div>
              </form>
            </div>
          )}
        </main>
      </div>

      <RegistrationConfirmModal
        isOpen={Boolean(confirmRegTarget)}
        hackathon={confirmRegTarget?.hackathonId}
        onClose={() => !confirmSubmitting && setConfirmRegTarget(null)}
        onConfirm={handleConfirmDashboardReg}
        submitting={confirmSubmitting}
        error={confirmError}
        initialTeamName={confirmRegTarget?.teamName || ''}
        initialNotes={confirmRegTarget?.notes || ''}
      />
    </div>
  );
}
