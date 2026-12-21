import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const COLOR_TOKENS = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'primary-strong',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'destructive',
  'destructive-foreground',
  'border',
  'input',
  'ring',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'sidebar',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-accent',
  'sidebar-accent-foreground',
  'sidebar-border',
  'sidebar-ring',
];

const CONTRAST_PAIRS = [
  ['foreground', 'background', 4.5],
  ['muted-foreground', 'background', 4.5],
  ['muted-foreground', 'muted', 4.5],
  ['card-foreground', 'card', 4.5],
  ['primary-foreground', 'primary', 4.5],
  ['primary-strong', 'background', 4.5],
  ['destructive', 'background', 4.5],
  ['destructive-foreground', 'destructive', 4.5],
  ['input', 'background', 3],
  ['ring', 'background', 3],
];

const HUE_MIN = 20;
const HUE_MAX = 95;

function readGlobalsCss() {
  const cssPath = path.join(ROOT, 'pages/interface/styles/globals.css');
  return fs.readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseBlock(css, selectorPattern) {
  const match = css.match(new RegExp(`(?:^|\\n)\\s*${selectorPattern}\\s*\\{([^}]*)\\}`));

  if (!match) {
    throw new Error(`Bloco ${selectorPattern} não encontrado em globals.css`);
  }

  const tokens = {};

  for (const declaration of match[1].matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens[declaration[1]] = declaration[2].trim().replace(/\s+/g, ' ');
  }

  return tokens;
}

function parseOklch(value) {
  const match = /^oklch\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s*\)$/.exec(value.trim());

  if (!match) {
    throw new Error(`Valor oklch inválido: ${value}`);
  }

  return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]) };
}

function oklchToLinearRgb({ l, c, h }) {
  const hue = (h * Math.PI) / 180;
  const a = c * Math.cos(hue);
  const b = c * Math.sin(hue);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ ** 3;
  const m3 = m_ ** 3;
  const s3 = s_ ** 3;

  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ].map((channel) => Math.min(1, Math.max(0, channel)));
}

function relativeLuminance(oklch) {
  const [r, g, b] = oklchToLinearRgb(oklch);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(oklchA, oklchB) {
  const luminanceA = relativeLuminance(oklchA);
  const luminanceB = relativeLuminance(oklchB);
  const lighter = Math.max(luminanceA, luminanceB);
  const darker = Math.min(luminanceA, luminanceB);

  return (lighter + 0.05) / (darker + 0.05);
}

const SCOPES = [
  ['light (:root)', parseBlock(readGlobalsCss(), ':root')],
  ['dark (.dark)', parseBlock(readGlobalsCss(), '\\.dark')],
];

describe('tokens de tema (oklch light/dark)', () => {
  it.each(SCOPES)('%s declara todos os tokens de cor, charts e sidebar', (_label, tokens) => {
    for (const name of COLOR_TOKENS) {
      expect(tokens[name], `token --${name} ausente`).toBeDefined();
      expect(tokens[name], `--${name} deve ser oklch`).toMatch(/^oklch\(/);
    }
  });

  it.each(SCOPES)('%s mantém --radius: 0.625rem', (_label, tokens) => {
    expect(tokens.radius).toBe('0.625rem');
  });

  it.each(SCOPES)('%s atende contraste AA nos pares exigidos', (label, tokens) => {
    const parsed = Object.fromEntries(COLOR_TOKENS.map((name) => [name, parseOklch(tokens[name])]));

    for (const [foreground, background, minimum] of CONTRAST_PAIRS) {
      const ratio = contrastRatio(parsed[foreground], parsed[background]);

      expect(ratio, `${label}: ${foreground}/${background} = ${ratio.toFixed(2)} < ${minimum}`).toBeGreaterThanOrEqual(
        minimum,
      );
    }
  });

  it.each(SCOPES)('%s usa somente matizes quentes [20, 95] onde há chroma', (label, tokens) => {
    for (const name of COLOR_TOKENS) {
      const { c, h } = parseOklch(tokens[name]);

      if (c > 0) {
        expect(h, `${label}: --${name} hue ${h} fora de [${HUE_MIN}, ${HUE_MAX}]`).toBeGreaterThanOrEqual(HUE_MIN);
        expect(h, `${label}: --${name} hue ${h} fora de [${HUE_MIN}, ${HUE_MAX}]`).toBeLessThanOrEqual(HUE_MAX);
      }
    }
  });
});
