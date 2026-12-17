import React from 'react';

/**
 * Reusable geometric network-node H symbol for HACKYSY.
 */
export function HackysySymbol({ className = 'h-9 w-9', variant = 'badge' }) {
  if (variant === 'mark') {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        {/* Symmetrical left & right structural pillars */}
        <path
          d="M8 6.5V25.5M24 6.5V25.5"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Angular network bridge & crossbar */}
        <path
          d="M8 16H24M8 16L16 10.5L24 16"
          stroke="#6366F1"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Interconnected network nodes */}
        <circle cx="8" cy="6.5" r="2.2" fill="currentColor" />
        <circle cx="8" cy="25.5" r="2.2" fill="currentColor" />
        <circle cx="24" cy="6.5" r="2.2" fill="currentColor" />
        <circle cx="24" cy="25.5" r="2.2" fill="currentColor" />
        <circle cx="8" cy="16" r="2.2" fill="#818CF8" />
        <circle cx="24" cy="16" r="2.2" fill="#818CF8" />
        <circle cx="16" cy="10.5" r="2.3" fill="#6366F1" />
        <circle cx="16" cy="16" r="2.1" fill="#818CF8" />
      </svg>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-[#6366F1]/40 bg-[#0C101C] text-white ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-[72%] w-[72%]">
        <path
          d="M8 6.5V25.5M24 6.5V25.5"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M8 16H24M8 16L16 10.5L24 16"
          stroke="#6366F1"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8" cy="6.5" r="2.2" fill="#FFFFFF" />
        <circle cx="8" cy="25.5" r="2.2" fill="#FFFFFF" />
        <circle cx="24" cy="6.5" r="2.2" fill="#FFFFFF" />
        <circle cx="24" cy="25.5" r="2.2" fill="#FFFFFF" />
        <circle cx="8" cy="16" r="2.2" fill="#818CF8" />
        <circle cx="24" cy="16" r="2.2" fill="#818CF8" />
        <circle cx="16" cy="10.5" r="2.3" fill="#6366F1" />
        <circle cx="16" cy="16" r="2.1" fill="#818CF8" />
      </svg>
    </span>
  );
}

/**
 * Primary horizontal HACKYSY logo: geometric network-H symbol + Space Grotesk wordmark.
 */
export default function HackysyLogo({ size = 'md', showWordmark = true, className = '' }) {
  const sizes = {
    sm: { box: 'h-8 w-8', text: 'text-lg' },
    md: { box: 'h-9 w-9', text: 'text-xl' },
    lg: { box: 'h-11 w-11', text: 'text-2xl' },
  };
  const s = sizes[size] || sizes.md;

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <HackysySymbol className={s.box} variant="badge" />
      {showWordmark && (
        <span
          style={{ fontFamily: "'Space Grotesk', 'Plus Jakarta Sans', Inter, sans-serif" }}
          className={`${s.text} font-bold uppercase tracking-[-0.04em] text-[#F8FAFC]`}
        >
          HACK<span className="text-[#6366F1]">YSY</span>
        </span>
      )}
    </span>
  );
}
