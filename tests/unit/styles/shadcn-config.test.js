import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const UI_DIR = path.join(ROOT, 'pages/interface/components/ui');

const UI_COMPONENTS = [
  'alert',
  'alert-dialog',
  'avatar',
  'badge',
  'breadcrumb',
  'button',
  'card',
  'checkbox',
  'dialog',
  'dropdown-menu',
  'input',
  'label',
  'popover',
  'select',
  'separator',
  'sheet',
  'skeleton',
  'table',
  'tabs',
  'textarea',
  'tooltip',
];

function readRepoFile(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

describe('components.json (shadcn/ui em JS)', () => {
  it('configura shadcn new-york em JS, sem RSC, com os aliases do projeto', () => {
    const config = JSON.parse(readRepoFile('components.json'));

    expect(config).toMatchObject({
      style: 'new-york',
      rsc: false,
      tsx: false,
      tailwind: {
        config: '',
        css: 'pages/interface/styles/globals.css',
        baseColor: 'neutral',
        cssVariables: true,
      },
      iconLibrary: 'lucide',
      aliases: {
        components: '@/',
        utils: '@/lib/utils',
        ui: '@/ui',
        lib: '@/lib',
        hooks: '@/hooks',
      },
    });
  });

  it('tem exatamente as 21 primitivas em .jsx na pasta ui', () => {
    expect(fs.existsSync(UI_DIR)).toBe(true);

    const jsxFiles = fs
      .readdirSync(UI_DIR)
      .filter((entry) => entry.endsWith('.jsx'))
      .map((entry) => entry.replace(/\.jsx$/, ''))
      .sort();

    expect(jsxFiles).toStrictEqual(UI_COMPONENTS);
  });

  it('não deixa arquivos .tsx ou .ts na pasta ui', () => {
    const tsFiles = fs.readdirSync(UI_DIR).filter((entry) => /\.tsx?$/.test(entry));

    expect(tsFiles).toStrictEqual([]);
  });

  it('cada primitiva importa cn de @/lib/utils e não usa aliases errados', () => {
    expect(fs.existsSync(UI_DIR)).toBe(true);

    for (const name of UI_COMPONENTS) {
      const file = path.join(UI_DIR, `${name}.jsx`);
      expect(fs.existsSync(file), `falta ui/${name}.jsx`).toBe(true);

      const source = fs.readFileSync(file, 'utf8');
      expect(source, `${name}.jsx sem import de @/lib/utils`).toMatch(/from ['"]@\/lib\/utils['"]/);
      expect(source, `${name}.jsx importando de @/components`).not.toMatch(/from ['"]@\/components\//);
    }
  });

  it('todas as dependências importadas pelas primitivas estão declaradas no package.json', () => {
    const pkg = JSON.parse(readRepoFile('package.json'));
    const declared = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);

    for (const name of UI_COMPONENTS) {
      const source = readRepoFile(`pages/interface/components/ui/${name}.jsx`);
      const imports = [...source.matchAll(/from ['"]([^'"]+)['"]/g)].map((match) => match[1]);

      for (const specifier of imports) {
        if (specifier.startsWith('.') || specifier.startsWith('@/') || specifier.startsWith('node:')) {
          continue;
        }

        const packageName = specifier.startsWith('@')
          ? specifier.split('/').slice(0, 2).join('/')
          : specifier.split('/')[0];

        expect(declared.has(packageName), `${name}.jsx importa ${packageName} sem declarar no package.json`).toBe(true);
      }
    }
  });
});

describe('Tailwind v4 CSS-first preservado após gerar shadcn', () => {
  it('não cria tailwind.config.* na raiz', () => {
    const configs = fs.readdirSync(ROOT).filter((entry) => entry.startsWith('tailwind.config.'));

    expect(configs).toStrictEqual([]);
  });

  it('globals.css continua sem import nu do Tailwind e mantém theme/utilities/tw-animate-css', () => {
    const css = readRepoFile('pages/interface/styles/globals.css');

    expect(css).not.toMatch(/@import\s+["']tailwindcss["']/);
    expect(css).not.toMatch(/preflight/);
    expect(css).toMatch(/@import\s+['"]tailwindcss\/theme\.css['"]\s+layer\(theme\);/);
    expect(css).toMatch(/@import\s+['"]tailwindcss\/utilities\.css['"]\s+layer\(utilities\);/);
    expect(css).toMatch(/@import\s+['"]tw-animate-css['"];/);
  });
});
