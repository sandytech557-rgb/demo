import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, CheckCircle2, ExternalLink, LogIn, Trash2 } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/format';
import HackathonCard from '../components/HackathonCard';

export default function SavedHackathonsPage() {
  const { user, loading: authLoading, loadStudentData } = useAuth();
  const [tab, setTab] = useState('saved'); // 'saved' | 'registrations'
  const [savedHackathons, setSavedHackathons] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [sRes, rRes] = await Promise.all([
        apiFetch('/student/saved'),
        apiFetch('/student/registrations'),
      ]);
      setSavedHackathons(sRes.hackathons || []);
      setRegistrations(rRes.registrations || []);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) fetchAll();
  }, [authLoading, fetchAll]);

  const handleStatusChange = async (hackathonId, status) => {
    await apiFetch(`/student/registrations/${hackathonId}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    await Promise.all([fetchAll(), loadStudentData()]);
  };

  const handleRemoveReg = async (hackathonId) => {
    await apiFetch(`/student/registrations/${hackathonId}`, { method: 'DELETE' });
    await Promise.all([fetchAll(), loadStudentData()]);
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <Bookmark className="mx-auto h-12 w-12 text-brand-purple" />
        <h1 className="mt-4 text-2xl font-extrabold text-navy-900">Sign in to view Saved Hackathons</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your bookmarked hackathons and registration tracker sync directly with your student account.
        </p>
        <Link
          to="/auth?next=/saved"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-purple to-brand-blue px-6 py-3 text-sm font-bold text-white shadow-md"
        >
          <LogIn className="h-4 w-4" />
          Login / Sign Up
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-extrabold text-navy-900">Saved &amp; Tracked Hackathons</h1>
          <p className="mt-1 text-sm text-slate-600">
            Keep track of bookmarked competitions and manage your official registration statuses.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setTab('saved')}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              tab === 'saved' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            Saved Bookmarks ({savedHackathons.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('registrations')}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              tab === 'registrations' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            Tracked Registrations ({registrations.length})
          </button>
        </div>
      </div>

      {tab === 'saved' ? (
        <div className="mt-8">
          {savedHackathons.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
              <Bookmark className="mx-auto h-10 w-10 text-slate-300" />
              <h2 className="mt-3 text-lg font-bold text-navy-900">No saved hackathons yet</h2>
              <p className="mt-1 text-sm text-slate-500">
                Click the bookmark icon on any hackathon card to save it here for quick access.
              </p>
              <Link
                to="/"
                className="mt-5 inline-block rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white"
              >
                Explore Hackathons
              </Link>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {savedHackathons.map((h) => (
                <HackathonCard key={h._id} hackathon={h} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {registrations.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-slate-300" />
              <h2 className="mt-3 text-lg font-bold text-navy-900">No tracked registrations yet</h2>
              <p className="mt-1 text-sm text-slate-500">
                When you click &ldquo;Register Now&rdquo; on a hackathon detail page while logged in, it automatically
                appears here.
              </p>
            </div>
          ) : (
            registrations.map((reg) => {
              const h = reg.hackathonId;
              return (
                <div
                  key={reg._id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div>
                    <Link
                      to={`/hackathons/${h.slug || h._id}`}
                      className="text-lg font-bold text-navy-900 hover:text-brand-blue"
                    >
                      {h.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-600">
                      {h.organizerName} • Deadline: <strong>{formatDate(h.registrationDeadline)}</strong> • Prize:{' '}
                      <strong>{h.prizePoolDisplay}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={reg.status}
                      onChange={(e) => handleStatusChange(h._id, e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-navy-900"
                    >
                      <option value="clicked_official">Visited Official Link</option>
                      <option value="registered">Registered</option>
                      <option value="participating">Participating</option>
                      <option value="submitted">Project Submitted</option>
                    </select>

                    <a
                      href={h.officialRegistrationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-brand-blue px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      Official Portal
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => handleRemoveReg(h._id)}
                      className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-rose-200 hover:text-rose-600"
                      title="Remove from tracker"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
