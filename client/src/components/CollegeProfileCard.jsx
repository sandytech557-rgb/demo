import React, { useEffect, useRef, useState } from 'react';
import { Building2, CheckCircle2, GraduationCap, Loader2, MapPin, Save, Search } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';

const COURSES = ['B.Tech', 'B.E.', 'BCA', 'MCA', 'M.Tech', 'B.Sc CS', 'Other'];
const BRANCHES = ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security', 'ECE', 'CS & Allied'];
const YEARS = ['1st', '2nd', '3rd', '4th'];

const inputCls =
  'mt-1 w-full rounded-xl border border-[#293047] bg-[#111827] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none transition focus:border-[#7049F5]';
const labelCls = 'text-xs font-semibold text-[#94A3B8]';

export default function CollegeProfileCard({
  initialProfile,
  fallbackUser,
  locationPermission,
  deviceLocation,
  onSaveCollegeProfile,
}) {
  const { playSound } = useSound();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    fullName: '',
    collegeName: '',
    collegeCity: '',
    collegeState: '',
    collegePincode: '',
    course: 'B.Tech',
    branch: 'CSE',
    currentYear: '3rd',
    collegeWebsite: '',
    studentEmail: '',
    universityName: '',
    latitude: null,
    longitude: null,
  });

  const [suggestions, setSuggestions] = useState([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchingColleges, setSearchingColleges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState(null);

  const boxRef = useRef(null);
  const skipNextSearch = useRef(false);

  useEffect(() => {
    const src = initialProfile || fallbackUser || {};
    setForm({
      fullName: src.fullName || '',
      collegeName: src.collegeName || '',
      collegeCity: src.collegeCity || '',
      collegeState: src.collegeState || '',
      collegePincode: src.collegePincode || '',
      course: src.course || 'B.Tech',
      branch: src.branch || 'CSE',
      currentYear: src.currentYear || '3rd',
      collegeWebsite: src.collegeWebsite || '',
      studentEmail: src.studentEmail || '',
      universityName: src.universityName || '',
      latitude: initialProfile?.latitude ?? null,
      longitude: initialProfile?.longitude ?? null,
    });
    if (initialProfile?.updatedAt) {
      setSavedAt(initialProfile.updatedAt);
    }
  }, [initialProfile, fallbackUser]);

  // Smart debounced College Autocomplete
  useEffect(() => {
    if (skipNextSearch.current) {
      skipNextSearch.current = false;
      return undefined;
    }
    const q = form.collegeName.trim();
    if (!dropdownOpen || q.length < 2) {
      if (q.length < 2) setSuggestions([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      setSearchingColleges(true);
      try {
        const res = await apiFetch(`/colleges/search?q=${encodeURIComponent(q)}`);
        setSuggestions(res.colleges || []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearchingColleges(false);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [form.collegeName, dropdownOpen]);

  useEffect(() => {
    const onOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleSelectCollege = (c) => {
    playSound('toggle');
    skipNextSearch.current = true;
    setDropdownOpen(false);
    setForm((prev) => ({
      ...prev,
      collegeName: c.collegeName || prev.collegeName,
      collegeCity: c.city || prev.collegeCity,
      collegeState: c.state || prev.collegeState,
      collegePincode: c.pinCode || prev.collegePincode,
      universityName: c.universityName || prev.universityName,
      collegeWebsite: c.website || prev.collegeWebsite,
      latitude: c.lat ?? null,
      longitude: c.lng ?? null,
    }));
    showToast(`Selected ${c.collegeName}`, 'info', { silent: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');

    if (!/^\d{6}$/.test(String(form.collegePincode || '').trim())) {
      const msg = 'College PIN Code must be a valid 6-digit Indian PIN code.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setSaving(true);
    try {
      const saved = await onSaveCollegeProfile({
        ...form,
        locationPermission,
        deviceLocation,
      });
      setSavedAt(saved?.updatedAt || new Date().toISOString());
      playSound('loginSuccess');
      showToast('College profile saved and synced to Nearby Hackathons!', 'success');
    } catch (err) {
      const msg = err.message || 'Could not save college profile.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[16px] border border-[#293047] bg-[#171E30] p-6 shadow-xl"
    >
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
            <GraduationCap className="h-5 w-5 text-[#7049F5]" />
            College Information &amp; Nearby Reference
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Your <strong className="text-[#F8FAFC]">College Location</strong> powers Nearby Hackathon distance sorting.
            Student-submitted college entries are self-declared unless matched.
          </p>
        </div>
        {savedAt && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-1 text-[11px] font-semibold text-[#22C55E]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Saved to MongoDB
          </span>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300">
          {error}
        </div>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Full Name *</label>
          <input
            type="text"
            required
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="Aarav Sharma"
            className={inputCls}
          />
        </div>

        {/* Smart College Autocomplete Input */}
        <div ref={boxRef} className="relative">
          <label className={labelCls}>College / University Name *</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-4 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              required
              value={form.collegeName}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setForm({
                  ...form,
                  collegeName: e.target.value,
                  latitude: null,
                  longitude: null,
                });
                setDropdownOpen(true);
              }}
              placeholder="Type e.g. NIT, IIT, VIT, RVCE..."
              autoComplete="off"
              className={`${inputCls} pl-9 pr-8`}
            />
            {searchingColleges && (
              <Loader2 className="absolute right-3 top-4 h-4 w-4 animate-spin text-[#7049F5]" />
            )}
          </div>

          {dropdownOpen && (suggestions.length > 0 || (form.collegeName.trim().length >= 2 && !searchingColleges)) && (
            <div className="animate-modal-in absolute left-0 right-0 z-40 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-[#293047] bg-[#111827] shadow-2xl">
              {suggestions.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setDropdownOpen(false)}
                  className="flex w-full items-center gap-2 px-4 py-3 text-left text-xs text-[#94A3B8] hover:bg-[#171E30] hover:text-[#F8FAFC]"
                >
                  <Building2 className="h-4 w-4 text-[#398BFF]" />
                  <span>
                    No pre-listed match — keep &ldquo;<strong className="text-[#F8FAFC]">{form.collegeName}</strong>&rdquo; as custom entry
                  </span>
                </button>
              ) : (
                <ul className="divide-y divide-[#293047]">
                  {suggestions.map((c, idx) => (
                    <li key={`${c.collegeName}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectCollege(c)}
                        className="flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-[#202A40]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#F8FAFC]">{c.collegeName}</p>
                          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#94A3B8]">
                            <MapPin className="h-3 w-3 text-[#398BFF]" />
                            {[c.city, c.state].filter(Boolean).join(', ')}
                          </p>
                        </div>
                        {c.pinCode && (
                          <span className="shrink-0 rounded-md border border-[#7049F5]/30 bg-[#7049F5]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-purple-300">
                            {c.pinCode}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div>
          <label className={labelCls}>College City *</label>
          <input
            type="text"
            required
            value={form.collegeCity}
            onChange={(e) => setForm({ ...form, collegeCity: e.target.value, latitude: null, longitude: null })}
            placeholder="New Delhi"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>College State *</label>
          <input
            type="text"
            required
            value={form.collegeState}
            onChange={(e) => setForm({ ...form, collegeState: e.target.value, latitude: null, longitude: null })}
            placeholder="Delhi"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>College PIN Code *</label>
          <input
            type="text"
            required
            maxLength={6}
            value={form.collegePincode}
            onChange={(e) =>
              setForm({
                ...form,
                collegePincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                latitude: null,
                longitude: null,
              })
            }
            placeholder="110036"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>Course *</label>
          <select
            value={form.course}
            onChange={(e) => setForm({ ...form, course: e.target.value })}
            className={inputCls}
          >
            {COURSES.map((c) => (
              <option key={c} value={c} className="bg-[#111827] text-[#F8FAFC]">
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Branch *</label>
          <select
            value={form.branch}
            onChange={(e) => setForm({ ...form, branch: e.target.value })}
            className={inputCls}
          >
            {BRANCHES.map((b) => (
              <option key={b} value={b} className="bg-[#111827] text-[#F8FAFC]">
                {b}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Current Year *</label>
          <select
            value={form.currentYear}
            onChange={(e) => setForm({ ...form, currentYear: e.target.value })}
            className={inputCls}
          >
            {YEARS.map((y) => (
              <option key={y} value={y} className="bg-[#111827] text-[#F8FAFC]">
                {y} Year
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>University Name (Optional)</label>
          <input
            type="text"
            value={form.universityName}
            onChange={(e) => setForm({ ...form, universityName: e.target.value })}
            placeholder="Affiliated University"
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>College Website (Optional)</label>
          <input
            type="url"
            value={form.collegeWebsite}
            onChange={(e) => setForm({ ...form, collegeWebsite: e.target.value })}
            placeholder="https://nitdelhi.ac.in"
            className={inputCls}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Student College Email (Optional)</label>
          <input
            type="email"
            value={form.studentEmail}
            onChange={(e) => setForm({ ...form, studentEmail: e.target.value })}
            placeholder="student@institute.ac.in"
            className={inputCls}
          />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#293047] pt-4">
        <span className="text-[11px] text-[#94A3B8]">
          {form.latitude != null && form.longitude != null
            ? `College coords: ${Number(form.latitude).toFixed(4)}, ${Number(form.longitude).toFixed(4)}`
            : 'College coordinates will resolve automatically from City & PIN upon saving.'}
        </span>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#7049F5]/20 hover:brightness-110 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? 'Saving Profile...' : 'Save College Profile'}
        </button>
      </div>
    </form>
  );
}
