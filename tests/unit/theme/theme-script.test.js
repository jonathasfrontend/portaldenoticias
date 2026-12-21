import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

import { THEME_INLINE_SCRIPT } from 'pages/interface/theme-script.js';

function createSandbox({ storedColorMode, matchMediaDark = false, throwOnGetItem = false } = {}) {
  const classes = new Set();
  const classList = {
    add: (name) => classes.add(name),
    remove: (name) => classes.delete(name),
    contains: (name) => classes.has(name),
  };
  const style = {};
  const localStorage = {
    getItem: (key) => {
      if (throwOnGetItem) throw new Error('storage blocked');
      if (key === 'colorMode') return storedColorMode ?? null;
      return null;
    },
  };
  const window = {
    matchMedia: (query) => ({
      matches: query === '(prefers-color-scheme: dark)' ? matchMediaDark : false,
      media: query,
    }),
  };
  const document = { documentElement: { classList, style } };

  return { classes, style, localStorage, window, document };
}

function runScript(options) {
  const sandbox = createSandbox(options);
  vm.runInNewContext(THEME_INLINE_SCRIPT, sandbox);
  return sandbox;
}

describe('THEME_INLINE_SCRIPT', () => {
  it('has exact byte size and no forbidden chars', () => {
    expect(Buffer.byteLength(THEME_INLINE_SCRIPT)).toBe(331);
    expect(THEME_INLINE_SCRIPT).not.toMatch(/[<>&]/);
  });

  it('(a) absent key + matchMedia dark => light (no .dark, colorScheme light)', () => {
    const { classes, style } = runScript({ storedColorMode: undefined, matchMediaDark: true });
    expect(classes.has('dark')).toBe(false);
    expect(style.colorScheme).toBe('light');
  });

  it('(b) dark and night => .dark + colorScheme dark', () => {
    for (const storedColorMode of ['dark', 'night']) {
      const { classes, style } = runScript({ storedColorMode, matchMediaDark: false });
      expect(classes.has('dark')).toBe(true);
      expect(style.colorScheme).toBe('dark');
    }
  });

  it('(c) day, light, outro => light', () => {
    for (const storedColorMode of ['day', 'light', 'outro']) {
      const { classes, style } = runScript({ storedColorMode, matchMediaDark: true });
      expect(classes.has('dark')).toBe(false);
      expect(style.colorScheme).toBe('light');
    }
  });

  it('(d) auto + matchMedia dark => dark', () => {
    const { classes, style } = runScript({ storedColorMode: 'auto', matchMediaDark: true });
    expect(classes.has('dark')).toBe(true);
    expect(style.colorScheme).toBe('dark');
  });

  it('(e) auto + matchMedia light => light', () => {
    const { classes, style } = runScript({ storedColorMode: 'auto', matchMediaDark: false });
    expect(classes.has('dark')).toBe(false);
    expect(style.colorScheme).toBe('light');
  });

  it('(f) localStorage.getItem throwing => does not throw', () => {
    expect(() => runScript({ throwOnGetItem: true })).not.toThrow();
  });
});
