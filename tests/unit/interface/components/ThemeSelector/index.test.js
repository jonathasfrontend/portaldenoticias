import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/Progressbar', () => ({
  default: () => null,
}));

vi.mock('@tabnews/ui', () => ({
  ThemeProvider: ({ colorMode, children }) => (
    <div data-testid="primer" data-color-mode={colorMode}>
      {children}
    </div>
  ),
}));

import ThemeProvider from 'pages/interface/components/ThemeProvider';
import ThemeSelector, { ThemeSwitcher } from 'pages/interface/components/ThemeSelector';

function createLocalStorageMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: vi.fn((key) => (store.has(key) ? store.get(key) : null)),
    setItem: vi.fn((key, value) => {
      store.set(key, String(value));
    }),
    removeItem: vi.fn((key) => {
      store.delete(key);
    }),
    clear: vi.fn(() => {
      store.clear();
    }),
  };
}

function createMatchMediaMock(initialMatches = false) {
  const listeners = new Set();
  const mql = {
    matches: initialMatches,
    media: '(prefers-color-scheme: dark)',
    addEventListener: vi.fn((event, cb) => {
      if (event === 'change') listeners.add(cb);
    }),
    removeEventListener: vi.fn((event, cb) => {
      if (event === 'change') listeners.delete(cb);
    }),
    dispatchChange(nextMatches) {
      mql.matches = nextMatches;
      listeners.forEach((cb) => cb({ matches: nextMatches, media: mql.media }));
    },
  };
  return { matchMedia: vi.fn(() => mql), mql };
}

describe('ThemeSelector', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.documentElement.style.colorScheme = '';
    const mm = createMatchMediaMock(false);
    vi.stubGlobal('matchMedia', mm.matchMedia);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.className = '';
    document.documentElement.style.colorScheme = '';
  });

  it('renders 3 buttons with correct aria-pressed and updates on click', () => {
    const onSelect = vi.fn();
    vi.stubGlobal('localStorage', createLocalStorageMock());

    render(
      <ThemeProvider>
        <ThemeSelector onSelect={onSelect} />
      </ThemeProvider>,
    );

    const dark = screen.getByRole('button', { name: 'Tema escuro' });
    const auto = screen.getByRole('button', { name: 'Tema automático' });
    const light = screen.getByRole('button', { name: 'Tema claro' });

    expect(light.getAttribute('aria-pressed')).toBe('true');
    expect(dark.getAttribute('aria-pressed')).toBe('false');
    expect(auto.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(dark);

    expect(dark.getAttribute('aria-pressed')).toBe('true');
    expect(light.getAttribute('aria-pressed')).toBe('false');
    expect(auto.getAttribute('aria-pressed')).toBe('false');
    expect(onSelect).toHaveBeenCalledWith('dark');

    fireEvent.click(auto);
    expect(auto.getAttribute('aria-pressed')).toBe('true');
    expect(onSelect).toHaveBeenCalledWith('auto');
  });

  it('ThemeSwitcher toggles .dark and persists colorMode', () => {
    const localStorage = createLocalStorageMock();
    vi.stubGlobal('localStorage', localStorage);

    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>,
    );

    const button = screen.getByRole('button', { name: 'Alternar tema entre "claro" e "escuro"' });

    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(button);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.setItem).toHaveBeenCalledWith('colorMode', 'dark');

    fireEvent.click(button);

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.setItem).toHaveBeenCalledWith('colorMode', 'light');
  });
});
