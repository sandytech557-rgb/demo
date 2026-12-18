import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Archive,
  BadgeCheck,
  BarChart3,
  ClipboardList,
  Database,
  Edit3,
  ExternalLink,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';
import { formatDate, formatINR, getRegistrationStateMeta } from '../utils/format';
import AnimatedCounter from '../components/AnimatedCounter';
import { resetScrollToTop } from '../components/ScrollManager';
import Pagination from '../components/Pagination';

const ADMIN_PAGE_SIZE = 15;

const EMPTY_FORM = {
  title: '',
  organizerName: '',
  organizerType: 'College',
  description: '',
  problemStatement: '',
  theme: 'AI & Full-Stack Innovation',
  sourceUrl: '',
  officialRegistrationUrl: '',
  officialWebsiteUrl: '',
  prizePoolAmount: 0,
  prizePoolDisplay: '',
  firstPrize: '',
  secondPrize: '',
  thirdPrize: '',
  registrationStartDate: '',
  registrationDeadline: '',
  eventStartDate: '',
  eventEndDate: '',
  mode: 'offline',
  venue: '',
  city: '',
  state: '',
  pinCode: '',
  teamMin: 1,
  teamMax: 4,
  availableSeats: '',
  domains: 'AI/ML, Web Development',
  skills: 'React, Node.js, Python',
  difficulty: 'Intermediate',
  level: 'National',
  verified: true,
  featured: false,
};

const SIDEBAR_TABS = [
  { id: 'analytics', label: 'Overview & Analytics', icon: BarChart3 },
  { id: 'hackathons', label: 'Hackathons', icon: Layers },
  { id: 'users', label: 'Manage Users', icon: Users },
  { id: 'registrations', label: 'Registrations', icon: ClipboardList },
  { id: 'expired', label: 'Expired Archive', icon: Archive },
  { id: 'health', label: 'System Health', icon: Activity },
];

const inputCls =
  'mt-1 w-full rounded-xl border border-[#293047] bg-[#111827] px-3 py-2 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none focus:border-[#7049F5]';
const labelCls = 'text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]';

function AnalyticsBarCard({ title, rows, emptyLabel }) {
  const max = rows.reduce((acc, r) => Math.max(acc, r.count || 0), 0) || 1;
  return (
    <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
      <h3 className="text-sm font-extrabold text-[#F8FAFC]">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-4 text-xs text-[#94A3B8]">{emptyLabel}</p>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map((r) => {
            const label = r._id || 'Other';
            const pct = Math.round((r.count / max) * 100);
            return (
              <div key={label}>
                <div className="flex justify-between text-xs font-semibold">
                  <span className="truncate capitalize text-[#F8FAFC]">{label}</span>
                  <span className="text-[#94A3B8]">{r.count}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#111827]">
                  <div
                    className="animate-bar-grow h-full rounded-full bg-[var(--accent-primary)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { playSound } = useSound();
  const { showToast } = useToast();

  const [tab, setTab] = useState('hackathons');
  const [overview, setOverview] = useState(null);
  const [analytics, setAnalytics] = useState({ byMode: [], bySource: [], byDomain: [], byBranch: [] });
  const [hackathons, setHackathons] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [systemMetrics, setSystemMetrics] = useState(null);

  const [search, setSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [hackPage, setHackPage] = useState(1);
  const [userPage, setUserPage] = useState(1);
  const [regPage, setRegPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [syncReport, setSyncReport] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    if (!user || user.role !== 'admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setActionError('');
    try {
      const filterParam = tab === 'expired' ? 'expired' : 'all';
      const [ov, hRes, rRes, mRes, uRes, aRes] = await Promise.all([
        apiFetch('/admin/overview'),
        apiFetch(`/admin/hackathons?filter=${filterParam}&search=${encodeURIComponent(search)}`),
        apiFetch('/admin/registrations'),
        apiFetch('/metrics'),
        apiFetch(`/admin/users?search=${encodeURIComponent(userSearch)}`),
        apiFetch('/admin/analytics'),
      ]);
      setOverview(ov.stats);
      setHackathons(hRes.hackathons || []);
      setRegistrations(rRes.registrations || []);
      setSystemMetrics(mRes);
      setUsersList(uRes.users || []);
      setAnalytics({
        byMode: aRes.byMode || [],
        bySource: aRes.bySource || [],
        byDomain: aRes.byDomain || [],
        byBranch: aRes.byBranch || [],
      });
    } catch (err) {
      setActionError(err.message || 'Failed to load admin console data.');
    } finally {
      setLoading(false);
    }
  }, [user, tab, search, userSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSync = async () => {
    setSyncing(true);
    setActionError('');
    try {
      const res = await apiFetch('/admin/sync', { method: 'POST' });
      setSyncReport(res.report);
      showToast('Live hackathon feeds synced successfully.', 'success');
      await loadData();
    } catch (err) {
      setActionError(err.message || 'Sync failed.');
      showToast(err.message || 'Sync failed.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleExpireSweep = async () => {
    setActionError('');
    try {
      const res = await apiFetch('/admin/expire-sweep', { method: 'POST' });
      showToast(`Archived ${res.expiredMarked || 0} expired hackathon(s).`, 'info');
      await loadData();
    } catch (err) {
      setActionError(err.message || 'Expire sweep failed.');
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (h) => {
    const toDateInput = (val) => (val ? new Date(val).toISOString().slice(0, 10) : '');
    setEditingId(h._id);
    setForm({
      title: h.title || '',
      organizerName: h.organizerName || '',
      organizerType: h.organizerType || 'College',
      description: h.description || '',
      problemStatement: h.problemStatement || '',
      theme: h.theme || '',
      sourceUrl: h.sourceUrl || '',
      officialRegistrationUrl: h.officialRegistrationUrl || '',
      officialWebsiteUrl: h.officialWebsiteUrl || '',
      prizePoolAmount: h.prizePoolAmount || 0,
      prizePoolDisplay: h.prizePoolDisplay || '',
      firstPrize: h.prizeBreakdown?.first || '',
      secondPrize: h.prizeBreakdown?.second || '',
      thirdPrize: h.prizeBreakdown?.third || '',
      registrationStartDate: toDateInput(h.registrationStartDate),
      registrationDeadline: toDateInput(h.registrationDeadline),
      eventStartDate: toDateInput(h.eventStartDate),
      eventEndDate: toDateInput(h.eventEndDate),
      mode: h.mode || 'offline',
      venue: h.location?.venue || '',
      city: h.location?.city || '',
      state: h.location?.state || '',
      pinCode: h.location?.pinCode || '',
      teamMin: h.teamMin || 1,
      teamMax: h.teamMax || 4,
      availableSeats: h.availableSeats ?? '',
      domains: (h.domains || []).join(', '),
      skills: (h.skills || []).join(', '),
      difficulty: h.difficulty || 'Intermediate',
      level: h.level || 'National',
      verified: Boolean(h.verified),
      featured: Boolean(h.featured),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    if (modalSaving) return;
    setFormError('');
    setModalSaving(true);
    try {
      const payload = {
        title: form.title,
        organizerName: form.organizerName,
        organizerType: form.organizerType,
        description: form.description,
        problemStatement: form.problemStatement,
        theme: form.theme,
        sourceUrl: form.sourceUrl,
        officialRegistrationUrl: form.officialRegistrationUrl,
        officialWebsiteUrl: form.officialWebsiteUrl,
        prizePoolAmount: Number(form.prizePoolAmount) || 0,
        prizePoolDisplay: form.prizePoolDisplay,
        prizeBreakdown: {
          first: form.firstPrize,
          second: form.secondPrize,
          third: form.thirdPrize,
          otherPrizes: [],
        },
        registrationStartDate: form.registrationStartDate || null,
        registrationDeadline: form.registrationDeadline || null,
        eventStartDate: form.eventStartDate || null,
        eventEndDate: form.eventEndDate || null,
        mode: form.mode,
        location: {
          venue: form.venue,
          city: form.city,
          state: form.state,
          country: 'India',
          pinCode: form.pinCode,
        },
        teamMin: Number(form.teamMin) || 1,
        teamMax: Number(form.teamMax) || 4,
        availableSeats: form.availableSeats !== '' ? Number(form.availableSeats) : null,
        domains: form.domains
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        skills: form.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        difficulty: form.difficulty,
        level: form.level,
        verified: form.verified,
        featured: form.featured,
      };

      if (editingId) {
        await apiFetch(`/admin/hackathons/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Hackathon updated.', 'success');
      } else {
        await apiFetch('/admin/hackathons', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('New hackathon added to HACKYSY.', 'success');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Failed to save hackathon.');
    } finally {
      setModalSaving(false);
    }
  };

  const toggleFlag = async (h, field) => {
    setActionError('');
    try {
      await apiFetch(`/admin/hackathons/${h._id}`, {
        method: 'PUT',
        body: JSON.stringify({ [field]: !h[field] }),
      });
      showToast(`Updated ${field} status for ${h.title}.`, 'success');
      await loadData();
    } catch (err) {
      setActionError(err.message || 'Could not update hackathon status.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this hackathon permanently?')) return;
    setActionError('');
    try {
      await apiFetch(`/admin/hackathons/${id}`, { method: 'DELETE' });
      showToast('Hackathon deleted.', 'info');
      await loadData();
    } catch (err) {
      setActionError(err.message || 'Could not delete hackathon.');
    }
  };

  const handleDeleteReg = async (regId) => {
    if (!window.confirm('Remove this registration record?')) return;
    try {
      await apiFetch(`/admin/registrations/${regId}`, { method: 'DELETE' });
      showToast('Registration record deleted.', 'info');
      await loadData();
    } catch (err) {
      setActionError(err.message || 'Could not remove registration.');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="w-full px-4 py-10 sm:px-6 lg:px-10">
        <div className="h-64 animate-pulse rounded-2xl border border-[#293047] bg-[#171E30]" />
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="w-full px-4 py-20 text-center sm:px-6 lg:px-10">
        <div className="mx-auto max-w-xl rounded-2xl border border-[#293047] bg-[#171E30] p-8 shadow-xl">
          <ShieldCheck className="mx-auto h-12 w-12 text-[#7049F5]" />
          <h1 className="mt-4 text-2xl font-extrabold text-[#F8FAFC]">Admin Authorization Required</h1>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Sign in with an administrator account to verify hackathons, inspect student analytics, and manage official source feeds.
          </p>
          <Link
            to="/auth?next=/admin"
            className="hs-btn-primary mt-6 inline-block rounded-xl px-6 py-3 text-sm font-bold"
          >
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] w-full flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-[16px] border border-[#293047] bg-[#171E30] p-6 md:flex-row md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7049F5]/30 bg-[#7049F5]/10 px-3 py-1 text-xs font-bold text-purple-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Protected Admin Console
          </span>
          <h1 className="mt-2 text-2xl font-extrabold text-[#F8FAFC] sm:text-3xl">
            HACKYSY Control Center
          </h1>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-xl border border-[#398BFF]/40 bg-[#398BFF]/15 px-4 py-2.5 text-xs font-bold text-[#398BFF] transition hover:bg-[#398BFF]/25 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Official Feeds'}
          </button>
          <button
            type="button"
            onClick={handleExpireSweep}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
          >
            <Archive className="h-4 w-4" />
            Sweep Expired
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="hs-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
          >
            <Plus className="h-4 w-4" />
            Add Hackathon
          </button>
        </div>
      </div>

      {actionError && (
        <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-semibold text-rose-300">
          {actionError}
        </div>
      )}

      {syncReport && (
        <div className="mt-4 rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 p-4 text-xs text-[#22C55E]">
          Sync Complete — Devpost: {syncReport.sources?.devpost?.fetched || 0}, Unstop:{' '}
          {syncReport.sources?.unstop?.fetched || 0}, Devfolio: {syncReport.sources?.devfolio?.fetched || 0}, HackerEarth:{' '}
          {syncReport.sources?.hackerearth?.fetched || 0} (Expired marked: {syncReport.expiredMarked || 0}).
        </div>
      )}

      {/* Overview Stat Cards */}
      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Events', value: overview.totalHackathons, color: 'text-[#F8FAFC]' },
            { label: 'Verified Live', value: overview.verifiedCount, color: 'text-[#22C55E]' },
            { label: 'Featured', value: overview.featuredCount, color: 'text-[#7049F5]' },
            { label: 'Expired', value: overview.expiredCount, color: 'text-amber-400' },
            { label: 'Students', value: overview.totalStudents, color: 'text-[#398BFF]' },
            { label: 'Registrations', value: overview.totalRegistrations, color: 'text-[#22C55E]' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-[14px] border border-[#293047] bg-[#171E30] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">{stat.label}</p>
              <p className={`mt-1 text-2xl font-extrabold ${stat.color}`}>
                <AnimatedCounter value={stat.value || 0} />
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Workspace Grid: Sidebar + Active View */}
      <div className="mt-6 flex flex-1 flex-col gap-6 lg:flex-row lg:items-stretch">
        <aside className="w-full shrink-0 lg:w-64 xl:w-72">
          <nav className="flex gap-1.5 overflow-x-auto rounded-[16px] border border-[#293047] bg-[#171E30] p-3 lg:sticky lg:top-24 lg:flex-col">
            {SIDEBAR_TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    playSound('toggle');
                    setTab(item.id);
                    setHackPage(1);
                    setUserPage(1);
                    setRegPage(1);
                    resetScrollToTop();
                  }}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                    active
                      ? 'hs-btn-primary'
                      : 'text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* OVERVIEW & ANALYTICS TAB */}
          {tab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <AnalyticsBarCard
                  title="Active Hackathons by Mode"
                  rows={analytics.byMode}
                  emptyLabel="No active hackathons to aggregate."
                />
                <AnalyticsBarCard
                  title="Events by Verified Source"
                  rows={analytics.bySource}
                  emptyLabel="No source platform data yet."
                />
                <AnalyticsBarCard
                  title="Top Technology Domains"
                  rows={analytics.byDomain}
                  emptyLabel="No domain tags available yet."
                />
                <AnalyticsBarCard
                  title="Registered Students by B.Tech Branch"
                  rows={analytics.byBranch}
                  emptyLabel="No student accounts registered yet."
                />
              </div>
            </div>
          )}

          {/* HACKATHONS & EXPIRED ARCHIVE TABLES */}
          {(tab === 'hackathons' || tab === 'expired') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setHackPage(1);
                    }}
                    placeholder="Filter hackathons by title, organizer, city..."
                    className="w-full rounded-xl border border-[#293047] bg-[#171E30] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8] outline-none focus:border-[#7049F5]"
                  />
                </div>
                <span className="text-xs text-[#94A3B8]">{hackathons.length} record(s)</span>
              </div>

              <div className="overflow-x-auto rounded-[16px] border border-[#293047] bg-[#171E30]">
                <table className="min-w-full divide-y divide-[#293047] text-left text-xs">
                  <thead className="bg-[#111827] font-bold uppercase text-[#94A3B8]">
                    <tr>
                      <th className="px-4 py-3">Hackathon &amp; Organizer</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Prize Pool</th>
                      <th className="px-4 py-3">Deadline</th>
                      <th className="px-4 py-3">Flags</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#293047]">
                    {hackathons.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-[#94A3B8]">
                          No hackathons matched this filter.
                        </td>
                      </tr>
                    ) : (
                      hackathons
                        .slice((hackPage - 1) * ADMIN_PAGE_SIZE, hackPage * ADMIN_PAGE_SIZE)
                        .map((h) => (
                        <tr key={h._id} className="transition hover:bg-[#202A40]/60">
                          <td className="px-4 py-3">
                            <Link
                              to={`/hackathons/${h.slug || h._id}`}
                              className="font-bold text-[#F8FAFC] hover:text-[#398BFF]"
                            >
                              {h.title}
                            </Link>
                            <div className="text-[#94A3B8]">
                              {h.organizerName} • {h.mode} {h.location?.city ? `(${h.location.city})` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 uppercase text-[#94A3B8]">{h.sourcePlatform}</td>
                          <td className="px-4 py-3 font-bold text-[#F8FAFC]">
                            {h.prizePoolAmount > 0 ? formatINR(h.prizePoolAmount) : h.prizePoolDisplay}
                          </td>
                          <td className="px-4 py-3 text-[#94A3B8]">{formatDate(h.registrationDeadline)}</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleFlag(h, 'verified')}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  h.verified
                                    ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                    : 'bg-[#111827] text-[#94A3B8]'
                                }`}
                              >
                                <BadgeCheck className="h-3 w-3" />
                                {h.verified ? 'Verified' : 'Unverified'}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleFlag(h, 'featured')}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  h.featured
                                    ? 'bg-[#7049F5]/20 text-purple-300'
                                    : 'bg-[#111827] text-[#94A3B8]'
                                }`}
                              >
                                <Sparkles className="h-3 w-3" />
                                {h.featured ? 'Featured' : 'Standard'}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={h.officialRegistrationUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-lg border border-[#293047] p-1.5 text-[#94A3B8] hover:bg-[#202A40] hover:text-[#398BFF]"
                                title="Official Link"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => openEditModal(h)}
                                className="rounded-lg border border-[#293047] p-1.5 text-[#F8FAFC] hover:bg-[#202A40]"
                                title="Edit"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(h._id)}
                                className="rounded-lg border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/15"
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={hackPage}
                totalPages={Math.max(1, Math.ceil(hackathons.length / ADMIN_PAGE_SIZE))}
                totalItems={hackathons.length}
                pageSize={ADMIN_PAGE_SIZE}
                onPageChange={(nextPage) => setHackPage(nextPage)}
              />
            </div>
          )}

          {/* MANAGE USERS TAB */}
          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => {
                      setUserSearch(e.target.value);
                      setUserPage(1);
                    }}
                    placeholder="Search students by name, email, college, branch..."
                    className="w-full rounded-xl border border-[#293047] bg-[#171E30] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8] outline-none focus:border-[#7049F5]"
                  />
                </div>
                <span className="text-xs text-[#94A3B8]">{usersList.length} user(s)</span>
              </div>

              <div className="overflow-x-auto rounded-[16px] border border-[#293047] bg-[#171E30]">
                <table className="min-w-full divide-y divide-[#293047] text-left text-xs">
                  <thead className="bg-[#111827] font-bold uppercase text-[#94A3B8]">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Academic Details</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#293047]">
                    {usersList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-[#94A3B8]">
                          No registered users found.
                        </td>
                      </tr>
                    ) : (
                      usersList
                        .slice((userPage - 1) * ADMIN_PAGE_SIZE, userPage * ADMIN_PAGE_SIZE)
                        .map((u) => (
                        <tr key={u._id} className="hover:bg-[#202A40]/60">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#F8FAFC]">{u.fullName}</p>
                            <p className="text-[#94A3B8]">{u.email}</p>
                          </td>
                          <td className="px-4 py-3 text-[#94A3B8]">
                            {u.degree} {u.branch} • {u.collegeName || '—'}
                          </td>
                          <td className="px-4 py-3 text-[#94A3B8]">
                            {[u.city, u.state].filter(Boolean).join(', ') || '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                u.role === 'admin'
                                  ? 'bg-[#7049F5]/20 text-purple-300'
                                  : 'bg-[#398BFF]/15 text-[#398BFF]'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#94A3B8]">{formatDate(u.createdAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={userPage}
                totalPages={Math.max(1, Math.ceil(usersList.length / ADMIN_PAGE_SIZE))}
                totalItems={usersList.length}
                pageSize={ADMIN_PAGE_SIZE}
                onPageChange={(nextPage) => setUserPage(nextPage)}
              />
            </div>
          )}

          {/* REGISTRATIONS TAB */}
          {tab === 'registrations' && (
            <div className="space-y-4">
            <div className="overflow-x-auto rounded-[16px] border border-[#293047] bg-[#171E30]">
              <table className="min-w-full divide-y divide-[#293047] text-left text-xs">
                <thead className="bg-[#111827] font-bold uppercase text-[#94A3B8]">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">College &amp; Branch</th>
                    <th className="px-4 py-3">Hackathon</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Tracked At</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#293047]">
                  {registrations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-[#94A3B8]">
                        No student registrations tracked yet.
                      </td>
                    </tr>
                  ) : (
                    registrations
                      .slice((regPage - 1) * ADMIN_PAGE_SIZE, regPage * ADMIN_PAGE_SIZE)
                      .map((r) => {
                      const meta = getRegistrationStateMeta(r);
                      return (
                        <tr key={r._id} className="hover:bg-[#202A40]/60">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#F8FAFC]">{r.userId?.fullName}</p>
                            <p className="text-[#94A3B8]">{r.userId?.email}</p>
                          </td>
                          <td className="px-4 py-3 text-[#94A3B8]">
                            {r.userId?.collegeName || '—'} ({r.userId?.branch})
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#F8FAFC]">{r.hackathonId?.title}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeCls}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#94A3B8]">
                            {formatDate(r.selfReportedAt || r.registeredAt || r.lastVisitedAt || r.updatedAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteReg(r._id)}
                              className="rounded-lg border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/15"
                              title="Delete registration"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={regPage}
              totalPages={Math.max(1, Math.ceil(registrations.length / ADMIN_PAGE_SIZE))}
              totalItems={registrations.length}
              pageSize={ADMIN_PAGE_SIZE}
              onPageChange={(nextPage) => setRegPage(nextPage)}
            />
            </div>
          )}

          {/* SYSTEM HEALTH TELEMETRY TAB */}
          {tab === 'health' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
                  <Activity className="h-5 w-5 text-[#7049F5]" />
                  Live System &amp; Database Telemetry
                </h2>
                <button
                  type="button"
                  onClick={loadData}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#293047] bg-[#171E30] px-3.5 py-2 text-xs font-bold text-[#F8FAFC] hover:bg-[#202A40]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh Telemetry
                </button>
              </div>

              {systemMetrics ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#94A3B8]">
                      <Database className="h-4 w-4 text-[#398BFF]" />
                      Database Health
                    </span>
                    <p className="mt-2 text-xl font-extrabold text-[#22C55E]">
                      {systemMetrics.database?.state?.toUpperCase()}
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Host: {systemMetrics.database?.host || 'Atlas'} • Active In-Flight:{' '}
                      <strong className="text-[#F8FAFC]">{systemMetrics.api?.activeInFlight ?? 0}</strong>
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Failures: <strong className="text-[#F8FAFC]">{systemMetrics.database?.connectionFailures ?? 0}</strong>
                      {systemMetrics.database?.connections && (
                        <>
                          {' '}
                          • Current Pool: <strong className="text-[#F8FAFC]">{systemMetrics.database.connections.current}</strong>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                    <span className="text-xs font-bold uppercase text-[#94A3B8]">API Response Times</span>
                    <p className="mt-2 text-xl font-extrabold text-[#F8FAFC]">
                      {systemMetrics.api?.latencyMs?.avg ?? 0} ms avg
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      P95: <strong className="text-[#F8FAFC]">{systemMetrics.api?.latencyMs?.p95 ?? 0} ms</strong> • P99:{' '}
                      <strong className="text-[#F8FAFC]">{systemMetrics.api?.latencyMs?.p99 ?? 0} ms</strong>
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Cache Hit Rate: <strong className="text-[#22C55E]">{systemMetrics.cache?.hitRatePercent ?? 0}%</strong>
                    </p>
                  </div>

                  <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                    <span className="text-xs font-bold uppercase text-[#94A3B8]">Server Memory &amp; CPU</span>
                    <p className="mt-2 text-xl font-extrabold text-[#F8FAFC]">
                      {systemMetrics.memoryMB?.rss ?? 0} MB RSS
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Heap: <strong className="text-[#F8FAFC]">{systemMetrics.memoryMB?.heapUsed ?? 0}</strong> /{' '}
                      {systemMetrics.memoryMB?.heapTotal ?? 0} MB
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Loop Lag P99: <strong className="text-[#F8FAFC]">{systemMetrics.cpu?.eventLoopLagMs?.p99 ?? 0} ms</strong> • Load:{' '}
                      <strong className="text-[#F8FAFC]">{systemMetrics.cpu?.loadAvg1m ?? 0}</strong>
                    </p>
                  </div>

                  <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-5">
                    <span className="text-xs font-bold uppercase text-[#94A3B8]">Protection &amp; Errors</span>
                    <p className="mt-2 text-xl font-extrabold text-[#F8FAFC]">
                      {systemMetrics.api?.totalRequests ?? 0} reqs
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      429 Rate Limit: <strong className="text-[#F8FAFC]">{systemMetrics.api?.trackedErrors?.http429 ?? 0}</strong> • 503 Overload:{' '}
                      <strong className="text-[#F8FAFC]">{systemMetrics.api?.trackedErrors?.http503 ?? 0}</strong>
                    </p>
                    <p className="mt-1 text-xs text-rose-400">
                      500 Errors: <strong>{systemMetrics.api?.trackedErrors?.http500 ?? 0}</strong> • Failed Regs:{' '}
                      <strong>{systemMetrics.api?.failedRegistrations ?? 0}</strong>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6 text-xs text-[#94A3B8]">
                  Telemetry unavailable.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ADD / EDIT HACKATHON MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="animate-modal-in max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#293047] bg-[#171E30] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#293047] pb-4">
              <h2 className="text-lg font-extrabold text-[#F8FAFC]">
                {editingId ? 'Edit Verified Hackathon' : 'Add Verified Hackathon'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveModal} className="mt-4 grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelCls}>Hackathon Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Organizer Name *</label>
                <input
                  required
                  value={form.organizerName}
                  onChange={(e) => setForm({ ...form, organizerName: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Organizer Type</label>
                <select
                  value={form.organizerType}
                  onChange={(e) => setForm({ ...form, organizerType: e.target.value })}
                  className={inputCls}
                >
                  {['College', 'Company', 'Government', 'Community'].map((t) => (
                    <option key={t} value={t} className="bg-[#111827] text-[#F8FAFC]">
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Official Registration URL *</label>
                <input
                  type="url"
                  required
                  value={form.officialRegistrationUrl}
                  onChange={(e) => setForm({ ...form, officialRegistrationUrl: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Source URL *</label>
                <input
                  type="url"
                  required
                  value={form.sourceUrl}
                  onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Official Website URL</label>
                <input
                  type="url"
                  value={form.officialWebsiteUrl}
                  onChange={(e) => setForm({ ...form, officialWebsiteUrl: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Total Prize Pool (INR)</label>
                <input
                  type="number"
                  value={form.prizePoolAmount}
                  onChange={(e) => setForm({ ...form, prizePoolAmount: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Prize Display Text</label>
                <input
                  value={form.prizePoolDisplay}
                  onChange={(e) => setForm({ ...form, prizePoolDisplay: e.target.value })}
                  placeholder="₹1,50,000"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>First Prize</label>
                <input
                  value={form.firstPrize}
                  onChange={(e) => setForm({ ...form, firstPrize: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Registration Deadline</label>
                <input
                  type="date"
                  value={form.registrationDeadline}
                  onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Event Start Date</label>
                <input
                  type="date"
                  value={form.eventStartDate}
                  onChange={(e) => setForm({ ...form, eventStartDate: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Mode</label>
                <select
                  value={form.mode}
                  onChange={(e) => setForm({ ...form, mode: e.target.value })}
                  className={inputCls}
                >
                  <option value="offline" className="bg-[#111827] text-[#F8FAFC]">Offline</option>
                  <option value="online" className="bg-[#111827] text-[#F8FAFC]">Online</option>
                  <option value="hybrid" className="bg-[#111827] text-[#F8FAFC]">Hybrid</option>
                </select>
              </div>

              <div>
                <label className={labelCls}>City</label>
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>State</label>
                <input
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Venue</label>
                <input
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Domains (comma-separated)</label>
                <input
                  value={form.domains}
                  onChange={(e) => setForm({ ...form, domains: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Skills (comma-separated)</label>
                <input
                  value={form.skills}
                  onChange={(e) => setForm({ ...form, skills: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="flex flex-wrap gap-6 pt-1 sm:col-span-2">
                <label className="flex items-center gap-2 text-xs font-bold text-[#F8FAFC]">
                  <input
                    type="checkbox"
                    checked={form.verified}
                    onChange={(e) => setForm({ ...form, verified: e.target.checked })}
                    className="h-4 w-4 rounded border-[#293047] bg-[#111827] text-[#22C55E]"
                  />
                  Mark as Verified Opportunity
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-[#F8FAFC]">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                    className="h-4 w-4 rounded border-[#293047] bg-[#111827] text-[#7049F5]"
                  />
                  Pin as Featured
                </label>
              </div>

              <div className="flex justify-end gap-3 border-t border-[#293047] pt-4 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#293047] bg-[#111827] px-5 py-2.5 text-xs font-bold text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalSaving}
                  className="hs-btn-primary rounded-xl px-6 py-2.5 text-xs font-bold disabled:opacity-60"
                >
                  {modalSaving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Hackathon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
