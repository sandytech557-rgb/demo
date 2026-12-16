import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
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
import { formatDate, formatINR, getDaysLeftLabel } from '../utils/format';
import AnimatedCounter from '../components/AnimatedCounter';
import LightBackgroundSelector from '../components/LightBackgroundSelector';
import HackathonCard from '../components/HackathonCard';
import LocationPermissionCard from '../components/LocationPermissionCard';
import CollegeProfileCard from '../components/CollegeProfileCard';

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
    loadStudentData,
  } = useAuth();
  const { soundEnabled, volume, toggleSound, setVolume, playSound } = useSound();
  const { showToast } = useToast();
  const [deviceLocState, setDeviceLocState] = useState(null);
  const [locPermState, setLocPermState] = useState('prompt');

  const [activeTab, setActiveTab] = useState(initialTab);
  const [savedHackathons, setSavedHackathons] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [exploreList, setExploreList] = useState([]);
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
    setActiveTab(initialTab);
  }, [initialTab]);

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
        apiFetch('/hackathons?limit=6&sort=highest_prize'),
      ]);
      setSavedHackathons(savedRes.hackathons || []);
      setRegistrations(regRes.registrations || []);
      setNotifications(notifRes.notifications || []);
      setRecommendations(recRes.hackathons || []);
      setExploreList(expRes.hackathons || []);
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

  // Real-data aggregations for overview charts
  const upcomingDeadlines = useMemo(() => {
    const now = Date.now();
    const seen = new Set();
    const items = [];
    for (const h of savedHackathons) {
      if (h && h.registrationDeadline && new Date(h.registrationDeadline).getTime() >= now && !seen.has(h._id)) {
        seen.add(h._id);
        items.push({ ...h, sourceType: 'Saved' });
      }
    }
    for (const r of registrations) {
      const h = r.hackathonId;
      if (h && h.registrationDeadline && new Date(h.registrationDeadline).getTime() >= now && !seen.has(h._id)) {
        seen.add(h._id);
        items.push({ ...h, sourceType: 'Registered' });
      }
    }
    items.sort((a, b) => new Date(a.registrationDeadline) - new Date(b.registrationDeadline));
    return items.slice(0, 5);
  }, [savedHackathons, registrations]);

  const modeBreakdown = useMemo(() => {
    const counts = { online: 0, offline: 0, hybrid: 0 };
    for (const h of savedHackathons) {
      const m = (h.mode || 'online').toLowerCase();
      if (counts[m] !== undefined) counts[m] += 1;
    }
    const total = savedHackathons.length || 1;
    return [
      { label: 'Online', count: counts.online, pct: Math.round((counts.online / total) * 100), color: 'bg-[#398BFF]' },
      { label: 'Offline', count: counts.offline, pct: Math.round((counts.offline / total) * 100), color: 'bg-[#7049F5]' },
      { label: 'Hybrid', count: counts.hybrid, pct: Math.round((counts.hybrid / total) * 100), color: 'bg-[#22C55E]' },
    ];
  }, [savedHackathons]);

  const registrationStatusBreakdown = useMemo(() => {
    const counts = { registered: 0, participating: 0, submitted: 0, clicked_official: 0 };
    for (const r of registrations) {
      if (counts[r.status] !== undefined) counts[r.status] += 1;
    }
    const total = registrations.length || 1;
    return [
      { label: 'Registered', count: counts.registered, pct: Math.round((counts.registered / total) * 100), color: 'bg-[#22C55E]' },
      { label: 'Participating', count: counts.participating, pct: Math.round((counts.participating / total) * 100), color: 'bg-[#7049F5]' },
      { label: 'Submitted', count: counts.submitted, pct: Math.round((counts.submitted / total) * 100), color: 'bg-[#398BFF]' },
      { label: 'Clicked Link', count: counts.clicked_official, pct: Math.round((counts.clicked_official / total) * 100), color: 'bg-amber-400' },
    ];
  }, [registrations]);

  const handleStatusChange = async (hackathonId, status) => {
    try {
      await apiFetch(`/student/registrations/${hackathonId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      setRegistrations((prev) =>
        prev.map((r) => (r.hackathonId?._id === hackathonId ? { ...r, status } : r))
      );
      showToast('Registration status updated.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not update registration status.', 'error');
    }
  };

  const handleRemoveReg = async (hackathonId) => {
    try {
      await apiFetch(`/student/registrations/${hackathonId}`, { method: 'DELETE' });
      setRegistrations((prev) => prev.filter((r) => r.hackathonId?._id !== hackathonId));
      await loadStudentData();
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

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-72 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-[#293047] bg-[#171E30] p-8 shadow-xl">
          <User className="mx-auto h-12 w-12 text-[#7049F5]" />
          <h1 className="mt-4 text-2xl font-extrabold text-[#F8FAFC]">Student Workspace</h1>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Sign in with your HackSphere student account to access saved hackathons, database-confirmed registrations, deadline alerts, and profile settings.
          </p>
          <Link
            to="/auth?next=/dashboard"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#7049F5]/20"
          >
            <LogIn className="h-4 w-4" />
            Login / Sign Up
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl overflow-x-hidden px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* SIDEBAR */}
        <aside className="min-w-0 lg:col-span-3">
          <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-4 lg:sticky lg:top-24">
            <div className="flex items-center gap-3 border-b border-[#293047] pb-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7049F5] to-[#398BFF] text-base font-extrabold text-white">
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
                    onClick={() => {
                      playSound('toggle');
                      setActiveTab(item.id);
                    }}
                    className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                      active
                        ? 'bg-gradient-to-r from-[#7049F5] to-[#398BFF] text-white shadow-md shadow-[#7049F5]/20'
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
                    {item.id === 'registrations' && registrations.length > 0 && (
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-[#202A40] text-[#F8FAFC]'}`}>
                        {registrations.length}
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
        <main className="min-w-0 space-y-6 lg:col-span-9">
          {dashError && (
            <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
              <span>{dashError}</span>
              <button
                type="button"
                onClick={fetchDashboardData}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-[#171E30] px-3 py-1.5 font-bold text-[#F8FAFC]"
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
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-4 py-2.5 text-xs font-bold text-white"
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
                    <AnimatedCounter value={savedHackathons.length} />
                  </p>
                </div>
                <div className="rounded-[14px] border border-[#293047] bg-[#171E30] p-4">
                  <p className="text-xs font-medium text-[#94A3B8]">Registered Events</p>
                  <p className="mt-1.5 text-2xl font-extrabold text-[#22C55E]">
                    <AnimatedCounter value={registrations.length} />
                  </p>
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
              {(savedHackathons.length > 0 || registrations.length > 0) && (
                <div className="grid gap-6 md:grid-cols-2">
                  {savedHackathons.length > 0 && (
                    <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                      <h2 className="text-sm font-extrabold text-[#F8FAFC]">Saved Hackathons by Mode</h2>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">Calculated from your {savedHackathons.length} bookmarked event(s)</p>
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
                      <p className="mt-0.5 text-xs text-[#94A3B8]">Breakdown across your {registrations.length} confirmed record(s)</p>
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
                      onClick={() => setActiveTab('saved')}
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
                      onClick={() => setActiveTab('notifications')}
                      className="text-xs font-semibold text-[#398BFF] hover:underline"
                    >
                      All alerts
                    </button>
                  </div>

                  {notifications.length === 0 ? (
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
                  className="rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-4 py-2 text-xs font-bold text-white"
                >
                  Open Full Filter Directory
                </Link>
              </div>
              <div className="grid gap-6 md:grid-cols-2">
                {exploreList.map((h) => (
                  <HackathonCard key={h._id} hackathon={h} />
                ))}
              </div>
            </div>
          )}

          {/* SAVED HACKATHONS TAB */}
          {activeTab === 'saved' && (
            <div className="space-y-5">
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <h1 className="text-xl font-extrabold text-[#F8FAFC]">Saved Hackathons ({savedHackathons.length})</h1>
                <p className="mt-0.5 text-xs text-[#94A3B8]">Persisted across sessions in MongoDB Atlas</p>
              </div>

              {dashLoading ? (
                <div className="grid gap-6 md:grid-cols-2">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-72 animate-pulse rounded-[16px] border border-[#293047] bg-[#171E30]" />
                  ))}
                </div>
              ) : savedHackathons.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-[#293047] bg-[#171E30] p-12 text-center">
                  <Bookmark className="mx-auto h-10 w-10 text-[#94A3B8]" />
                  <p className="mt-3 text-base font-bold text-[#F8FAFC]">No bookmarked hackathons yet</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">Save interesting hackathons to compare prize pools and deadlines.</p>
                  <Link
                    to="/#featured"
                    className="mt-5 inline-flex rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-5 py-2.5 text-xs font-bold text-white"
                  >
                    Browse Featured Hackathons
                  </Link>
                </div>
              ) : (
                <div className="grid gap-6 md:grid-cols-2">
                  {savedHackathons.map((h) => (
                    <HackathonCard key={h._id} hackathon={h} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MY REGISTRATIONS TAB */}
          {activeTab === 'registrations' && (
            <div className="space-y-4">
              <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                <h1 className="text-xl font-extrabold text-[#F8FAFC]">My Registrations ({registrations.length})</h1>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Duplicate-protected registration tracker backed by unique MongoDB compound indexes.
                </p>
              </div>

              {registrations.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-[#293047] bg-[#171E30] p-12 text-center">
                  <ClipboardCheck className="mx-auto h-10 w-10 text-[#94A3B8]" />
                  <p className="mt-3 text-base font-bold text-[#F8FAFC]">No registrations recorded yet</p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Click &ldquo;Register Now&rdquo; on any hackathon detail page to track your participation.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {registrations.map((reg) => {
                    const h = reg.hackathonId;
                    if (!h) return null;
                    return (
                      <div
                        key={reg._id}
                        className="flex flex-col justify-between gap-4 rounded-[16px] border border-[#293047] bg-[#171E30] p-5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <Link
                            to={`/hackathons/${h.slug || h._id}`}
                            className="text-base font-bold text-[#F8FAFC] hover:text-[#398BFF]"
                          >
                            {h.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-[#94A3B8]">
                            {h.organizerName} • Deadline: {formatDate(h.registrationDeadline)}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#22C55E]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Recorded {formatDate(reg.registeredAt)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={reg.status}
                            onChange={(e) => handleStatusChange(h._id, e.target.value)}
                            className="rounded-xl border border-[#293047] bg-[#111827] px-3 py-2 text-xs font-semibold text-[#F8FAFC] outline-none focus:border-[#7049F5]"
                          >
                            <option value="clicked_official">Clicked Official Link</option>
                            <option value="registered">Registered</option>
                            <option value="participating">Participating</option>
                            <option value="submitted">Project Submitted</option>
                          </select>

                          <a
                            href={h.officialRegistrationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-[#293047] bg-[#111827] px-3 py-2 text-xs font-bold text-[#398BFF] hover:bg-[#202A40]"
                          >
                            Portal
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>

                          <button
                            type="button"
                            onClick={() => handleRemoveReg(h._id)}
                            aria-label="Remove registration"
                            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-400 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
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

              {notifications.length === 0 ? (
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
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#7049F5]/20 hover:brightness-110 disabled:opacity-60"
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
    </div>
  );
}
