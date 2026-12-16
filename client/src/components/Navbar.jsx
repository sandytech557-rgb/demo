import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  Code2,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSound } from '../context/SoundContext';
import { apiFetch } from '../utils/api';
import { formatINR } from '../utils/format';

export default function Navbar() {
  const { user, savedIds, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { soundEnabled, volume, toggleSound, setVolume, playSound } = useSound();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [quickResults, setQuickResults] = useState([]);
  const [quickLoading, setQuickLoading] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const soundRef = useRef(null);
  const avatarRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (soundRef.current && !soundRef.current.contains(e.target)) setSoundMenuOpen(false);
      if (avatarRef.current && !avatarRef.current.contains(e.target)) setAvatarMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    let active = true;
    apiFetch('/student/notifications')
      .then((res) => {
        if (active) setNotifications(res.notifications || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, savedIds.length]);

  useEffect(() => {
    if (!searchOpen || !quickQuery.trim()) {
      setQuickResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setQuickLoading(true);
      try {
        const res = await apiFetch(`/hackathons?search=${encodeURIComponent(quickQuery.trim())}&limit=5`);
        setQuickResults(res.hackathons || []);
      } catch {
        setQuickResults([]);
      } finally {
        setQuickLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [quickQuery, searchOpen]);

  const handleSectionNav = (sectionId) => {
    playSound('navClick');
    setMobileOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#293047] bg-[#090D18]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Left: Logo */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#F8FAFC]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#7049F5] to-[#398BFF] shadow-lg shadow-[#7049F5]/20">
            <Code2 className="h-5 w-5 text-white" />
          </span>
          <span>
            Hack<span className="text-[#398BFF]">Sphere</span>
          </span>
        </Link>

        {/* Center: Primary Navigation */}
        <nav className="hidden items-center gap-1 lg:flex">
          <Link
            to="/"
            onClick={() => playSound('navClick')}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
              location.pathname === '/' ? 'bg-[#171E30] text-[#F8FAFC]' : 'text-[#94A3B8] hover:bg-[#171E30] hover:text-[#F8FAFC]'
            }`}
          >
            Home
          </Link>
          <button
            type="button"
            onClick={() => handleSectionNav('featured')}
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-[#94A3B8] transition hover:bg-[#171E30] hover:text-[#F8FAFC]"
          >
            Featured
          </button>
          <button
            type="button"
            onClick={() => handleSectionNav('nearby')}
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-[#94A3B8] transition hover:bg-[#171E30] hover:text-[#F8FAFC]"
          >
            Nearby
          </button>
          <button
            type="button"
            onClick={() => handleSectionNav('explore')}
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-[#94A3B8] transition hover:bg-[#171E30] hover:text-[#F8FAFC]"
          >
            Explore
          </button>
          <button
            type="button"
            onClick={() => handleSectionNav('about')}
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-[#94A3B8] transition hover:bg-[#171E30] hover:text-[#F8FAFC]"
          >
            About
          </button>
        </nav>

        {/* Right: Utilities & Auth */}
        <div className="hidden items-center gap-2 lg:flex">
          {/* Quick Search Dropdown */}
          <div className="relative" ref={searchRef}>
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Quick search"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#293047] bg-[#171E30] text-[#94A3B8] transition hover:border-[#7049F5]/60 hover:text-[#F8FAFC]"
            >
              <Search className="h-4 w-4" />
            </button>
            {searchOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#293047] bg-[#171E30] p-3 shadow-2xl">
                <input
                  type="text"
                  autoFocus
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Search hackathons, AI, college..."
                  className="w-full rounded-xl border border-[#293047] bg-[#090D18] px-3 py-2 text-xs text-[#F8FAFC] placeholder-[#94A3B8] focus:border-[#7049F5] focus:outline-none"
                />
                <div className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
                  {quickLoading ? (
                    <p className="px-2 py-3 text-center text-xs text-[#94A3B8]">Searching...</p>
                  ) : quickQuery.trim() && quickResults.length === 0 ? (
                    <p className="px-2 py-3 text-center text-xs text-[#94A3B8]">No matching hackathons found.</p>
                  ) : (
                    quickResults.map((h) => (
                      <Link
                        key={h._id}
                        to={`/hackathons/${h.slug || h._id}`}
                        onClick={() => setSearchOpen(false)}
                        className="block rounded-xl border border-transparent p-2 transition hover:border-[#293047] hover:bg-[#202A40]"
                      >
                        <p className="truncate text-xs font-bold text-[#F8FAFC]">{h.title}</p>
                        <p className="mt-0.5 flex items-center justify-between text-[11px] text-[#94A3B8]">
                          <span className="truncate">{h.organizerName}</span>
                          <span className="font-semibold text-[#398BFF]">
                            {h.prizePoolAmount > 0 ? formatINR(h.prizePoolAmount) : h.mode}
                          </span>
                        </p>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Saved Hackathons */}
          <Link
            to="/saved"
            className={`relative flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              location.pathname === '/saved'
                ? 'border-[#7049F5] bg-[#7049F5]/15 text-[#F8FAFC]'
                : 'border-[#293047] bg-[#171E30] text-[#94A3B8] hover:border-[#7049F5]/50 hover:text-[#F8FAFC]'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5 text-[#7049F5]" />
            <span>Saved</span>
            {savedIds.length > 0 && (
              <span className="rounded-full bg-[#7049F5] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {savedIds.length}
              </span>
            )}
          </Link>

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  playSound('navClick');
                  navigate('/auth?next=/dashboard');
                  return;
                }
                playSound(notifOpen ? 'buttonClick' : 'notification');
                setNotifOpen((v) => !v);
              }}
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#293047] bg-[#171E30] text-[#94A3B8] transition hover:border-[#398BFF]/60 hover:text-[#F8FAFC]"
            >
              <Bell className="h-4 w-4" />
              {notifications.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#398BFF] text-[10px] font-bold text-white">
                  {notifications.length > 9 ? '9+' : notifications.length}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#293047] bg-[#171E30] p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-[#F8FAFC]">Notifications</span>
                  <Link
                    to="/dashboard?tab=notifications"
                    onClick={() => setNotifOpen(false)}
                    className="text-[11px] font-semibold text-[#398BFF] hover:underline"
                  >
                    View all
                  </Link>
                </div>
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#94A3B8]">No upcoming deadline alerts yet.</p>
                  ) : (
                    notifications.slice(0, 5).map((n) => (
                      <Link
                        key={n.id}
                        to={n.link}
                        onClick={() => setNotifOpen(false)}
                        className="block rounded-xl border border-[#293047] bg-[#111827] p-2.5 transition hover:border-[#7049F5]/50"
                      >
                        <p className="text-xs font-bold text-[#F8FAFC]">{n.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#94A3B8]">{n.message}</p>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Light / Dark Theme Toggle */}
          <button
            type="button"
            onClick={() => {
              playSound('toggle');
              toggleTheme();
            }}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#293047] bg-[#171E30] text-[#94A3B8] transition hover:border-[#7049F5]/60 hover:text-[#F8FAFC]"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[#7049F5]" />}
          </button>

          {/* Sound Effects Control (Global Mute & Volume) */}
          <div className="relative" ref={soundRef}>
            <div className="flex items-center overflow-hidden rounded-xl border border-[#293047] bg-[#171E30]">
              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                title={soundEnabled ? 'UI Sounds ON (click to mute)' : 'UI Sounds OFF (click to enable)'}
                className={`flex h-9 items-center gap-1.5 px-2.5 text-xs font-semibold transition ${
                  soundEnabled ? 'text-[#22C55E] hover:bg-[#202A40]' : 'text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]'
                }`}
              >
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  playSound('buttonClick');
                  setSoundMenuOpen((v) => !v);
                }}
                aria-label="Open volume settings"
                className="flex h-9 items-center border-l border-[#293047] px-1.5 text-[10px] font-bold text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]"
              >
                {Math.round(volume * 100)}%
              </button>
            </div>

            {soundMenuOpen && (
              <div className="animate-modal-in absolute right-0 mt-2 w-60 rounded-2xl border border-[#293047] bg-[#171E30] p-3.5 shadow-2xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F8FAFC]">UI Sound Effects</span>
                  <button
                    type="button"
                    onClick={toggleSound}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      soundEnabled ? 'bg-[#22C55E]/15 text-[#22C55E]' : 'bg-[#111827] text-[#94A3B8]'
                    }`}
                  >
                    {soundEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-[11px] text-[#94A3B8]">
                    <span>Volume</span>
                    <span className="font-semibold text-[#F8FAFC]">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    value={Math.round(volume * 100)}
                    onChange={(e) => setVolume(Number(e.target.value) / 100)}
                    aria-label="Sound effects volume"
                    className="mt-1.5 w-full accent-[#7049F5]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!soundEnabled) toggleSound();
                    else playSound('loginSuccess');
                  }}
                  className="mt-2.5 w-full rounded-xl border border-[#293047] bg-[#111827] py-1.5 text-[11px] font-semibold text-[#398BFF] hover:bg-[#202A40]"
                >
                  Test Sound Chime
                </button>
              </div>
            )}
          </div>

          {user?.role === 'admin' && (
            <Link
              to="/admin"
              className="flex items-center gap-1.5 rounded-xl border border-[#7049F5]/40 bg-[#7049F5]/15 px-3 py-2 text-xs font-semibold text-purple-200 transition hover:bg-[#7049F5]/25"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </Link>
          )}

          {!user ? (
            <Link
              to="/auth"
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-[#7049F5]/20 transition hover:brightness-110"
            >
              <LogIn className="h-3.5 w-3.5" />
              Login / Sign Up
            </Link>
          ) : (
            <div className="relative" ref={avatarRef}>
              <button
                type="button"
                onClick={() => setAvatarMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-xl border border-[#293047] bg-[#171E30] px-2.5 py-1.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-[#7049F5]/60"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#7049F5] to-[#398BFF] text-xs font-bold text-white">
                  {user.fullName?.charAt(0)?.toUpperCase() || 'S'}
                </span>
                <span className="max-w-[110px] truncate">{user.fullName}</span>
              </button>

              {avatarMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-2xl border border-[#293047] bg-[#171E30] p-1.5 shadow-2xl">
                  <Link
                    to="/dashboard"
                    onClick={() => setAvatarMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-[#202A40]"
                  >
                    <LayoutDashboard className="h-4 w-4 text-[#7049F5]" />
                    Student Dashboard
                  </Link>
                  <Link
                    to="/profile"
                    onClick={() => setAvatarMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-[#202A40]"
                  >
                    <User className="h-4 w-4 text-[#398BFF]" />
                    My Profile
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      logout();
                      navigate('/');
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-300 hover:bg-[#202A40]"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mobile Controls + Hamburger */}
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => {
              playSound('toggle');
              toggleTheme();
            }}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="rounded-xl border border-[#293047] bg-[#171E30] p-2 text-[#94A3B8] transition"
          >
            {isDark ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5 text-[#7049F5]" />}
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className={`rounded-xl border border-[#293047] bg-[#171E30] p-2 transition ${
              soundEnabled ? 'text-[#22C55E]' : 'text-[#94A3B8]'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              playSound('toggle');
              setMobileOpen((o) => !o);
            }}
            className="rounded-xl border border-[#293047] bg-[#171E30] p-2 text-[#F8FAFC]"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#293047] bg-[#111827] px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-1.5">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#F8FAFC] hover:bg-[#171E30]"
            >
              Home
            </Link>
            <button
              type="button"
              onClick={() => handleSectionNav('featured')}
              className="rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#94A3B8] hover:bg-[#171E30] hover:text-[#F8FAFC]"
            >
              Featured Hackathons
            </button>
            <button
              type="button"
              onClick={() => handleSectionNav('nearby')}
              className="rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#94A3B8] hover:bg-[#171E30] hover:text-[#F8FAFC]"
            >
              Nearby Hackathons
            </button>
            <button
              type="button"
              onClick={() => handleSectionNav('explore')}
              className="rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#94A3B8] hover:bg-[#171E30] hover:text-[#F8FAFC]"
            >
              Explore All
            </button>
            <Link
              to="/saved"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-[#94A3B8] hover:bg-[#171E30] hover:text-[#F8FAFC]"
            >
              <span>Saved Hackathons</span>
              {savedIds.length > 0 && (
                <span className="rounded-full bg-[#7049F5] px-2 py-0.5 text-xs font-bold text-white">
                  {savedIds.length}
                </span>
              )}
            </Link>
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#94A3B8] hover:bg-[#171E30] hover:text-[#F8FAFC]"
            >
              Student Dashboard
            </Link>
            {/* Light / Dark Theme Toggle */}
          <button
            type="button"
            onClick={() => {
              playSound('toggle');
              toggleTheme();
            }}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#293047] bg-[#171E30] text-[#94A3B8] transition hover:border-[#7049F5]/60 hover:text-[#F8FAFC]"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[#7049F5]" />}
          </button>

          {/* Sound Effects Control (Global Mute & Volume) */}
          <div className="relative" ref={soundRef}>
            <div className="flex items-center overflow-hidden rounded-xl border border-[#293047] bg-[#171E30]">
              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                title={soundEnabled ? 'UI Sounds ON (click to mute)' : 'UI Sounds OFF (click to enable)'}
                className={`flex h-9 items-center gap-1.5 px-2.5 text-xs font-semibold transition ${
                  soundEnabled ? 'text-[#22C55E] hover:bg-[#202A40]' : 'text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]'
                }`}
              >
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  playSound('buttonClick');
                  setSoundMenuOpen((v) => !v);
                }}
                aria-label="Open volume settings"
                className="flex h-9 items-center border-l border-[#293047] px-1.5 text-[10px] font-bold text-[#94A3B8] hover:bg-[#202A40] hover:text-[#F8FAFC]"
              >
                {Math.round(volume * 100)}%
              </button>
            </div>

            {soundMenuOpen && (
              <div className="animate-modal-in absolute right-0 mt-2 w-60 rounded-2xl border border-[#293047] bg-[#171E30] p-3.5 shadow-2xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F8FAFC]">UI Sound Effects</span>
                  <button
                    type="button"
                    onClick={toggleSound}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      soundEnabled ? 'bg-[#22C55E]/15 text-[#22C55E]' : 'bg-[#111827] text-[#94A3B8]'
                    }`}
                  >
                    {soundEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-[11px] text-[#94A3B8]">
                    <span>Volume</span>
                    <span className="font-semibold text-[#F8FAFC]">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    value={Math.round(volume * 100)}
                    onChange={(e) => setVolume(Number(e.target.value) / 100)}
                    aria-label="Sound effects volume"
                    className="mt-1.5 w-full accent-[#7049F5]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!soundEnabled) toggleSound();
                    else playSound('loginSuccess');
                  }}
                  className="mt-2.5 w-full rounded-xl border border-[#293047] bg-[#111827] py-1.5 text-[11px] font-semibold text-[#398BFF] hover:bg-[#202A40]"
                >
                  Test Sound Chime
                </button>
              </div>
            )}
          </div>

          {user?.role === 'admin' && (
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-purple-300 hover:bg-[#171E30]"
              >
                Admin Panel
              </Link>
            )}
            <div className="mt-2 border-t border-[#293047] pt-3">
              {!user ? (
                <Link
                  to="/auth"
                  onClick={() => setMobileOpen(false)}
                  className="block w-full rounded-xl bg-gradient-to-r from-[#7049F5] to-[#398BFF] px-4 py-2.5 text-center text-sm font-bold text-white"
                >
                  Login / Sign Up
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                    navigate('/');
                  }}
                  className="w-full rounded-xl border border-[#293047] bg-[#171E30] px-4 py-2 text-sm font-semibold text-rose-300"
                >
                  Logout ({user.fullName})
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
