import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Github, Globe, Mail, ShieldCheck, X } from 'lucide-react';
import HackysyLogo from './HackysyLogo';

const MODAL_CONTENT = {
  privacy: {
    title: 'Privacy Policy',
    body: 'HACKYSY collects only the student profile details you voluntarily provide (name, college, B.Tech branch, year, city/state, and optional GitHub/LinkedIn links) to personalize hackathon recommendations and nearby discovery. Passwords are hashed using bcrypt, JWT tokens are never shared with third parties, and official event registrations occur directly on verified organizer platforms.',
  },
  terms: {
    title: 'Terms & Conditions',
    body: 'HACKYSY aggregates verified hackathon announcements from Unstop, Devfolio, Devpost, HackerEarth, and verified organizer submissions. Always verify final event rules, prize payouts, and eligibility on the official organizer registration page before submitting.',
  },
  contact: {
    title: 'Contact HACKYSY',
    body: 'Have a college hackathon to verify or need assistance? Reach out to our B.Tech verification team at admin@hacksphere.in or use the Admin Console to submit verified events with original source URLs.',
  },
};

export default function Footer() {
  const [infoModal, setInfoModal] = useState(null);

  useEffect(() => {
    if (!infoModal) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setInfoModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [infoModal]);

  return (
    <footer id="about" className="mt-auto w-full border-t border-[#293047] bg-[#111827] text-[#94A3B8]">
      <div className="w-full px-4 py-12 sm:px-6 lg:px-10">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <HackysyLogo size="sm" />
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#94A3B8]">
              Built exclusively for B.Tech Computer Science, IT, AI/ML, Data Science, and Cyber Security students.
              Discover verified hackathons, compare real prize pools, find nearby events, and register directly via
              official organizer links.
            </p>
            <div className="mt-4 flex items-center gap-3">
              <a
                href="https://github.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#293047] bg-[#171E30] text-[#94A3B8] transition hover:border-[#7049F5] hover:text-[#F8FAFC]"
              >
                <Github className="h-4 w-4" />
              </a>
              <a
                href="https://devfolio.co"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Devfolio"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#293047] bg-[#171E30] text-[#94A3B8] transition hover:border-[#398BFF] hover:text-[#F8FAFC]"
              >
                <Globe className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => setInfoModal('contact')}
                aria-label="Contact Email"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#293047] bg-[#171E30] text-[#94A3B8] transition hover:border-[#7049F5] hover:text-[#F8FAFC]"
              >
                <Mail className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">Platform</h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <Link to="/dashboard" className="transition hover:text-[#F8FAFC]">
                  Student Dashboard
                </Link>
              </li>
              <li>
                <Link to="/saved" className="transition hover:text-[#F8FAFC]">
                  Saved Hackathons
                </Link>
              </li>
              <li>
                <Link to="/admin" className="inline-flex items-center gap-1.5 text-purple-300 transition hover:text-white">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Submit a Hackathon (Admin)
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">Legal &amp; Support</h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => setInfoModal('contact')} className="transition hover:text-[#F8FAFC]">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setInfoModal('privacy')} className="transition hover:text-[#F8FAFC]">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => setInfoModal('terms')} className="transition hover:text-[#F8FAFC]">
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#293047] pt-6 text-xs text-[#94A3B8] sm:flex-row">
          <p>HACKYSY · Dedicated Hackathon Discovery for B.Tech CS Engineers</p>
          <p>Verified live feeds from Unstop, Devfolio, Devpost &amp; HackerEarth.</p>
        </div>
      </div>

      {infoModal && MODAL_CONTENT[infoModal] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="footer-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInfoModal(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#293047] bg-[#171E30] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#293047] pb-3">
              <h3 id="footer-modal-title" className="text-base font-bold text-[#F8FAFC]">
                {MODAL_CONTENT[infoModal].title}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setInfoModal(null)}
                className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#202A40] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#94A3B8]">{MODAL_CONTENT[infoModal].body}</p>
          </div>
        </div>
      )}
    </footer>
  );
}
