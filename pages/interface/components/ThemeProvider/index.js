import { ThemeProvider as PrimerThemeProvider } from '@tabnews/ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import NextNProgress from '@/Progressbar';

const LIGHT_THEME = {
  colors: {
    canvas: { default: '#fdfcfa', subtle: '#f6f3ef' },
    fg: { default: '#15110d' },
    neutral: { emphasis: '#68625e' },
    switchTrack: { activeBg: '#d7371d' },
  },
};

const DARK_THEME = {
  colors: {
    canvas: { default: '#130e0b', subtle: '#28231f' },
    fg: { default: '#f4f1ed' },
    neutral: { emphasis: '#a9a49e' },
    switchTrack: { activeBg: '#f07456' },
  },
};

const ThemeContext = createContext(null);

function normalizeColorMode(value) {
  if (value === 'dark' || value === 'night') return 'dark';
  if (value === 'auto') return 'auto';
  return 'light';
}

function readStoredColorMode() {
  if (typeof window === 'undefined') return 'light';
  try {
    return normalizeColorMode(window.localStorage.getItem('colorMode'));
  } catch {
    return 'light';
  }
}

function getSystemPrefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveColorMode(colorMode, systemPrefersDark) {
  if (colorMode === 'auto') return systemPrefersDark ? 'dark' : 'light';
  return colorMode === 'dark' ? 'dark' : 'light';
}

function applyResolvedColorMode(resolvedColorMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (resolvedColorMode === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}

export function useThemeSafe() {
  const context = useContext(ThemeContext);
  return (
    context || {
      colorMode: 'light',
      resolvedColorMode: 'light',
      resolvedColorScheme: 'light',
      colorScheme: 'light',
      setColorMode: () => {},
      theme: LIGHT_THEME,
    }
  );
}

export default function ThemeProvider({ children, ...props }) {
  // SSR/light first render matches server; real mode is read on mount to avoid
  // hydration mismatch and to avoid removing the inline-script .dark before resolve.
  const [colorMode, setColorModeState] = useState('light');
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const resolvedColorMode = resolveColorMode(colorMode, systemPrefersDark);

  useEffect(() => {
    setColorModeState(readStoredColorMode());
    setSystemPrefersDark(getSystemPrefersDark());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    applyResolvedColorMode(resolvedColorMode);
  }, [resolvedColorMode, hydrated]);

  useEffect(() => {
    if (colorMode !== 'auto') return undefined;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event) => {
      setSystemPrefersDark(Boolean(event.matches));
    };

    setSystemPrefersDark(Boolean(mediaQuery.matches));

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleChange);
      return () => mediaQuery.removeListener(handleChange);
    }

    return undefined;
  }, [colorMode]);

  const setColorMode = useCallback((mode) => {
    const normalized = normalizeColorMode(mode);
    setColorModeState(normalized);
    try {
      window.localStorage.setItem('colorMode', normalized);
    } catch {
      // ignore storage failures
    }
  }, []);

  const value = useMemo(() => {
    const resolved = resolveColorMode(colorMode, systemPrefersDark);
    return {
      colorMode,
      resolvedColorMode: resolved,
      resolvedColorScheme: resolved,
      colorScheme: resolved,
      setColorMode,
      theme: resolved === 'dark' ? DARK_THEME : LIGHT_THEME,
    };
  }, [colorMode, systemPrefersDark, setColorMode]);

  return (
    <ThemeContext.Provider value={value}>
      <PrimerThemeProvider {...props} colorMode={resolvedColorMode === 'dark' ? 'night' : 'day'}>
        <NextNProgress options={{ showSpinner: false }} />
        {children}
      </PrimerThemeProvider>
    </ThemeContext.Provider>
  );
}
