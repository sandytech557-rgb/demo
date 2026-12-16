import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useSound } from './SoundContext';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const { playSound } = useSound();

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'success', { silent = false } = {}) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      if (!silent) {
        if (type === 'error') {
          playSound('error');
        } else if (type === 'info') {
          playSound('notification');
        }
      }
      setTimeout(() => removeToast(id), 3500);
    },
    [removeToast, playSound]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[70] flex max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-2xl animate-fade-up ${
              t.type === 'error'
                ? 'border-rose-500/40 bg-[#171E30] text-rose-200'
                : t.type === 'info'
                  ? 'border-[#398BFF]/40 bg-[#171E30] text-sky-200'
                  : 'border-[#22C55E]/40 bg-[#171E30] text-emerald-200'
            }`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : t.type === 'info' ? (
              <Info className="h-4 w-4 shrink-0 text-[#398BFF]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" />
            )}
            <span className="flex-1">{t.message}</span>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="rounded p-0.5 text-[#94A3B8] hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
