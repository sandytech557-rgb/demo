import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Info, Loader2, X } from 'lucide-react';
import { getUrlHostname, isValidOfficialUrl } from '../utils/format';

export default function RegistrationConfirmModal({
  isOpen,
  hackathon,
  onClose,
  onConfirm,
  submitting = false,
  error = '',
  initialTeamName = '',
  initialNotes = '',
}) {
  const [teamName, setTeamName] = useState(initialTeamName || '');
  const [notes, setNotes] = useState(initialNotes || '');

  useEffect(() => {
    if (isOpen) {
      setTeamName(initialTeamName || '');
      setNotes(initialNotes || '');
    }
  }, [isOpen, initialTeamName, initialNotes]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen || !hackathon) return null;

  const validPortal = isValidOfficialUrl(hackathon.officialRegistrationUrl);
  const portalHost = getUrlHostname(hackathon.officialRegistrationUrl);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;
    onConfirm?.({
      confirmed: true,
      teamName: teamName.trim(),
      notes: notes.trim(),
      progressStage: 'registered',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-reg-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#293047] bg-[#171E30] p-6 text-[#F8FAFC] shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#398BFF]/40 bg-[#398BFF]/15 text-[#398BFF]">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <h2 id="confirm-reg-title" className="text-base font-extrabold text-[#F8FAFC]">
                Confirm Official Registration
              </h2>
              <p className="text-xs text-[#94A3B8]">{hackathon.organizerName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close confirmation dialog"
            className="rounded-lg border border-[#293047] bg-[#111827] p-1.5 text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#F8FAFC]">
          Have you successfully completed your registration for{' '}
          <strong className="text-[#398BFF]">{hackathon.title}</strong> on the official{' '}
          <strong>{portalHost}</strong> portal?
        </p>

        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#398BFF]/30 bg-[#398BFF]/10 px-3 py-2.5 text-xs leading-relaxed text-[#94A3B8]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#398BFF]" />
          <span>
            Confirming stores this as a <strong className="text-[#F8FAFC]">Self-Reported Registration</strong>. Entries
            are marked as <strong className="text-[#F8FAFC]">Verified Registration</strong> only when confirmed
            directly by the organizer.
          </span>
        </div>

        {validPortal && (
          <a
            href={hackathon.officialRegistrationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#398BFF] hover:underline"
          >
            Need to finish registering first? Open {portalHost}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor="confirm-reg-team" className="block text-xs font-semibold text-[#94A3B8]">
              Team Name (optional)
            </label>
            <input
              id="confirm-reg-team"
              type="text"
              maxLength={100}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g. ByteBuilders or Solo"
              className="mt-1 w-full rounded-xl border border-[#293047] bg-[#111827] px-3 py-2 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none focus:border-[#7049F5]"
            />
          </div>

          <div>
            <label htmlFor="confirm-reg-notes" className="block text-xs font-semibold text-[#94A3B8]">
              Confirmation Reference / Notes (optional)
            </label>
            <input
              id="confirm-reg-notes"
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Applied on Unstop, awaiting team review"
              className="mt-1 w-full rounded-xl border border-[#293047] bg-[#111827] px-3 py-2 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none focus:border-[#7049F5]"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-[#293047] bg-[#111827] px-4 py-2.5 text-xs font-semibold text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:opacity-50"
            >
              Not Yet
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="hs-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Yes, Mark as Registered
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
