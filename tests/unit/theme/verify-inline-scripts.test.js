import { describe, expect, it } from 'vitest';

import { extractCspScriptHash, extractInlineExecutableScripts } from 'infra/scripts/verify-inline-scripts.mjs';

describe('verify-inline-scripts', () => {
  it('extracts only executable inline scripts', () => {
    const html =
      '<script>a</script>' +
      '<script type="application/ld+json">{}</script>' +
      '<script type="application/json" id="__NEXT_DATA__">{}</script>' +
      '<script src="/x.js"></script>';

    expect(extractInlineExecutableScripts(html)).toStrictEqual(['a']);
  });

  it('accepts text/javascript with charset parameter', () => {
    const html = '<script type="text/javascript; charset=utf-8">ok</script>';
    expect(extractInlineExecutableScripts(html)).toStrictEqual(['ok']);
  });

  it('extracts first sha256 from script-src only', () => {
    const source = `
      const directives = {
        'style-src': ["'self'", "'sha256-styleHASH'"],
        'script-src': [
          "'self'",
          "'sha256-firstHASH='",
          "'sha256-secondHASH='",
        ],
      };
    `;

    expect(extractCspScriptHash(source)).toBe('sha256-firstHASH=');
  });
});
