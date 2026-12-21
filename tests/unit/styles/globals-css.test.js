import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readRepoFile(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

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

describe('styles/globals.css (Tailwind v4 CSS-first)', () => {
  it('importa tailwindcss pleno (source none), tw-animate-css e diretivas', () => {
    const css = readRepoFile('pages/interface/styles/globals.css');

    expect(css).toMatch(/@import\s+["']tailwindcss["']\s+source\(none\);/);
    expect(css).toMatch(/@import\s+["']tw-animate-css["'];/);
    expect(css).toContain('@source "../..";');
    expect(css).toContain('@custom-variant dark (&:is(.dark *));');
  });

  it('nao usa imports separados theme.css/utilities.css e tem @layer base', () => {
    const css = readRepoFile('pages/interface/styles/globals.css');

    expect(css).not.toMatch(/tailwindcss\/theme\.css/);
    expect(css).not.toMatch(/tailwindcss\/utilities\.css/);
    expect(css).toContain('@layer base');
    expect(css).toMatch(/@apply\s+border-border\s+outline-ring\/50/);
    expect(css).toMatch(/@apply\s+bg-background\s+text-foreground\s+font-sans/);
  });

  it('define @theme inline com tokens de cor, fontes e raios', () => {
    const css = readRepoFile('pages/interface/styles/globals.css');
    const themeBlock = css.match(/@theme\s+inline\s*\{([\s\S]*?)\}/);

    expect(themeBlock).not.toBeNull();
    const theme = themeBlock[1];

    for (const token of COLOR_TOKENS) {
      expect(theme, `@theme inline sem --color-${token}`).toContain(`--color-${token}: var(--${token});`);
    }

    expect(theme).toContain('--font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;');
    expect(theme).toContain('--font-display: var(--font-newsreader), Georgia, serif;');

    expect(theme).toContain('--radius-sm: calc(var(--radius) - 4px);');
    expect(theme).toContain('--radius-md: calc(var(--radius) - 2px);');
    expect(theme).toContain('--radius-lg: var(--radius);');
    expect(theme).toContain('--radius-xl: calc(var(--radius) + 4px);');
    expect(theme).toContain('--radius-2xl: calc(var(--radius) + 8px);');
  });

  it('declara os temas :root e .dark', () => {
    const css = readRepoFile('pages/interface/styles/globals.css');

    expect(css).toMatch(/(^|\n)\s*:root\s*\{/);
    expect(css).toMatch(/(^|\n)\s*\.dark\s*\{/);
  });

  it('define estilos de prosa/markdown e bytemd usando tokens', () => {
    const css = readRepoFile('pages/interface/styles/globals.css');

    expect(css).toContain('.markdown-body');
    expect(css).toContain('.hljs');
    expect(css).toContain('.bytemd');
    expect(css).toContain('var(--primary-strong)');
  });

  it('nao mantem tailwind.config.* na raiz', () => {
    const configs = fs.readdirSync(ROOT).filter((entry) => entry.startsWith('tailwind.config.'));

    expect(configs).toStrictEqual([]);
  });

  it('postcss.config.mjs registra @tailwindcss/postcss', () => {
    const postcssConfig = readRepoFile('postcss.config.mjs');

    expect(postcssConfig).toContain('@tailwindcss/postcss');
    expect(postcssConfig).toMatch(/export\s+default\s*\{/);
  });
});
