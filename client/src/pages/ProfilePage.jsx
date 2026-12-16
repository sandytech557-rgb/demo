import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Github, Linkedin, LogIn, MapPin, Save, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const BRANCHES = ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security', 'CS & Allied'];

export default function ProfilePage() {
  const { user, loading, updateProfile, savedIds, registrations } = useAuth();
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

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

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <User className="mx-auto h-12 w-12 text-brand-blue" />
        <h1 className="mt-4 text-2xl font-extrabold text-navy-900">Student Profile</h1>
        <p className="mt-2 text-sm text-slate-600">
          Log in or register your B.Tech CSE profile to customize skills, location radius, and track your hackathons.
        </p>
        <Link
          to="/auth?next=/profile"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-purple to-brand-blue px-6 py-3 text-sm font-bold text-white shadow-md"
        >
          <LogIn className="h-4 w-4" />
          Login / Sign Up
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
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
      setSavedMsg('Profile and location preferences updated successfully!');
    } catch (err) {
      setError(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Top Profile Summary Banner */}
      <div className="rounded-3xl bg-navy-950 p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-purple to-brand-blue text-2xl font-extrabold">
              {user.fullName?.charAt(0)?.toUpperCase() || 'S'}
            </div>
            <div>
              <h1 className="text-2xl font-extrabold">{user.fullName}</h1>
              <p className="text-sm text-slate-300">
                {user.degree} {user.branch} • {user.collegeName || 'College not set'}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Year {user.currentYear} • Class of {user.graduationYear} • {user.email}
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <Link
              to="/saved"
              className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-center text-xs font-bold hover:bg-white/15"
            >
              <span className="block text-lg font-extrabold">{savedIds.length}</span>
              Saved
            </Link>
            <Link
              to="/saved"
              className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-center text-xs font-bold hover:bg-white/15"
            >
              <span className="block text-lg font-extrabold">{registrations.length}</span>
              Tracked
            </Link>
          </div>
        </div>
      </div>

      {/* Edit Form */}
      <form onSubmit={handleSubmit} className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-lg font-extrabold text-navy-900">Academic, Developer &amp; Location Preferences</h2>

        {savedMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            {savedMsg}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Full Name</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">College Name</label>
            <input
              type="text"
              value={form.collegeName}
              onChange={(e) => setForm({ ...form, collegeName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Degree</label>
            <input
              type="text"
              value={form.degree}
              onChange={(e) => setForm({ ...form, degree: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Branch</label>
            <select
              value={form.branch}
              onChange={(e) => setForm({ ...form, branch: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {BRANCHES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Current Year</label>
            <select
              value={form.currentYear}
              onChange={(e) => setForm({ ...form, currentYear: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value={1}>1st Year</option>
              <option value={2}>2nd Year</option>
              <option value={3}>3rd Year</option>
              <option value={4}>4th Year</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Graduation Year</label>
            <input
              type="number"
              value={form.graduationYear}
              onChange={(e) => setForm({ ...form, graduationYear: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
              Technical Skills (comma separated)
            </label>
            <input
              type="text"
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              placeholder="React, TypeScript, Node.js, MongoDB, PyTorch"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600">
              <Github className="h-3.5 w-3.5" />
              GitHub Profile URL
            </label>
            <input
              type="url"
              value={form.githubUrl}
              onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600">
              <Linkedin className="h-3.5 w-3.5" />
              LinkedIn Profile URL
            </label>
            <input
              type="url"
              value={form.linkedinUrl}
              onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-6">
          <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-navy-900">
            <MapPin className="h-4 w-4 text-brand-blue" />
            Nearby Hackathon Location Preferences
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">State</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">PIN Code</label>
              <input
                type="text"
                value={form.pinCode}
                onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Preferred Radius</label>
              <select
                value={form.radiusKm}
                onChange={(e) => setForm({ ...form, radiusKm: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value={10}>10 km</option>
                <option value={25}>25 km</option>
                <option value={50}>50 km</option>
                <option value={100}>100 km</option>
              </select>
            </div>
          </div>

          <label className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.autoDetect}
              onChange={(e) => setForm({ ...form, autoDetect: e.target.checked })}
              className="rounded border-slate-300 text-brand-blue"
            />
            Automatically request browser geolocation on homepage (uncheck to always default to saved city/PIN)
          </label>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-purple to-brand-blue px-6 py-3 text-sm font-bold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving Changes...' : 'Save Profile & Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}
