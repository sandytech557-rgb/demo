import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, LocateFixed, LogIn, MapPin, Search, UserPlus } from 'lucide-react';
import HackysyLogo from '../components/HackysyLogo';
import { apiFetch, getGoogleAuthUrl } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';

const BRANCHES = ['CSE', 'IT', 'AI & ML', 'Data Science', 'Cyber Security', 'CS & Allied'];

const inputCls =
  'mt-1 w-full rounded-xl border border-[#293047] bg-[#111827] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none transition focus:border-[#7049F5]';
const labelCls = 'text-xs font-semibold text-[#94A3B8]';

function sanitizeClientNextPath(rawNext) {
  const next = String(rawNext || '/')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (!/^\/(?![/\\])/.test(next) || next.includes('\\')) return '/';
  try {
    const parsed = new URL(next, window.location.origin);
    if (parsed.origin !== window.location.origin) return '/';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

export default function AuthPage() {
  const { login, register } = useAuth();
  const { playSound } = useSound();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = sanitizeClientNextPath(searchParams.get('next'));
  const tabParam = searchParams.get('tab') || searchParams.get('mode');
  const oauthError = searchParams.get('oauth_error') || '';

  const [mode, setMode] = useState(tabParam === 'register' || tabParam === 'signup' ? 'register' : 'login');
  const [googleConfigured, setGoogleConfigured] = useState(true);
  const [error, setError] = useState(() => {
    if (!oauthError) return '';
    const map = {
      access_denied: 'Google sign-in was cancelled. You can try again anytime.',
      cancelled: 'Google sign-in was cancelled.',
      session_expired: 'Your Google login session expired. Please click Continue with Google again.',
      invalid_state: 'Security state mismatch during Google sign-in. Please try again.',
      unverified_identity: 'Your Google account email is not verified by Google.',
      google_not_configured: 'Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured on the server yet.',
      google_auth_failed: 'Unable to complete Google sign-in. Please try again.',
    };
    return map[oauthError] || `Google authentication failed (${oauthError}).`;
  });

  useEffect(() => {
    let active = true;
    apiFetch('/auth/google/status')
      .then((res) => {
        if (active && typeof res?.configured === 'boolean') setGoogleConfigured(res.configured);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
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
    <div className="w-full px-4 py-10 sm:px-6 lg:px-10">
      <div className="mx-auto w-full max-w-2xl overflow-hidden rounded-xl border border-[#293047] bg-[#171E30] shadow-sm">
        {/* Header */}
        <div className="border-b border-[#293047] bg-[#111827] px-6 py-7 text-center">
          <div className="flex justify-center">
            <HackysyLogo size="lg" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-[#F8FAFC]">
            {mode === 'login' ? 'Sign In to HACKYSY' : 'Create B.Tech Student Account'}
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Save hackathons, track registrations, and set your campus location.
          </p>

          <div className="mx-auto mt-5 inline-flex rounded-lg border border-[#293047] bg-[#171E30] p-1">
            <button
              type="button"
              onClick={() => {
                playSound('toggle');
                setMode('login');
                setError('');
              }}
              className={`flex items-center gap-1.5 rounded-md px-5 py-2 text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-[#6366F1] text-white'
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
              className={`flex items-center gap-1.5 rounded-md px-5 py-2 text-xs font-semibold transition ${
                mode === 'register'
                  ? 'bg-[#6366F1] text-white'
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

          {/* Official Google OAuth 2.0 / OIDC Button */}
          <div className="mb-6">
            <button
              type="button"
              onClick={() => {
                playSound('buttonClick');
                window.location.assign(getGoogleAuthUrl(nextPath));
              }}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#293047] bg-[#111827] px-4 py-3 text-sm font-semibold text-[#F8FAFC] transition hover:border-[#6366F1]/70 hover:bg-[#202A40]"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.225 1.16-3.25 0-6.01-2.19-7-5.15H.99v3.14C3.03 21.2 7.21 24 12 24Z" />
                <path fill="#FBBC05" d="M5 14c-.25-.72-.39-1.49-.39-2.29s.14-1.57.39-2.29V6.28H.99A11.98 11.98 0 0 0 0 11.71c0 1.93.46 3.76 1.29 5.43L5 14Z" />
                <path fill="#EA4335" d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.29 0 12 0 7.21 0 3.03 2.8 1.29 6.86l4.01 3.14C6.28 7.04 8.75 4.75 12 4.75Z" />
              </svg>
              Continue with Google
            </button>
            {!googleConfigured && (
              <p className="mt-2 text-center text-[11px] text-amber-400">
                Requires <code className="font-mono">GOOGLE_CLIENT_ID</code> &amp; <code className="font-mono">GOOGLE_CLIENT_SECRET</code> in server environment variables.
              </p>
            )}
            <div className="relative my-5 flex items-center">
              <div className="flex-grow border-t border-[#293047]" />
              <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                or continue with email
              </span>
              <div className="flex-grow border-t border-[#293047]" />
            </div>
          </div>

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
                className="hs-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Signing In...' : 'Login to HACKYSY'}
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
                  className="hs-btn-primary w-full rounded-xl py-3 text-sm font-bold disabled:opacity-60"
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
