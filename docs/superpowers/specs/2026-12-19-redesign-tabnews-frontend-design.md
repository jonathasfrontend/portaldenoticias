# Redesign visual do TabNews com o design editorial do `tabnews_frontend` — Tailwind CSS v4 + shadcn/ui

- **Data:** 2026-12-19
- **Status:** aprovado pelo Jonathas em 2026-12-19; plano de implementação em `docs/superpowers/plans/2026-12-19-redesign-tabnews-frontend.md` (nenhum código escrito ainda)
- **Branch de trabalho:** branch nova a partir de `fase-2` (`e54af76`)
- **Protótipo de referência:** `D:\portifolios\tabnews_frontend` (Lovable/TanStack Start "TabNews")
- **Alvo:** `D:\portifolios\tabnews` (Next.js 15.5 Pages Router, React 18.3)

## 1. Intenção

Aplicar a linguagem visual do protótipo `tabnews_frontend` em **todas as páginas** do TabNews real — públicas (home, matéria, editoria, tag, autor/perfil, busca, recentes, auth, institucionais, erro) e internas (conta/segurança, assinatura, publicar/editor, painel editorial/capa/editorias/anúncios/métricas, moderação) — **preservando todas as funcionalidades existentes**.

O Jonathas escolheu a abordagem de re-skin no local (sem trocar stack, roteamento ou camada de dados), mas determinou que **toda a estilização seja construída com Tailwind CSS v4 + shadcn/ui**, aposentando o Primer/`@tabnews/ui` como camada visual.

Por que importa: o protótipo tem um visual editorial de jornal — papel quente, tinta quente, acento terracota, títulos em serif, cards `rounded-2xl`, botões pill, header sticky com editorias, plantão vermelho e sidebar de ranking. O valor do TabNews real está na funcionalidade (API, modelos, editorial, billing, TOTP, moderação, testes); o redesign troca só a pele, de forma incremental e reversível por fase.

## 2. O protótipo cobre pouco — e isso é insumo, não bloqueio

O protótipo tem **4 telas com dados reais** (home, matéria, editoria `/$slug`, tag `/$slug`) e **12 stubs** só com título e texto (busca, painel, editor, autor, auth, conta, contato, expediente, faq, privacidade, sobre, termos). Ele não tem painel, moderação, billing, TOTP, comentários reais, TabCoins, anúncios reais.

Consequência: a **linguagem** (tokens, tipografia, geometria, padrões de superfície) é a fonte da verdade e vem do protótipo; a **extrapolação** para as telas sem protótipo (painel, busca, conta, moderação, etc.) segue os mesmos tokens e padrões, documentados na §8 e §9. O protótipo usa Supabase/TanStack e dados mock; nada disso é portado.

## 3. Objetivos

1. Todas as telas renderizam a nova linguagem visual (sem tela "meio Primer, meio Tailwind" no estado final).
2. Zero perda de funcionalidade: dados, SWR keys, handlers, validações, mensagens de erro (`error_id`/`action`), auth/TOTP, paywall/Stripe, editorial, moderação, anúncios, analytics/consentimento, push, Turnstile, SEO/Head continuam iguais.
3. Estado final de estilo: **Tailwind v4 (tokens em CSS, sem `tailwind.config.js`) + shadcn/ui (componentes JS no repo) + lucide-react**. Nenhum CSS ou componente visual do Primer/`@tabnews/ui` renderizado.
4. Acessibilidade mantida ou melhorada: WCAG AA (contraste, foco visível, skip link, `aria-live` único do plantão — BUG-022), sem regressão de Lighthouse.
5. Migração incremental: cada fase deixa o app funcionando e os testes verdes.

## 4. Não-objetivos

- Não muda backend: `models/`, `infra/`, `pages/api/**`, `queries/`, `errors/`, migrations, workers, schema, payloads.
- Não troca stack: segue Next 15 Pages Router, React 18, SWR, `getStaticProps`/ISR, JS (com `checkJs: false`).
- Não muda URLs, contratos de API nem lógica de SEO/Head (só a apresentação).
- Não porta TanStack Router/Query, Supabase, Tailwind do protótipo como runtime — só a linguagem visual.
- Não cria funcionalidades novas (ex.: novos painéis, novos fluxos). O que existe continua existindo.
- Não reescreve o editor Markdown (bytemd) nem o Viewer — ver §13.

## 5. Anti-objetivos (definição de falha)

- Qualquer regressão funcional (auth, TOTP, paywall, editorial, moderação, busca, paginação, comentários).
- Sobrar CSS/componentes Primer no estado final, ou sobrar `sx`/styled-components em tela migrada.
- Tela do painel/moderação esquecida ou visualmente destoante.
- Regressão de Lighthouse mobile/desktop além da margem aceitável (baseline: home 81/99, matéria 78/98).
- Flash de tema (FOUC), violação de CSP, ou perda do script de tema sem flash.
- Quebrar os testes (unit/ui/integração) ou apagar cobertura para "passar".
- Perder detalhes de a11y já conquistados (skip link, aria-live único, foco em overlays, labels).

## 6. Restrições

- **Next 15.5 Pages Router** com `pageExtensions: ['public.js', 'workaround.js']` — arquivos `.js/.jsx` dentro de `pages/` não viram rotas, só os sufixados `.public.js`. Componentes podem viver em `pages/interface/components/` (convenção atual, alias `@/*` → `pages/interface/components/*`).
- **React 18.3.1**: shadcn/ui suporta React 18 (documentação oficial cobre downgrade 19→18); componentes Radix precisam ser compatíveis com React 18.
- **Código é JS** (`.js`, `checkJs: false`; TS existe só em devDeps e `tsconfig` tem include estreito). shadcn CLI gera JS com `"tsx": false`.
- **Tailwind v4 sem config JS**: `@import "tailwindcss"` + `@theme inline` em CSS; PostCSS via `@tailwindcss/postcss` (requer `postcss.config.mjs` próprio — o repo não tem). Funciona com Pages Router (pipeline PostCSS do Next).
- **CSP estática (ADR-7, `next.config.js`)**: `script-src` tem hash sha256 de **um** script inline executável por página pré-renderizada (`id="theme"`); `style-src` já permite `'unsafe-inline'` (Radix injeta CSS vars inline; Tailwind não), `font-src 'self' data:` (fontes self-hosted via `next/font` não exigem mudança de CSP). **Trocar o script de tema muda o hash** — precisa recomputar e atualizar `next.config.js` + comentário, e validar que o HTML pré-renderizado continua com 1 único script inline idêntico em todas as páginas.
- **Coexistência durante a migração**: Tailwind preflight (reset global) brigaria com o CSS/BaseStyles do Primer. Durante a transição importar só `tailwindcss/theme.css` + `tailwindcss/utilities.css` (sem preflight); ligar o preflight pleno só na fase de corte, quando o Primer sair. `@tabnews/ui/css` e `compiler.styledComponents` permanecem até esse corte.
- **Lint/format**: ESLint `--max-warnings 0` e Prettier em todo arquivo tocado antes de commit. Commits semânticos locais; push só com OK explícito; nunca commitar `.superpowers/**` ou `.env*`.
- **Ambiente**: nunca `next dev`; build/start/testes de integração com banco local e env do helper (sem tocar Neon/Upstash reais). `migration:run` proibido contra Neon.
- **Markdown**: correção do reconhecimento — `@tabnews/ui/markdown` **importa `@primer/react`** (`Box`, `useTheme`) e renderiza `EditorStyles` como `<style>` inline. Para o aceite "zero Primer emitido", o wrapper local `pages/interface/components/Markdown` passa a usar `@bytemd/react` direto + plugins locais (bytemd/editor **não** é reescrito; ver plano, Task 7). `@tabnews/forms` é lógica pura (hook + validadores), fica.

## 7. Abordagens consideradas

**A — Re-tematizar o sistema Primer existente.** Camada de tema em cima do `@tabnews/ui`/Primer com `sx`. Preserva tudo, mas cada widget Primer continuaria aparecendo e o Jonathas pediu explicitamente Tailwind v4 + shadcn como mecanismo. Descartada **como mecanismo**, mantida como filosofia (re-skin no local, incremental, preservando lógica).

**B — Híbrido Tailwind/shadcn ao lado do Primer.** Fidelidade rápida nas telas do protótipo, mas estado final com dois design systems (tokens duplicados, bundle maior, inconsistência). Rejeitada pelo Jonathas: quer _toda_ a estilização em Tailwind v4 + shadcn.

**C — Reescrever a camada de UI do zero trocando tudo de uma vez.** Consistência máxima, porém big-bang em ~116 arquivos de página e ~55 componentes, com alto risco de regressão e semanas sem entregar. Rejeitada.

**Escolhida: A + Tailwind v4/shadcn.** Mesma aplicação, mesma lógica e dados; a **camada de apresentação inteira** (os ~55 componentes locais de `pages/interface/components/` + os blocos visuais das páginas) é reescrita com Tailwind v4 + shadcn/ui, de forma incremental e com coexistência controlada (preflight desligado, Primer vivo até o corte final). A fachada `@/TabNewsUI` (usada por 83 arquivos) é mantida com os mesmos nomes de export durante a migração — a implementação por trás muda; no fim, a fachada é enxugada/removida.

**Escala:** projeto (doc completo). **Não** é "um projeto pequeno": ~56 rotas públicas + ~15 painéis internos, ~55 componentes locais, ~116 arquivos de página não-API; exige fases.

## 8. Linguagem visual do protótipo (fonte da verdade)

Fonte: `D:\portifolios\tabnews_frontend\src\styles.css`, `src\components\{SiteHeader,ArticleCard,Body,FollowButton}.tsx`, `src\routes\{index,materia/$slug,editoria/$slug,tag/$slug}.tsx`.

### 8.1 Tokens (light — copiados do protótipo)

- `--radius: 0.625rem` (sm/md/lg/xl/2xl/3xl/4xl derivados; cards usam `rounded-2xl`, imagens `rounded-xl`, botões/tags `rounded-full`)
- `--background: oklch(0.992 0.003 80)` (papel quente)
- `--foreground: oklch(0.18 0.01 60)` (tinta quente)
- `--card: oklch(1 0 0)`; `--card-foreground: oklch(0.129 0.042 264.695)`
- `--popover: oklch(1 0 0)`; `--popover-foreground: oklch(0.129 0.042 264.695)`
- `--primary: oklch(0.58 0.2 32)` (terracota); `--primary-foreground: oklch(0.99 0 0)`
- `--secondary: oklch(0.968 0.007 247.896)`; `--secondary-foreground: oklch(0.208 0.042 265.755)`
- `--muted: oklch(0.965 0.006 80)`; `--muted-foreground: oklch(0.5 0.01 60)`
- `--accent: oklch(0.968 0.007 247.896)`; `--accent-foreground: oklch(0.208 0.042 265.755)`
- `--destructive: oklch(0.577 0.245 27.325)`; `--destructive-foreground: oklch(0.984 0.003 247.858)`
- `--border: oklch(0.92 0.006 80)`; `--input: oklch(0.929 0.013 255.508)`; `--ring: oklch(0.704 0.04 256.788)`
- `--chart-1..5`, `--sidebar-*` (o app não tem sidebar fixa; mantemos os tokens por paridade do shadcn)
- Fontes: `--font-sans: "Inter", ui-sans-serif, system-ui, sans-serif`; `--font-display: "Newsreader", Georgia, serif`

Observação: alguns valores do protótipo são sobras do preset frio do shadcn (matizes 247–265 em `card-foreground`, `secondary`, `accent`, `input`, `ring`, `chart-*`, `sidebar-*`). **Normalizaremos para quentes** (matiz ~60–80) mantendo a identidade percebida — decisão nossa (§13). Os valores finais (oklch light/dark, `primary-strong`, charts, sidebar e raios) estão na tabela de Global Constraints do plano.

### 8.2 Dark (extrapolação nossa)

O `.dark` do protótipo é o slate padrão do shadcn — destoa do papel quente. Definimos um dark quente coerente (§13), a calibrar para contraste AA:

- `--background` ~ oklch(0.17 0.01 60); `--foreground` ~ oklch(0.96 0.006 80)
- `--card`/`--popover` ~ oklch(0.21 0.012 60); `--muted` ~ oklch(0.26 0.01 60); `--muted-foreground` ~ oklch(0.72 0.01 70)
- `--primary` ~ oklch(0.7 0.16 35) (terracota mais claro no escuro), com `--primary-foreground` escuro
- `--border` oklch(1 0 0 / 12%); `--input` oklch(1 0 0 / 16%); `--ring` terracota suave
- `--destructive` ~ oklch(0.62 0.19 25)

### 8.3 Tipografia e ritmo

- Eyebrow/tag (editoria, tipo, "PLANTÃO", "PUBLICIDADE"): `text-xs font-semibold uppercase tracking-wider text-primary` (variante `text-primary` calibrada para contraste AA em texto pequeno — ver §9.1).
- Manchete H1: `font-display text-4xl md:text-5xl leading-[1.1] tracking-tight text-foreground`.
- Card title: `font-display text-xl leading-snug`; row title: `font-display text-2xl leading-snug`; hover → `text-primary`.
- Subtítulo/standfirst: `text-lg`/`text-xl text-muted-foreground`.
- Meta (autor · tempo): `text-xs text-muted-foreground` com autor `font-medium text-foreground`.
- Corpo da matéria: `text-lg leading-relaxed text-foreground/90`, parágrafos `space-y-6`; H2 `font-display text-2xl pt-4`.
- Textos institucionais: `max-w-3xl` (ou `max-w-2xl`), H1 display 4xl/5xl, parágrafos `space-y-5 text-foreground/90`.

### 8.4 Geometria e superfícies

- Container: `max-w-6xl px-4 sm:px-6`; matéria em coluna `max-w-3xl`; sidebar `lg:grid-cols-[1fr_320px]`, sticky `lg:top-36`.
- Header: `sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md`, altura 16 (64px), marca `font-display text-2xl` ("Tab" + "News" em `text-primary`), busca em pill `bg-muted rounded-full` (desktop; ícone no mobile), ações à direita em pills (`Entrar` texto/borda; `Cadastrar` `bg-foreground text-background`), avatar redondo com iniciais.
- Nav de editorias: linha horizontal `overflow-x-auto gap-6 text-sm text-muted-foreground`, ativo `text-foreground font-medium`, abaixo do header, dentro do header sticky.
- Breaking bar (plantão): faixa `bg-primary text-primary-foreground`, ícone de sirene, "Plantão" uppercase, link truncado, botão fechar (pílula translúcida).
- Blocos de seção: cabeçalho `font-display text-2xl` + `border-b border-border` + link "Ver tudo →" `text-primary`.
- Cards: borda `border-border` + `rounded-2xl`; imagem `aspect-[4/3] rounded-xl overflow-hidden bg-muted` com `group-hover:scale-105` (500ms); card de notícia sem caixa (imagem + eyebrow + título + meta).
- Row de lista: grid `1fr auto`, texto à esquerda (eyebrow, título serif 2xl, subtítulo, meta), thumb `size-28 rounded-xl` à direita (`hidden sm:block`).
- Ranking "Em alta": bloco `bg-muted rounded-2xl p-6`, número `font-display text-3xl text-primary/40`, alternância em pill segmentada ("Relevantes"/"Recentes") com `bg-background rounded-full p-1`.
- Chips de tag: `rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground` (`#tag`), hover `text-foreground`.
- Newsletter: card `rounded-2xl border p-6`, input pill `bg-muted`, botão pill `bg-primary text-primary-foreground`.
- Anúncio: card `rounded-2xl border-dashed border-border p-5`, eyebrow "Publicidade" `text-[10px] uppercase tracking-wider text-muted-foreground`; no ContentList, card de anúncio a cada 5 itens (a regra existente do `ContentList` é preservada).
- Matéria: breadcrumb `text-sm text-muted-foreground`; bloco autor com avatar circular `size-10 bg-primary/10 text-primary` + data; imagem hero `aspect-[16/9] rounded-2xl` + legenda/crédito; caixa de correção/atualização `rounded-2xl bg-muted p-5` com ícone de alerta; "Ao vivo" com timeline `border-l pl-5` e bolinha pulsante; comentários com avatar `size-8 rounded-full bg-muted`.
- Footer: `mt-24 border-t border-border`, `py-10`, marca `font-display text-lg` + links institucionais `text-sm text-muted-foreground hover:text-foreground` + RSS.
- Cookie banner: `fixed inset-x-4 bottom-4 z-50 max-w-xl rounded-2xl border bg-background p-5 shadow-lg`, botões pill.
- Estados de erro/404/500/offline: `min-h` centralizado, H1 display grande, botão primário pill (padrão do `NotFoundComponent`/`ErrorComponent` do protótipo, traduzido).
- Foco visível: `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2` (e tokens de ring).

### 8.5 Mapa de layouts do protótipo → páginas reais

- **Home** (protótipo): lead 2-col (imagem + texto) → "Destaques" grid 3 → "Últimas" lista de rows → blocos por editoria → sidebar (Em alta + newsletter + anúncio).
  **Real** (`pages/index.public.js` recebe `heroContent`, `highlights`, `ranking`): `HeroCard` vira o lead (mesmos props); `highlights` (slots, com slots `ad_*` de anúncio) viram grid de cards 3-col (anúncio como card `AdBanner`); `ranking` vira a lista "Últimas" em rows; onde houver dados de editorias/ranking no payload atual, usar o bloco lateral "Em alta"/seções (o que não existir no payload **não** é inventado — decisão de dados fica restrita ao que a página já recebe; caso contrário o layout usa as seções disponíveis via props/API já existentes, sem novo endpoint). A newsletter do protótipo não é duplicada na sidebar: o `NewsletterForm` continua global no `DefaultLayout` (§9.4, decisão do Jonathas).
- **Matéria** (`pages/[username]/[slug]/index.public.js`): breadcrumb → eyebrow → H1 + subtítulo → bloco autor + data → ações (TabCoins, etc. já existentes) → imagem hero (se houver campos de imagem) → corpo (`Content`, inclui Markdown, correções, paywall, live blog, related, comentários, anúncio) → tags → relacionados → mais lidos se houver dados. Todos os blocos funcionais existentes permanecem com seus dados e handlers.
- **Editoria/Tag/Perfil/Busca/Recentes**: `PageTitle` (eyebrow + H1 + border-b) + lista de `ContentList` restilizada (rows) + paginação pill + estado vazio.
- **Institucionais e stubs** (sobre, faq, termos, privacidade, contato, expediente, ética, museu, status, newsletter, feed, 404/500/offline): layout `max-w-3xl` do protótipo com H1 display e prosa.
- **Auth/Conta/Assinatura/Painel/Moderação/Editor** (sem protótipo real): mesma paleta/tipografia/raios; formulários com `Label` + `Input`/`Textarea`/`Select`/`Checkbox` shadcn; erros com `Alert`; tabelas/listas em cards `rounded-2xl border`; gráficos herdam tokens (ver §9.6).

## 9. Design da solução

### 9.1 Fundação de estilos: Tailwind v4 CSS-first

- Deps: `tailwindcss`, `@tailwindcss/postcss` (dev), `tw-animate-css`, `clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react`; `postcss.config.mjs` com `@tailwindcss/postcss` (não há PostCSS hoje).
- Arquivo CSS único global (ex.: `pages/interface/styles/globals.css`, importado em `_app.public.js`): estrutura do `styles.css` do protótipo — `@import "tailwindcss" source(none)` (na fase de corte) ou `theme.css`+`utilities.css` (na coexistência), `@source` apontando para `pages/`, `@custom-variant dark (&:is(.dark *));`, `@theme inline {...}` com tokens, `:root { ... }` e `.dark { ... }`, `@layer base`.
- `tailwind.config.js/ts` **não** existe (v4 CSS-first).
- **Contraste**: `--primary` (0.58) em cima do papel 0.992 pode ficar abaixo de 4.5:1 para texto pequeno (eyebrows `text-xs`). Calibrar: criar token de texto seguro (p. ex. `--primary-strong` ~ oklch(0.5 0.19 32)) usado em texto pequeno/link, mantendo `--primary` para preenchimentos (botões, plantão). Verificação com axe + cálculo; alvo AA (4.5:1 normal, 3:1 grande/UI).
- **Fontes**: `next/font/google` (Inter 400/500/600; Newsreader 500/600 com `opsz`) expondo variáveis CSS `--font-inter`/`--font-newsreader`, ligadas aos tokens `--font-sans`/`--font-display`. Self-hosted no build (sem Google Fonts em runtime; CSP intacta). Se o ambiente de build não tiver rede, fallback: baixar woff2 uma vez e servir via `@font-face` local. `display: 'swap'`.

### 9.2 shadcn/ui

- `components.json` com `"tsx": false`, `"rsc": false`, `"tailwind": { "config": "", "css": "<globals.css>", "baseColor": "neutral", "cssVariables": true }`, `"iconLibrary": "lucide"`, aliases compatíveis com `@/*` → `pages/interface/components/*` (ex.: components `@/`, ui `@/ui`, utils `@/lib/utils`, lib `@/lib`, hooks `@/hooks`).
- Componentes gerados vivem em `pages/interface/components/ui/` (não viram rotas — `pageExtensions` filtra) e `lib/utils.js` com `cn()` (clsx + tailwind-merge). Código é nosso, versionado.
- Instalar **só o que for usado** (inventário abaixo é ponto de partida): button, input, textarea, label, select, checkbox, radio-group, switch, dropdown-menu, dialog, alert-dialog, sheet (drawer mobile), tooltip, popover, avatar, badge, card, separator, tabs, accordion, alert, progress, skeleton, table, breadcrumb, pagination, command (se o SearchBox pedir), sonner (só se substituir o padrão atual de avisos; caso contrário não), collapsible, toggle-group, scroll-area.
- Adicionar apenas se necessário na implementação; evitar JS extra onde CSS/Tailwind resolve (links/botões, listas, cards).
- Primitivas pinadas no plano (21): button, input, textarea, label, select, checkbox, dropdown-menu, dialog, alert-dialog, sheet, tooltip, popover, avatar, badge, card, separator, tabs, alert, skeleton, table, breadcrumb. `ThemeSelector` usa botões `aria-pressed` em `role="group"` (sem `toggle-group`/`radio-group`).

### 9.3 Mapa de primitivos Primer → componentes locais

A fachada `pages/interface/components/TabNewsUI/index.js` mantém os nomes de export (83 arquivos importam dela). Por trás, cada nome passa a apontar para implementação Tailwind/shadcn. Principais (frequência de uso no código não-API):

| Primer/`@tabnews/ui`                                                                              | Uso         | Substituto                                                                                                                 |
| ------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| `Box` (80)                                                                                        | layout      | divs/seções com utilitários Tailwind (sem recriar Box; nos componentes locais)                                             |
| `Heading` (51)                                                                                    | títulos     | `<h1..h4>` com classes `font-display`; variantes por nível                                                                 |
| `Text` (42)                                                                                       | textos      | `<p>/<span>` com classes semânticas                                                                                        |
| `Link` (33)                                                                                       | links       | `next/link` + classes (manter `HeaderLink`, `NavItem`, `TabNavLink` como wrappers estilizados)                             |
| `Flash` (26)                                                                                      | avisos      | `Alert` (variantes success/danger/warning/default), preservando `message`/`action`/`error_id` (BUG-015)                    |
| `Button`/`IconButton`/`ButtonWithLoader` (20/5/15)                                                | ações       | `Button` (variantes default/outline/ghost/destructive/link; estados de loading preservados)                                |
| `Viewer`/`Editor` (19/2)                                                                          | markdown    | wrapper local com `@bytemd/react` + plugins locais (bytemd não é reescrito; plano, Task 7); prosa/edição com nossos tokens |
| `FormControl`/`Label`/`TextInput`/`Textarea`/`Select`/`Checkbox` (14/7/13/2/2/3)                  | formulários | `Label` + `Input` + `Textarea` + `Select` + `Checkbox` (shadcn) com `aria-invalid`/`aria-describedby` preservados          |
| `Tooltip`/`TooltipV1`/`AnchoredOverlay`/`Overlay` (9/1/1/1)                                       | popovers    | `Tooltip`, `Popover`, `Dialog`/`Sheet`                                                                                     |
| `ActionMenu`/`ActionList` (2/2)                                                                   | menus       | `DropdownMenu` (Header, menus)                                                                                             |
| `TabNav`/`TabNavLink`/`NavList`/`NavItem`/`SegmentedControl` (3/2/2/1/2)                          | navegação   | `Tabs`/`ToggleGroup`/nav Tailwind                                                                                          |
| `Truncate`/`LabelGroup`/`CounterLabel`/`BranchName`                                               | detalhes    | utilitários Tailwind / `Badge`                                                                                             |
| `Pagination` (2)                                                                                  | paginação   | componente local restilizado (links)                                                                                       |
| `SkeletonLoader`/`Spinner` (2/2)                                                                  | loading     | `Skeleton` / `Loader` (animate-spin)                                                                                       |
| `useConfirm` (4)                                                                                  | confirmação | hook próprio sobre `AlertDialog` com a mesma API usada em Content, painel/capa, perfil, [username]                         |
| `useTheme`/`AutoThemeProvider`/`ThemeSelector`/`ThemeSwitcher`                                    | tema        | provider próprio (`.dark`), ver §9.7                                                                                       |
| `PrimerHeader`/`PrimerLink`                                                                       | re-exports  | remover (uso interno)                                                                                                      |
| `Turnstile`/`useSearchBox`/`NextNProgress`/`PastTime`/`ReadTime`/`TabCoin*`/`EditorialBadge`/etc. | locais      | reimplementar o visual com Tailwind mantendo lógica e exports atuais                                                       |

Demais componentes locais (lista completa em `pages/interface/components/`): `AdBanner`, `Analytics`, `BreakingBar`, `CharacterCount`, `Charts`, `Confetti`, `ConsentBanner`, `Content`, `ContentList`, `ContentTagsField`, `CorrectionBlock`, `CorrectionForm`, `DefaultLayout`, `EditorialPanel`, `EmptyState`, `FollowButton`, `Footer`, `Graph`, `Head` (sem estilo), `Header`, `HeroCard`, `LiveBlogFeed`, `NewsletterForm`, `PaywallGate`, `Progressbar`, `PushSubscribe`, `RecentTabNav`, `RelatedContent`, `SchedulePicker`, `SearchBox`, `SearchResults`, `SectionNav`, `TabCashCount`, `TabCoinBalanceTooltip`, `TabCoinButtons`, `TabCoinCount`, `UserHeader`, `UserList`, `VideoEmbed`, `ButtonWithLoader`, `ReadTime`, `PastTime`, `Tooltip`, `ThemeProvider`, `ThemeSelector`.

### 9.4 Shell global

- `DefaultLayout`: skip link ("Pular para o conteúdo", visível no foco — mantido), `<Header>` (sticky, blur, marca, busca, ações, nav de editorias), `<BreakingBar>` (abaixo do header, `bg-primary`), `<main id="conteudo" tabIndex={-1}>` com container variável conforme `containerWidth` (large → `max-w-6xl`; mapear demais variantes para larguras equivalentes), `<NewsletterForm />` **global entre o main e o footer, como hoje** (restilizado como card `rounded-2xl border`, decisão do Jonathas), `<Footer>`, `GoToTopButton` restilizado. `Head`/metadata intacto.
- `Header`: desktop e mobile (drawer/Sheet); preserva links condicionais atuais (loginUrl, painel, cadastro etc.), estado do usuário/logout, ThemeSelector/ThemeSwitcher (novo visual) e `useSearchBox` (trigger visual novo; overlay/popover do SearchBox reestilizado).
- `SectionNav`: editorias em linha horizontal scrollável (ativo em destaque), mesmos dados/fonte.
- `BreakingBar`: faixa terracota, sirene, "Plantão", link para a matéria, botão fechar; **única região `aria-live`** (BUG-022) preservada.
- `Footer`: marca, links institucionais, RSS.
- `ConsentBanner`: diálogo fixo inferior `rounded-2xl`, mesmas opções/lógica de consentimento (analytics só com consentimento).
- `Progressbar` (nprogress): barra fina terracota.

### 9.5 Páginas públicas

Reescrever o JSX visual (mantendo hooks, props e handlers) em: `index`, `[username]/[slug]`, `[username]` (perfil) e subtrees (`conteudos`, `comentarios`, `classificados`), `editoria/[slug]` (+ `pagina/[page]`), `tag/[slug]`, `busca`, `recentes/**` (`pagina`, `comentarios`, `classificados`, `todos`), `login`, `cadastro/**` (index, ativar, confirmar, recuperar, recuperar/sucesso), `conta/seguranca`, `assinatura`, `publicar`, institucionais (`sobre`, `faq`, `termos-de-uso`, `privacidade`, `contato`, `expediente`, `etica`, `politica-de-correcoes`, `museu/**`, `status`, `newsletter/**`, `feed`), `404`, `500`, `offline`. `_app.public.js` e `_document.public.js` trocam providers/documento (ver §9.7/§9.8).

Componentes de página seguem §8 (cards, rows, HeroCard, ContentList, Pagination, EmptyState, SearchResults, Content, Comments, LiveBlogFeed, CorrectionBlock/Form, RelatedContent, PaywallGate, AdBanner, TabCoinButtons, FollowButton, PushSubscribe, UserHeader/UserList, RecentTabNav, SkeletonLoader, CharacterCount, ContentTagsField, SchedulePicker, VideoEmbed, Confetti).

### 9.6 Área logada, painel, moderação, assinatura

Sem protótipo → extrapolação pela linguagem (§8): títulos display, eyebrows primary, cards `rounded-2xl border` para blocos/KPIs, formulários shadcn, `Alert` para erros/sucesso, `Table`/listas em cards para moderação/usuários/anúncios/editorias, `Tabs` para seções, `Progress`/charts com cores dos tokens (recharts/vis-network — `useTheme` próprio para modo claro/escuro), `Dialog`/`AlertDialog` para confirmações (ex.: cancelar assinatura, ações do painel), mesmas mensagens e fluxos. Páginas: `painel/{index,capa,editorias,anuncios,metricas}`, `moderacao/usuarios/[page]`, `conta/seguranca`, `assinatura`, `publicar` e telas de edição existentes.

### 9.7 Tema e dark mode

- Provider próprio `ThemeProvider` (contexto com `colorMode`: `light|dark|auto`, normalizado a partir de `light|dark|auto|day|night`; `resolvedColorMode`/`resolvedColorScheme`/`colorScheme`: `light|dark`; `setColorMode`; `theme` de compatibilidade temporária para `Charts`/`Graph`/`SkeletonLoader`), controlando a classe `.dark` no `<html>` e `color-scheme`.
- **Compatibilidade com preferência existente**: manter a chave `localStorage.colorMode` e os valores atuais (`auto`, `day`, `night`, `dark`, `light` — o script atual aceita os 5). **Sem preferência salva (primeira visita), o padrão é `light`** — igual ao comportamento atual; `auto` só vale quando o usuário escolhe e então segue `prefers-color-scheme` (com listener de mudança do sistema).
- `ThemeSelector`/`ThemeSwitcher` re-estilizados (botões pill; o seletor de 3 modos usa `role="group"` + `aria-pressed`) com as mesmas opções.
- `useTheme` (4 usos: Charts, Graph, SkeletonLoader, ThemeSelector) passa a consumir o provider novo.
- Script sem flash: inline no `<head>`, adiciona `.dark` antes da pintura quando modo resolvido = dark; substitui o atual `id="theme"` (`@tabnews/ui/document`), ver §9.8.

### 9.8 CSP, `_document` e script de tema

- Novo `_document.public.js` próprio (em vez de `@tabnews/ui/document`) já em F1: `<Html lang="pt-BR">`, `<Head>` com o link KaTeX existente (pré-existente, manter) e o script inline de tema, `<body><Main/><NextScript/></body>`. Enquanto o Primer viver (F1–F3), o `getInitialProps` do Document continua coletando `ServerStyleSheet` do styled-components (mesma lógica do `@tabnews/ui/document` atual, replicada no arquivo do repo); o sheet sai junto com o Primer em F4. Assim o script `.dark` entra em F1 sem FOUC e sem perder os estilos SSR do Primer durante a transição.
- Script inline de tema é **um único script executável por página**, byte a byte idêntico em todas as pré-renderizadas. Recomputar `sha256` e atualizar `script-src` + comentário em `next.config.js` (ADR-7) em F1. Validação no build: varrer `.next/server/pages/**/*.html`, confirmar exatamente 1 script inline por página e 1 hash; comparar com o CSP.
- `style-src 'unsafe-inline'` permanece (Radix injeta CSS vars inline; sem impacto novo).
- `font-src 'self' data:` permanece: fontes self-hosted via `next/font`.

### 9.9 Coexistência e fachada `@/TabNewsUI`

- Fluxo por componente: implementação nova em Tailwind/shadcn → a fachada `TabNewsUI/index.js` passa a exportá-la (mesmos nomes/props/contratos) → telas que usam o componente já mudam → seguem as páginas.
- Durante a coexistência: `@tabnews/ui/css` continua importado em `_app.public.js` (Primer precisa), Tailwind entra sem preflight. Quando todos os componentes visuais estiverem migrados (fase 4), remover CSS do Primer, `compiler.styledComponents`, imports restantes de `@primer/react`/`@tabnews/ui` (inclusive `@tabnews/ui/markdown`, substituído na Task 7; libs de lógica como `@tabnews/helpers`/`@tabnews/forms` ficam), ativar preflight pleno, remover `TailwindUI` de re-exports mortos.
- Nunca quebrar um componente que ainda tem chamadores Primer: a fachada é o contrato.

### 9.10 O que não muda (lógica intocada)

`models/**`, `infra/**`, `pages/api/**`, `queries/**`, `errors/**`, `services/**`, `pages/interface/hooks/**` (lógica; só o hook de tema novo), `utils`, `getStaticProps`/`getServerSideProps`/`getStaticPaths`, SWR keys/fetchers, validações/mensagens (`error-message.js`, `error_id`, `action`), auth/TOTP/paywall/Stripe, moderação, editorial, analytics/consentimento, PushSubscribe, Turnstile (widget funcional), SEO/meta do `Head`, service worker/manifest.

## 10. Fases (incrementais; cada uma entrega app funcionando)

- **F0 — Fundação**: instalar deps (Tailwind v4, PostCSS plugin, `tw-animate-css`, `cn` deps, lucide, Radix via shadcn), `postcss.config.mjs`, `globals.css` com tokens light/dark, fontes `next/font`, `lib/utils.js`, `components.json` + primitivas shadcn. Coexistência sem preflight. Nada muda visualmente; build/testes verdes; CSP intacta.
- **F1 — Tema, documento e shell**: ThemeProvider próprio + ThemeSelector novo; `_document` próprio (script `.dark` + `ServerStyleSheet` do Primer mantido até F4) + hash CSP novo + verificação de scripts inline; Header (desktop/mobile), SearchBox trigger, SectionNav, BreakingBar (aria-live), Footer, DefaultLayout, ConsentBanner, Progressbar, GoToTopButton.
- **F2 — Páginas públicas**: auth (`login`, `cadastro/**`), `index`, `[username]/[slug]`, `[username]/**`, `editoria/**`, `tag/[slug]`, `busca`, `recentes/**`, `publicar`, institucionais, erros 404/500/offline.
- **F3 — Área logada/editorial**: `conta/seguranca`, `assinatura`, `painel/**`, `moderacao/**`, telas de edição/editor, `newsletter/**`. (Ordem dentro da fase: formulários → listas/tabelas → gráficos.)
- **F4 — Corte final**: remover `@tabnews/ui/css`, styled-components compiler, imports Primer remanescentes; ligar preflight pleno; limpar fachada/deps mortas; atualizar docs (`docs/prd/01-arquitetura.md`, ADR-7 se necessário); rodar validação completa (Lighthouse, axe, suítes).

Fases de UI exigem aprovação de avanço? Não — aprovação deste doc libera F0–F4 em commits locais; push só com OK explícito do Jonathas.

## 11. Validação

- **Por fase**: ESLint `--max-warnings 0` + Prettier nos arquivos tocados; `vitest --project unit`; `vitest --project ui` (mais lento, ~5 min); integração com servidor buildado/banco local via helper de env; `next build` verde (nunca `next dev`).
- **UI**: testes existentes de componentes (`tests/unit/interface/components/*`) mantêm os nomes acessíveis/roles/textos → devem passar; ajustar apenas queries que dependam de estrutura; novos testes: ThemeProvider (classe `.dark`), `useConfirm` (AlertDialog), BreakingBar (aria-live único), componentes que mudarem de DOM com papel relevante.
- **CSP**: passo automatizado pós-build conferindo 1 script inline idêntico por página e hash = CSP.
- **Acessibilidade**: axe-core nas páginas principais (desktop/mobile), contraste dos tokens verificado (AA), teclado em overlays (Dialog/Dropdown/Tooltip), foco visível, skip link.
- **Visual/UX**: Playwright em 3 breakpoints (mobile ~390, tablet ~768, desktop ~1280) para home, matéria, editoria, busca, login, painel, conta, assinatura antes/depois; screenshots de referência.
- **Performance**: Lighthouse mobile/desktop comparado à baseline (home 81/99; matéria 78/98) — sem regressão material; esperado ganho ao remover CSS do Primer.
- **Aceite**: lista de páginas de §9.5/§9.6 conferida uma a uma; nenhuma ocorrência de `@tabnews/ui/css`/`@primer/react`/`sx`/`styled-components` emitida no render final.

## 12. Riscos e mitigação

| Risco                                                                  | Mitigação                                                                                                               |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Preflight/Tailwind brigar com Primer na coexistência                   | Preflight desligado até F4; utilidades prefixadas por escopo quando necessário; testar telas não migradas               |
| Testes de UI quebrarem por mudança de DOM                              | Manter roles/labels/textos acessíveis; adaptar queries na mesma fase do componente                                      |
| Hash CSP divergir entre páginas                                        | Verificação automatizada pós-build; um único script fonte                                                               |
| Contraste do terracota em texto pequeno                                | Token `primary-strong` + auditoria axe/cálculo                                                                          |
| Bundle JS crescer com Radix                                            | Instalar só primitivas usadas; preferir CSS em elementos estáticos; medir chunk                                         |
| `next/font` sem rede no build                                          | Fallback: fontes woff2 vendorizadas em `@font-face` local                                                               |
| Edição/Editor (bytemd) fora do visual                                  | Container/prosa em Tailwind; tema do editor via CSS que consuma nossos tokens (ver §13); troca do editor não entra aqui |
| Migração longa e dispersa                                              | Fases shippable; fachada `TabNewsUI` como contrato; commits semânticos por componente/página                            |
| Regressão de Lighthouse                                                | Comparação por fase; remover CSS/JS do Primer reduz custo                                                               |
| Perda de comportamento sutil (Flash/erros, aria-live, BUG-013/015/022) | Mapa de contrato por componente + testes; conferir os BUGs citados                                                      |

## 13. Decisões tomadas (calls) — para revisar

1. **Estado final sem Primer**: nenhum CSS/componente visual do `@tabnews/ui`/Primer, inclusive `@tabnews/ui/markdown` (que importa Primer); o wrapper local usa `@bytemd/react` direto. Exceção: libs de lógica (`@tabnews/forms`, `@tabnews/helpers`, etc.).
2. **Editor Markdown não é reescrito**: bytemd continua (agora via `@bytemd/react` no wrapper local, sem `@tabnews/ui`); o visual de leitura/edição é vestido por CSS com nossos tokens (não é um componente shadcn). Se ficar visualmente destoante, é item de outro projeto.
3. **Dark quente próprio** (não o slate `.dark` do protótipo), com contraste AA; manter `localStorage.colorMode` (`auto/day/night/dark/light`) para não perder a preferência dos usuários atuais.
4. **Tokens frios remanescentes do protótipo normalizados** para quentes (card-foreground, secondary, accent, input, ring, charts, sidebar) — identidade quente consistente.
5. **Fontes via `next/font`** (self-host no build); fallback vendorizado se necessário.
6. **shadcn em JS** (`tsx:false`), arquivos em `pages/interface/components/ui` + `lib/utils.js`, `tailwind.config` vazio (v4 CSS-first), sem `tailwind.config.js`.
7. **Coexistência sem preflight**; preflight só no corte final.
8. **`Home` usa só os dados que a página já tem** (`heroContent`, `highlights`, `ranking` + endpoints já usados como configuração/slots) — não criar APIs novas para reproduzir blocos do protótipo (ex.: "Em alta" só se os dados existirem; senão usar ranking/seções já disponíveis).
9. **Anúncios seguem a regra atual** do `ContentList` (a cada N itens) e o slot `ad_*` da home; visual de `AdBanner` muda, lógica não.
10. **Trabalho em branch nova** a partir de `fase-2` (`e54af76`), commits por fase/componente, push só com OK.
11. **Tema padrão na primeira visita = `light`** (sem `localStorage.colorMode`), preservando o comportamento atual; `auto` (segue o SO) só quando escolhido. (Resposta do Jonathas ao builder check.)
12. **`NewsletterForm` continua global no `DefaultLayout`** (todas as páginas, entre main e footer), restilizado como card; não é duplicado na sidebar da home. (Resposta do Jonathas ao builder check.)

## 14. O que fica para o builder

- Inventário final de primitivas shadcn e receitas de classes por componente/tela (usar §8 como guia).
- Valores finais de contraste dos tokens (light/dark, inclusive `primary-strong`) e verificação numérica AA.
- Detalhe de cada arquivo/página e ordem interna de F2/F3.
- Ajustes finos de testes de UI e novos testes.
- Estratégia de CSS do editor/bytemd e do KaTeX para herdar tokens.
- Verificação de pesos/fontes e fallback do `next/font`.
- Script de verificação do hash CSP pós-build.

## 15. Aprovação

Aprovado pelo Jonathas em 2026-12-19. Plano de implementação: `docs/superpowers/plans/2026-12-19-redesign-tabnews-frontend.md`. A execução só começa após revisão/aprovação do plano; push só com OK explícito.
