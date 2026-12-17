import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import HackysyLogo from './HackysyLogo';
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
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('home');

  const location = useLocation();
  const navigate = useNavigate();
  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const soundRef = useRef(null);
  const avatarRef = useRef(null);
  const manualNavLockRef = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 16);
      if (location.pathname !== '/' || Date.now() < manualNavLockRef.current) return;
      const sections = ['about', 'explore', 'nearby', 'featured'];
      let current = 'home';
      for (const id of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) {
          current = id;
          break;
        }
      }
      setActiveSection(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname]);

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

  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      const target = document.getElementById(sectionId);
      if (!target) return;
      const top = target.getBoundingClientRect().top;
      if (Math.abs(top - 84) > 40) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 650);
  };

  const handleSectionNav = (sectionId) => {
    playSound('navClick');
    setMobileOpen(false);
    manualNavLockRef.current = Date.now() + 1000;
    setActiveSection(sectionId);
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => scrollToSection(sectionId), 250);
    } else {
      scrollToSection(sectionId);
    }
  };

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-all duration-300 ${
        scrolled
          ? 'border-[#293047] bg-[#090D18]/95 shadow-lg shadow-black/25 backdrop-blur-xl'
          : 'border-[#293047]/60 bg-[#090D18]/80 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Left: Logo */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center"
          aria-label="HACKYSY Home"
        >
          <HackysyLogo size="md" />
        </Link>

        {/* Center: Primary Navigation */}
        <nav className="hidden items-center gap-1 lg:flex">
          <Link
            to="/"
            onClick={() => {
              playSound('navClick');
              manualNavLockRef.current = Date.now() + 1000;
              setActiveSection('home');
            }}
            data-active={location.pathname === '/' && activeSection === 'home'}
            className={`nav-link-white-hover rounded-xl px-3.5 py-2 text-sm font-semibold ${
              location.pathname === '/' && activeSection === 'home'
                ? 'text-white shadow-sm ring-1 ring-[#6366F1]/40'
                : 'text-[#E2E8F0]'
            }`}
          >
            Home
          </Link>
          <button
            type="button"
            onClick={() => handleSectionNav('featured')}
            data-active={location.pathname === '/' && activeSection === 'featured'}
            className={`nav-link-white-hover rounded-xl px-3.5 py-2 text-sm font-semibold ${
              location.pathname === '/' && activeSection === 'featured'
                ? 'text-white shadow-sm ring-1 ring-[#6366F1]/40'
                : 'text-[#E2E8F0]'
            }`}
          >
            Featured
          </button>
          <button
            type="button"
            onClick={() => handleSectionNav('nearby')}
            data-active={location.pathname === '/' && activeSection === 'nearby'}
            className={`nav-link-white-hover rounded-xl px-3.5 py-2 text-sm font-semibold ${
              location.pathname === '/' && activeSection === 'nearby'
                ? 'text-white shadow-sm ring-1 ring-[#6366F1]/40'
                : 'text-[#E2E8F0]'
            }`}
          >
            Nearby
          </button>
          <button
            type="button"
            onClick={() => handleSectionNav('explore')}
            data-active={location.pathname === '/' && activeSection === 'explore'}
            className={`nav-link-white-hover rounded-xl px-3.5 py-2 text-sm font-semibold ${
              location.pathname === '/' && activeSection === 'explore'
                ? 'text-white shadow-sm ring-1 ring-[#6366F1]/40'
                : 'text-[#E2E8F0]'
            }`}
          >
            Explore
          </button>
          <button
            type="button"
            onClick={() => handleSectionNav('about')}
            data-active={location.pathname === '/' && activeSection === 'about'}
            className={`nav-link-white-hover rounded-xl px-3.5 py-2 text-sm font-semibold ${
              location.pathname === '/' && activeSection === 'about'
                ? 'text-white shadow-sm ring-1 ring-[#6366F1]/40'
                : 'text-[#E2E8F0]'
            }`}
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
                aria-label="Open profile menu"
                className="flex items-center gap-2 rounded-xl border border-[#293047] bg-[#171E30] px-2.5 py-1.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-[#7049F5]/60"
              >
                {user.avatar && !avatarLoadError ? (
                  <img
                    src={user.avatar}
                    alt={user.fullName || 'Profile'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadError(true)}
                    className="h-6 w-6 rounded-full object-cover ring-1 ring-[#6366F1]/50"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#7049F5] to-[#398BFF] text-xs font-bold text-white">
                    {user.fullName?.charAt(0)?.toUpperCase() || 'S'}
                  </span>
                )}
                <span className="max-w-[110px] truncate">{user.fullName}</span>
              </button>

              {avatarMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#293047] bg-[#171E30] p-1.5 shadow-2xl">
                  <div className="mb-1 border-b border-[#293047] px-3 py-2">
                    <p className="truncate text-xs font-bold text-[#F8FAFC]">{user.fullName}</p>
                    <p className="truncate text-[11px] text-[#94A3B8]">{user.email}</p>
                  </div>
                  <Link
                    to="/profile"
                    onClick={() => setAvatarMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-[#202A40]"
                  >
                    <User className="h-4 w-4 text-[#398BFF]" />
                    Profile
                  </Link>
                  <Link
                    to="/saved"
                    onClick={() => setAvatarMenuOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-[#202A40]"
                  >
                    <span className="flex items-center gap-2">
                      <Bookmark className="h-4 w-4 text-[#7049F5]" />
                      Saved Hackathons
                    </span>
                    {savedIds.length > 0 && (
                      <span className="rounded-full bg-[#7049F5]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#A78BFA]">
                        {savedIds.length}
                      </span>
                    )}
                  </Link>
                  <Link
                    to="/dashboard"
                    onClick={() => setAvatarMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-[#202A40]"
                  >
                    <LayoutDashboard className="h-4 w-4 text-[#6366F1]" />
                    Student Dashboard
                  </Link>
                  <Link
                    to="/dashboard?tab=settings"
                    onClick={() => setAvatarMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-[#202A40]"
                  >
                    <Settings className="h-4 w-4 text-[#94A3B8]" />
                    Settings
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      logout();
                      navigate('/');
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-[#293047] px-3 py-2 pt-2 text-left text-xs font-semibold text-rose-300 hover:bg-[#202A40]"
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
              data-active={location.pathname === '/'}
              className="nav-link-white-hover rounded-xl px-3 py-2.5 text-sm font-medium text-[#F8FAFC]"
            >
              Home
            </Link>
            <button
              type="button"
              onClick={() => handleSectionNav('featured')}
              className="nav-link-white-hover rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#94A3B8]"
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
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#293047] bg-[#111827] px-3 py-2">
                    {user.avatar && !avatarLoadError ? (
                      <img
                        src={user.avatar}
                        alt={user.fullName || 'Profile'}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarLoadError(true)}
                        className="h-7 w-7 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#7049F5] to-[#398BFF] text-xs font-bold text-white">
                        {user.fullName?.charAt(0)?.toUpperCase() || 'S'}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#F8FAFC]">{user.fullName}</p>
                      <p className="truncate text-[11px] text-[#94A3B8]">{user.email}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl border border-[#293047] bg-[#171E30] px-3 py-2 text-center text-xs font-semibold text-[#F8FAFC]"
                    >
                      Profile
                    </Link>
                    <Link
                      to="/dashboard?tab=settings"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl border border-[#293047] bg-[#171E30] px-3 py-2 text-center text-xs font-semibold text-[#F8FAFC]"
                    >
                      Settings
                    </Link>
                  </div>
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
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
