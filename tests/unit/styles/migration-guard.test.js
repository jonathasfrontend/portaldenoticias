import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../../..');
const manifestPath = path.join(import.meta.dirname, 'migration-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

describe('migration guard (F1 shell)', () => {
  it('manifest lista os arquivos migrados das tasks 3-8', () => {
    expect(manifest).toStrictEqual([
      'pages/interface/components/ThemeProvider/index.js',
      'pages/interface/components/ThemeSelector/index.js',
      'pages/interface/components/TabNewsUI/icons/index.js',
      'pages/interface/components/Link/index.js',
      'pages/interface/components/GoToTopButton/index.js',
      'pages/interface/components/DefaultLayout/index.js',
      'pages/interface/components/Header/index.js',
      'pages/interface/components/SearchBox/index.js',
      'pages/interface/components/SectionNav/index.js',
      'pages/interface/components/BreakingBar/index.js',
      'pages/interface/components/Footer/index.js',
      'pages/interface/components/NewsletterForm/index.js',
      'pages/interface/components/ConsentBanner/index.js',
      'pages/interface/components/Progressbar/index.js',
      'pages/interface/components/ButtonWithLoader/index.js',
      'pages/interface/components/Markdown/index.js',
      'pages/interface/components/Markdown/plugins/anchor-headers.js',
      'pages/interface/components/Markdown/plugins/copy-code-to-clipboard.js',
      'pages/interface/components/Markdown/plugins/external-links.js',
      'pages/interface/components/Markdown/plugins/remove-duplicate-clobber-prefix.js',
      'pages/interface/components/Markdown/editor-styles.js',
      'pages/interface/components/HeroCard/index.js',
      'pages/interface/components/ContentList/index.js',
      'pages/interface/components/AdBanner/index.js',
      'pages/interface/components/EmptyState/index.js',
      'pages/interface/components/Pagination/index.js',
      'pages/interface/components/SkeletonLoader/index.js',
      'pages/index.public.js',
      'pages/pagina/[page]/index.public.js',
    ]);
  });

  it.each(manifest)('%s não contém @primer/react nem prop sx=', (relativePath) => {
    const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
    expect(source).not.toMatch(/@primer\/react/);
    expect(source).not.toMatch(/\bsx\s*=/);
  });
});
