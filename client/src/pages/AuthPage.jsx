import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Code2, Loader2, LocateFixed, LogIn, MapPin, Search, UserPlus } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';

const BRANCHES = ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security', 'CS & Allied'];

const inputCls =
  'mt-1 w-full rounded-xl border border-[#293047] bg-[#111827] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none transition focus:border-[#7049F5]';
const labelCls = 'text-xs font-semibold text-[#94A3B8]';

export default function AuthPage() {
  const { login, register } = useAuth();
  const { playSound } = useSound();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next') || '/';
  const tabParam = searchParams.get('tab') || searchParams.get('mode');

  const [mode, setMode] = useState(tabParam === 'register' || tabParam === 'signup' ? 'register' : 'login');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (tabParam === 'register' || tabParam === 'signup') setMode('register');
    else if (tabParam === 'login') setMode('login');
  }, [tabParam]);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields (preserved if submission fails)
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    collegeName: '',
    degree: 'B.Tech',
    branch: 'CSE',
    currentYear: 3,
    graduationYear: 2027,
    city: '',
    state: '',
    district: '',
    pinCode: '',
    latitude: null,
    longitude: null,
    locationPermission: 'prompt',
    deviceLocation: null,
    skills: 'React, Node.js, Python, Machine Learning',
    githubUrl: '',
    linkedinUrl: '',
  });

  const [collegeSuggestions, setCollegeSuggestions] = useState([]);
  const [collegeDropdownOpen, setCollegeDropdownOpen] = useState(false);
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [locNotice, setLocNotice] = useState('');
  const collegeBoxRef = useRef(null);
  const skipCollegeSearch = useRef(false);

  useEffect(() => {
    if (skipCollegeSearch.current) {
      skipCollegeSearch.current = false;
      return undefined;
    }
    const q = form.collegeName.trim();
    if (!collegeDropdownOpen || q.length < 2) {
      if (q.length < 2) setCollegeSuggestions([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/colleges/search?q=${encodeURIComponent(q)}`);
        setCollegeSuggestions(res.colleges || []);
      } catch {
        setCollegeSuggestions([]);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [form.collegeName, collegeDropdownOpen]);

  useEffect(() => {
    const onOutside = (e) => {
      if (collegeBoxRef.current && !collegeBoxRef.current.contains(e.target)) {
        setCollegeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleDetectLocation = () => {
    playSound('buttonClick');
    setLocNotice('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setForm((prev) => ({ ...prev, locationPermission: 'unavailable' }));
      setLocNotice('Browser geolocation is unavailable. Please enter your city, state, and PIN manually.');
      return;
    }
    setDetectingLoc(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        try {
          const rev = await apiFetch(`/location/reverse?lat=${lat}&lng=${lng}`);
          const loc = rev.location || {};
          const devLoc = {
            country: loc.country || 'India',
            state: loc.state || '',
            city: loc.city || '',
            district: loc.district || '',
            pinCode: loc.pinCode || '',
            latitude: lat,
            longitude: lng,
          };
          setForm((prev) => ({
            ...prev,
            city: prev.city || loc.city || '',
            state: prev.state || loc.state || '',
            district: loc.district || prev.district || '',
            pinCode: prev.pinCode || loc.pinCode || '',
            locationPermission: 'granted',
            deviceLocation: devLoc,
          }));
          setLocNotice(
            `Detected ${[loc.city, loc.district, loc.state, loc.pinCode].filter(Boolean).join(', ')}. You can edit any field.`
          );
          showToast('Location detected via LocationIQ!', 'success');
        } catch {
          setForm((prev) => ({ ...prev, locationPermission: 'granted' }));
          setLocNotice('GPS coordinates captured. Please verify your city and PIN manually.');
        } finally {
          setDetectingLoc(false);
        }
      },
      () => {
        setDetectingLoc(false);
        setForm((prev) => ({ ...prev, locationPermission: 'denied' }));
        setLocNotice('Location permission denied. Enter your college city, state, and PIN manually below.');
        showToast('Manual location entry enabled.', 'info');
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 180000 }
    );
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const user = await login(loginEmail, loginPassword);
      playSound('loginSuccess');
      showToast(`Welcome back, ${user.fullName}!`, 'success');
      navigate(user.role === 'admin' && nextPath === '/' ? '/admin' : nextPath);
    } catch (err) {
      const msg = err.message || 'Login failed.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const user = await register({
        ...form,
        currentYear: Number(form.currentYear),
        graduationYear: Number(form.graduationYear),
      });
      playSound('loginSuccess');
      showToast(`Account created for ${user.fullName}!`, 'success');
      navigate(nextPath);
    } catch (err) {
      const msg = err.message || 'Registration failed.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="overflow-hidden rounded-2xl border border-[#293047] bg-[#171E30] shadow-2xl">
        {/* Header */}
        <div className="border-b border-[#293047] bg-[#111827] px-6 py-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7049F5] to-[#398BFF] text-white shadow-lg shadow-[#7049F5]/20">
            <Code2 className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-[#F8FAFC]">
            {mode === 'login' ? 'Sign In to HackSphere' : 'Create B.Tech Student Account'}
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Save hackathons, track database-confirmed registrations, and discover nearby events.
          </p>

          <div className="mx-auto mt-6 inline-flex rounded-xl border border-[#293047] bg-[#171E30] p-1">
            <button
              type="button"
              onClick={() => {
                playSound('toggle');
                setMode('login');
                setError('');
              }}
              className={`flex items-center gap-1.5 rounded-lg px-5 py-2 text-xs font-bold transition ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-[#7049F5] to-[#398BFF] text-white shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('toggle');
                setMode('register');
                setError('');
              }}
              className={`flex items-center gap-1.5 rounded-lg px-5 py-2 text-xs font-bold transition ${
                mode === 'register'
                  ? 'bg-gradient-to-r from-[#7049F5] to-[#398BFF] text-white shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Student Sign Up
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {error && (
            <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-300">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className={labelCls}>College / Personal Email</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="student@college.edu"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Password</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={inputCls}
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] py-3 text-sm font-bold text-white shadow-lg shadow-[#7049F5]/20 transition hover:brightness-110 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Signing In...' : 'Login to HackSphere'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="grid gap-4 sm:grid-cols-2">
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
              <div>
                <label className={labelCls}>Email Address *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="aarav@cse.edu"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Password (min 6 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className={inputCls}
                />
              </div>
              <div ref={collegeBoxRef} className="relative">
                <label className={labelCls}>College Name *</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-4 h-4 w-4 text-[#94A3B8]" />
                  <input
                    type="text"
                    required
                    value={form.collegeName}
                    onFocus={() => setCollegeDropdownOpen(true)}
                    onChange={(e) => {
                      setForm({ ...form, collegeName: e.target.value, latitude: null, longitude: null });
                      setCollegeDropdownOpen(true);
                    }}
                    placeholder="IIIT Hyderabad / NIT Trichy"
                    autoComplete="off"
                    className={`${inputCls} pl-9`}
                  />
                </div>
                {collegeDropdownOpen && collegeSuggestions.length > 0 && (
                  <div className="animate-modal-in absolute left-0 right-0 z-40 mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-[#293047] bg-[#111827] shadow-2xl">
                    {collegeSuggestions.map((c, idx) => (
                      <button
                        key={`${c.collegeName}-${idx}`}
                        type="button"
                        onClick={() => {
                          skipCollegeSearch.current = true;
                          setCollegeDropdownOpen(false);
                          setForm((prev) => ({
                            ...prev,
                            collegeName: c.collegeName,
                            city: c.city || prev.city,
                            state: c.state || prev.state,
                            pinCode: c.pinCode || prev.pinCode,
                            latitude: c.lat ?? prev.latitude,
                            longitude: c.lng ?? prev.longitude,
                          }));
                        }}
                        className="flex w-full items-center justify-between gap-2 border-b border-[#293047] px-3 py-2 text-left text-xs last:border-none hover:bg-[#202A40]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#F8FAFC]">{c.collegeName}</p>
                          <p className="truncate text-[11px] text-[#94A3B8]">
                            {[c.city, c.state].filter(Boolean).join(', ')}
                          </p>
                        </div>
                        {c.pinCode && (
                          <span className="shrink-0 font-mono text-[10px] font-bold text-purple-300">
                            {c.pinCode}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className={labelCls}>Degree</label>
                <input
                  type="text"
                  value={form.degree}
                  onChange={(e) => setForm({ ...form, degree: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Branch</label>
                <select
                  value={form.branch}
                  onChange={(e) => setForm({ ...form, branch: e.target.value })}
                  className={inputCls}
                >
                  {BRANCHES.map((b) => (
                    <option key={b} value={b} className="bg-[#111827] text-[#F8FAFC]">
                      B.Tech {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Current Year</label>
                <select
                  value={form.currentYear}
                  onChange={(e) => setForm({ ...form, currentYear: Number(e.target.value) })}
                  className={inputCls}
                >
                  {[1, 2, 3, 4].map((y) => (
                    <option key={y} value={y} className="bg-[#111827] text-[#F8FAFC]">
                      Year {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Graduation Year</label>
                <input
                  type="number"
                  min={2024}
                  max={2032}
                  value={form.graduationYear}
                  onChange={(e) => setForm({ ...form, graduationYear: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#293047] bg-[#111827] px-3.5 py-2.5 sm:col-span-2">
                <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                  <MapPin className="h-4 w-4 text-[#398BFF]" />
                  <span>{locNotice || 'Detect your location or enter college city, state & PIN below.'}</span>
                </div>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={detectingLoc}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#398BFF]/40 bg-[#398BFF]/15 px-3 py-1.5 text-xs font-bold text-[#398BFF] hover:bg-[#398BFF]/25 disabled:opacity-60"
                >
                  {detectingLoc ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5" />}
                  {detectingLoc ? 'Detecting...' : 'Detect My Location'}
                </button>
              </div>
              <div>
                <label className={labelCls}>City *</label>
                <input
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Bengaluru"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>State *</label>
                <input
                  type="text"
                  required
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  placeholder="Karnataka"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>PIN Code (Optional)</label>
                <input
                  type="text"
                  value={form.pinCode}
                  onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                  placeholder="560001"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Technical Skills</label>
                <input
                  type="text"
                  value={form.skills}
                  onChange={(e) => setForm({ ...form, skills: e.target.value })}
                  placeholder="React, Python, Docker"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>GitHub URL</label>
                <input
                  type="url"
                  value={form.githubUrl}
                  onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
                  placeholder="https://github.com/username"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>LinkedIn URL</label>
                <input
                  type="url"
                  value={form.linkedinUrl}
                  onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                  placeholder="https://linkedin.com/in/username"
                  className={inputCls}
                />
              </div>

              <div className="pt-2 sm:col-span-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] py-3 text-sm font-bold text-white shadow-lg shadow-[#7049F5]/20 transition hover:brightness-110 disabled:opacity-60"
                >
                  {submitting ? 'Creating Student Account...' : 'Create B.Tech Student Account'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
