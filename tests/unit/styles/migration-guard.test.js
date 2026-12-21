import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../../..');
const manifestPath = path.join(import.meta.dirname, 'migration-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const task38 = [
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
];

const task9 = [
  'pages/interface/components/Content/index.js',
  'pages/interface/components/RelatedContent/index.js',
  'pages/interface/components/VideoEmbed/index.js',
  'pages/interface/components/CorrectionBlock/index.js',
  'pages/interface/components/CorrectionForm/index.js',
  'pages/interface/components/LiveBlogFeed/index.js',
  'pages/interface/components/PaywallGate/index.js',
  'pages/interface/components/ContentTagsField/index.js',
  'pages/interface/components/CharacterCount/index.js',
  'pages/interface/components/Tooltip/index.js',
  'pages/interface/components/EditorialBadge/index.js',
  'pages/interface/components/PastTime/index.js',
  'pages/interface/components/ReadTime/index.js',
  'pages/interface/components/TabCoinCount/index.js',
  'pages/interface/components/TabCoinButtons/index.js',
  'pages/interface/components/TabCoinBalanceTooltip/index.js',
  'pages/interface/components/TabCashCount/index.js',
  'pages/interface/components/FollowButton/index.js',
  'pages/interface/components/PushSubscribe/index.js',
  'pages/interface/components/Turnstile/index.js',
  'pages/interface/components/Confetti/index.js',
  'pages/interface/components/UserHeader/index.js',
  'pages/interface/components/UserList/index.js',
  'pages/interface/components/RecentTabNav/index.js',
  'pages/interface/components/useConfirm/index.js',
  'pages/[username]/[slug]/index.public.js',
  'pages/[username]/index.public.js',
  'pages/[username]/conteudos/[page]/index.public.js',
  'pages/[username]/comentarios/[page]/index.public.js',
  'pages/[username]/classificados/[page]/index.public.js',
  'pages/perfil/index.public.js',
  'pages/perfil/confirmar-email/[token].public.js',
];

const task11 = [
  'pages/interface/components/Charts/index.js',
  'pages/interface/components/Graph/index.js',
  'pages/interface/components/SchedulePicker/index.js',
  'pages/interface/components/EditorialPanel/index.js',
  'pages/painel/index.public.js',
  'pages/painel/anuncios/index.public.js',
  'pages/painel/capa/index.public.js',
  'pages/painel/editorias/index.public.js',
  'pages/painel/metricas/index.public.js',
  'pages/publicar/index.public.js',
];

const task12 = [
  'pages/conta/seguranca/index.public.js',
  'pages/assinatura/index.public.js',
  'pages/moderacao/usuarios/[page]/index.public.js',
  'pages/newsletter/confirmar/index.public.js',
  'pages/newsletter/descadastrar/index.public.js',
];

describe('migration guard (F1 shell)', () => {
  it('manifest lista os arquivos migrados das tasks 3-12', () => {
    for (const f of [...task38, ...task9, ...task11, ...task12]) {
      expect(manifest).toContain(f);
    }
    expect(new Set(manifest).size).toBe(manifest.length);
  });

  it.each(manifest)('%s não contém @primer/react nem prop sx=', (relativePath) => {
    const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
    expect(source).not.toMatch(/@primer\/react/);
    expect(source).not.toMatch(/\bsx\s*=/);
  });
});
