import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'hacksphere_theme';
const LIGHT_TEMPLATE_KEY = 'hacksphere_light_template';
export const DEFAULT_LIGHT_TEMPLATE = 'minimal';

export const LIGHT_TEMPLATES = [
  {
    id: 'aurora',
    name: 'Aurora Light',
    description: 'Soft white background with subtle blue, purple, and cyan gradient glows.',
  },
  {
    id: 'glassmorphism',
    name: 'Glassmorphism',
    description: 'Very light blue/white gradient with frosted glass cards and soft borders.',
  },
  {
    id: 'mesh',
    name: 'Mesh Gradient',
    description: 'White background with pastel blue, lavender, and pink mesh gradients.',
  },
  {
    id: 'minimal',
    name: 'Minimal Clean',
    description: 'Pure white and light-gray background with clean cards and subtle borders.',
  },
  {
    id: 'animated',
    name: 'Soft Animated',
    description: 'Light gradient with slowly moving blurred gradient orbs and subtle particles.',
  },
  {
    id: 'geometric',
    name: 'Geometric Tech',
    description: 'White background with subtle grid patterns, circles, and blue/purple accents.',
  },
];

const ThemeContext = createContext(null);

function getInitialTheme() {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function getInitialLightTemplate() {
  if (typeof window === 'undefined') return DEFAULT_LIGHT_TEMPLATE;
  try {
    const saved = localStorage.getItem(LIGHT_TEMPLATE_KEY);
    if (LIGHT_TEMPLATES.some((t) => t.id === saved)) return saved;
    return DEFAULT_LIGHT_TEMPLATE;
  } catch {
    return DEFAULT_LIGHT_TEMPLATE;
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);
  const [lightTemplate, setLightTemplateState] = useState(getInitialLightTemplate);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    root.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-light-template', lightTemplate);
    try {
      localStorage.setItem(LIGHT_TEMPLATE_KEY, lightTemplate);
    } catch {
      // ignore storage errors
    }
  }, [lightTemplate]);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setTheme = useCallback((next) => {
    if (next === 'light' || next === 'dark') setThemeState(next);
  }, []);

  const setLightTemplate = useCallback((next) => {
    if (LIGHT_TEMPLATES.some((t) => t.id === next)) setLightTemplateState(next);
  }, []);

  const resetLightTemplate = useCallback(() => {
    setLightTemplateState(DEFAULT_LIGHT_TEMPLATE);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        toggleTheme,
        setTheme,
        lightTemplate,
        setLightTemplate,
        resetLightTemplate,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: 'dark',
      isDark: true,
      toggleTheme: () => {},
      setTheme: () => {},
      lightTemplate: DEFAULT_LIGHT_TEMPLATE,
      setLightTemplate: () => {},
      resetLightTemplate: () => {},
    };
  }
  return ctx;
}
