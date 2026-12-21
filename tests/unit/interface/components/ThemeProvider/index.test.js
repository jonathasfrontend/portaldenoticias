import { act, render, screen } from '@testing-library/react';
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

import ThemeProvider, { useTheme } from 'pages/interface/components/ThemeProvider';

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
    _store: store,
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
    listenerCount() {
      return listeners.size;
    },
  };
  const matchMedia = vi.fn(() => mql);
  return { matchMedia, mql };
}

function ContextProbe({ onValue }) {
  const value = useTheme();
  onValue(value);
  return <div data-testid="probe" data-color-mode={value.colorMode} data-resolved={value.resolvedColorMode} />;
}

function renderWithProvider({ onValue = () => {} } = {}) {
  return render(
    <ThemeProvider>
      <ContextProbe onValue={onValue} />
    </ThemeProvider>,
  );
}

describe('ThemeProvider', () => {
  let matchMediaMock;

  beforeEach(() => {
    document.documentElement.className = '';
    document.documentElement.style.colorScheme = '';
    matchMediaMock = createMatchMediaMock(false);
    vi.stubGlobal('matchMedia', matchMediaMock.matchMedia);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.className = '';
    document.documentElement.style.colorScheme = '';
  });

  it('no key => resolved light, html without .dark, primer gets day', () => {
    vi.stubGlobal('localStorage', createLocalStorageMock());
    let ctx;
    renderWithProvider({ onValue: (v) => (ctx = v) });

    expect(ctx.resolvedColorMode).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(screen.getByTestId('primer').getAttribute('data-color-mode')).toBe('day');
  });

  it('night key => dark + primer night', () => {
    vi.stubGlobal('localStorage', createLocalStorageMock({ colorMode: 'night' }));
    let ctx;
    renderWithProvider({ onValue: (v) => (ctx = v) });

    expect(ctx.colorMode).toBe('dark');
    expect(ctx.resolvedColorMode).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(screen.getByTestId('primer').getAttribute('data-color-mode')).toBe('night');
  });

  it('setColorMode(auto) persists auto and follows matchMedia dark', () => {
    matchMediaMock = createMatchMediaMock(true);
    vi.stubGlobal('matchMedia', matchMediaMock.matchMedia);
    const localStorage = createLocalStorageMock();
    vi.stubGlobal('localStorage', localStorage);
    let ctx;
    renderWithProvider({ onValue: (v) => (ctx = v) });

    act(() => {
      ctx.setColorMode('auto');
    });

    expect(localStorage.setItem).toHaveBeenCalledWith('colorMode', 'auto');
    expect(ctx.colorMode).toBe('auto');
    expect(ctx.resolvedColorMode).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByTestId('primer').getAttribute('data-color-mode')).toBe('night');
  });

  it('dispatching change alternates .dark in auto mode', () => {
    matchMediaMock = createMatchMediaMock(true);
    vi.stubGlobal('matchMedia', matchMediaMock.matchMedia);
    vi.stubGlobal('localStorage', createLocalStorageMock({ colorMode: 'auto' }));
    renderWithProvider();

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    act(() => {
      matchMediaMock.mql.dispatchChange(false);
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');

    act(() => {
      matchMediaMock.mql.dispatchChange(true);
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('unmount removes listener', () => {
    matchMediaMock = createMatchMediaMock(false);
    vi.stubGlobal('matchMedia', matchMediaMock.matchMedia);
    vi.stubGlobal('localStorage', createLocalStorageMock({ colorMode: 'auto' }));
    const { unmount } = renderWithProvider();

    expect(matchMediaMock.mql.listenerCount()).toBe(1);
    unmount();
    expect(matchMediaMock.mql.listenerCount()).toBe(0);
  });

  it('localStorage throwing does not break', () => {
    const broken = {
      getItem: vi.fn(() => {
        throw new Error('blocked');
      }),
      setItem: vi.fn(() => {
        throw new Error('blocked');
      }),
    };
    vi.stubGlobal('localStorage', broken);

    let ctx;
    expect(() => {
      renderWithProvider({ onValue: (v) => (ctx = v) });
    }).not.toThrow();

    expect(ctx.resolvedColorMode).toBe('light');
    expect(() => {
      act(() => {
        ctx.setColorMode('dark');
      });
    }).not.toThrow();
    expect(ctx.resolvedColorMode).toBe('dark');
  });

  it('theme.colors.canvas.default changes between light/dark', () => {
    vi.stubGlobal('localStorage', createLocalStorageMock());
    let ctx;
    renderWithProvider({ onValue: (v) => (ctx = v) });

    expect(ctx.theme.colors.canvas.default).toBe('#fdfcfa');

    act(() => {
      ctx.setColorMode('dark');
    });

    expect(ctx.theme.colors.canvas.default).toBe('#130e0b');
  });

  it('resolvedColorScheme/colorScheme/resolvedColorMode are coherent', () => {
    vi.stubGlobal('localStorage', createLocalStorageMock({ colorMode: 'dark' }));
    let ctx;
    renderWithProvider({ onValue: (v) => (ctx = v) });

    expect(ctx.resolvedColorMode).toBe('dark');
    expect(ctx.resolvedColorScheme).toBe('dark');
    expect(ctx.colorScheme).toBe('dark');

    act(() => {
      ctx.setColorMode('light');
    });

    expect(ctx.resolvedColorMode).toBe('light');
    expect(ctx.resolvedColorScheme).toBe('light');
    expect(ctx.colorScheme).toBe('light');
  });
});
