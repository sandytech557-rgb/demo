import React from 'react';
import { Check, Palette, RotateCcw, Sun } from 'lucide-react';
import { DEFAULT_LIGHT_TEMPLATE, LIGHT_TEMPLATES, useTheme } from '../context/ThemeContext';
import { useSound } from '../context/SoundContext';

const PREVIEW_STYLES = {
  aurora: {
    backgroundColor: '#F8FAFC',
    backgroundImage:
      'radial-gradient(ellipse 80% 60% at 20% 10%, rgba(57,139,255,0.28), transparent 60%), radial-gradient(ellipse 70% 60% at 85% 20%, rgba(112,73,245,0.24), transparent 60%), radial-gradient(ellipse 60% 50% at 50% 95%, rgba(6,182,212,0.2), transparent 60%)',
  },
  glassmorphism: {
    backgroundColor: '#EFF6FF',
    backgroundImage: 'linear-gradient(135deg, #F8FAFC 0%, #DBEAFE 50%, #EDE9FE 100%)',
  },
  mesh: {
    backgroundColor: '#FFFFFF',
    backgroundImage:
      'radial-gradient(at 15% 20%, rgba(147,197,253,0.45) 0px, transparent 55%), radial-gradient(at 85% 15%, rgba(196,181,253,0.45) 0px, transparent 55%), radial-gradient(at 80% 85%, rgba(244,114,182,0.32) 0px, transparent 55%)',
  },
  minimal: {
    backgroundColor: '#F8FAFC',
    backgroundImage: 'none',
  },
  animated: {
    backgroundColor: '#F8FAFC',
    backgroundImage:
      'radial-gradient(circle at 25% 25%, rgba(112,73,245,0.26), transparent 65%), radial-gradient(circle at 75% 75%, rgba(57,139,255,0.26), transparent 65%)',
  },
  geometric: {
    backgroundColor: '#FFFFFF',
    backgroundImage:
      'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
    backgroundSize: '14px 14px',
  },
};

export default function LightBackgroundSelector() {
  const { isDark, setTheme, lightTemplate, setLightTemplate, resetLightTemplate } = useTheme();
  const { playSound } = useSound();

  const handleSelect = (id) => {
    playSound?.('toggle');
    if (isDark) setTheme('light');
    setLightTemplate(id);
  };

  const handleReset = () => {
    playSound?.('toggle');
    resetLightTemplate();
  };

  return (
    <div className="bg-[#171E30] border border-[#293047] rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#7049F5]" />
            Light Mode Background Templates
          </h3>
          <p className="text-xs text-[#94A3B8] mt-1">
            Choose a light mode background style. Selecting a template switches to Light Mode if Dark Mode is active.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isDark && (
            <button
              type="button"
              onClick={() => {
                playSound?.('toggle');
                setTheme('light');
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#7049F5]/15 text-[#A78BFA] border border-[#7049F5]/30 hover:bg-[#7049F5]/25 transition flex items-center gap-1.5"
            >
              <Sun className="w-3.5 h-3.5" />
              Preview Light Mode
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            disabled={lightTemplate === DEFAULT_LIGHT_TEMPLATE}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#111827] text-[#94A3B8] border border-[#293047] hover:text-[#F8FAFC] hover:border-[#7049F5]/40 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {LIGHT_TEMPLATES.map((tpl) => {
          const selected = lightTemplate === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleSelect(tpl.id)}
              aria-pressed={selected}
              data-template-id={tpl.id}
              className={`group text-left rounded-xl border p-3 transition-all ${
                selected
                  ? 'border-[#7049F5] ring-2 ring-[#7049F5]/25 bg-[#202A40]'
                  : 'border-[#293047] bg-[#111827] hover:border-[#7049F5]/50'
              }`}
            >
              <div
                className="h-20 w-full rounded-lg border border-slate-200/80 mb-3 relative overflow-hidden flex items-center justify-center"
                style={PREVIEW_STYLES[tpl.id]}
              >
                <div className="w-2/3 h-8 rounded-md bg-white/80 border border-slate-200/80 shadow-sm flex items-center px-2 gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#7049F5]" />
                  <span className="h-1.5 w-12 rounded bg-slate-300" />
                </div>
                {selected && (
                  <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#7049F5] text-white flex items-center justify-center shadow">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#F8FAFC]">{tpl.name}</span>
                {selected && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                    Active
                  </span>
                )}
              </div>
              <p className="text-xs text-[#94A3B8] mt-1 line-clamp-2">{tpl.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
