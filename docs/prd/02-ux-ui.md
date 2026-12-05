# 02 — UX e UI

> **Papel:** documento transversal — design system, inventário de componentes, wireframes, navegação, acessibilidade e responsividade. Vale para as 5 fases.
> **Fonte de tokens:** `@tabnews/ui@0.6.0` → `node_modules/@tabnews/ui/dist/ui.css` (769 custom properties, estilo **GitHub Primer**)
> **Data:** 2026-12-05

---

## 1. Design system

### 1.1 Premissa corrigida

**Não existe Tailwind neste projeto** — nenhuma dependência CSS framework em `package.json`, nenhum `tailwind.config.*`, nenhum `.css` no repo. O styling é feito com **`sx`** (prop estilo) sobre os componentes de `@tabnews/ui`, importados via alias `@/TabNewsUI` (`jsconfig.json` → `pages/interface/components/*`).

Exemplo real (`pages/interface/components/Footer/index.js:3-12`):

```jsx
<Box as="footer" sx={{ borderColor: 'border.default', borderTopWidth: 1, paddingX: 2 }}>
```

Os tokens abaixo são as custom properties reais do `dist/ui.css`. **Não inventar valores novos** — consumir as variáveis.

### 1.2 Tipografia (`--text-*`)

| Papel          | `--text-*-size`  | `lineHeight` | `weight`                          |
| -------------- | ---------------- | ------------ | --------------------------------- |
| `display`      | `2.5rem` (40px)  | 1.4          | `--base-text-weight-medium` (500) |
| `title-large`  | `2rem` (32px)    | —            | semibold                          |
| `title-medium` | `1.25rem` (20px) | 1.6          | semibold                          |
| `title-small`  | `1rem` (16px)    | —            | semibold                          |
| `subtitle`     | `1.25rem` (20px) | 1.6          | —                                 |
| `body-large`   | `1rem` (16px)    | 1.5          | normal                            |
| `body-medium`  | `.875rem` (14px) | 1.4285       | normal                            |
| `body-small`   | `.75rem` (12px)  | 1.6666       | normal                            |
| `caption`      | `.75rem` (12px)  | 1.3333       | —                                 |

**Stack** (`--fontStack-sansSerif`): `-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif`
**Mono** (`--fontStack-monospace`): `ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, ...`

Uso no portal: `display` = título da manchete · `title-medium` = título em card e em matéria · `subtitle` = linha fina · `body-medium` = texto de listagem · `caption` = metadata (autor, data, seção).

### 1.3 Espaçamento (`--base-size-*`)

Escala em px, nome = valor px:

`4 · 6 · 8 · 12 · 16 · 20 · 24 · 28 · 32 · 36 · 40 · 44 · 48 · 64 · 80 · 112 · 128`

Gaps de layout: `--stack-gap-condensed` / `-normal` / `-spacious` · Padding: `--stack-padding-condensed` / `-normal`.

No `sx`, os números são nessa escala: `paddingX: 2` = 16px, `gap: 3` = 24px.

### 1.4 Raio, borda, sombra

| Token                                 | Valor                                 |
| ------------------------------------- | ------------------------------------- |
| `--borderRadius-small`                | `.1875rem` (3px)                      |
| `--borderRadius-medium` (= `default`) | `.375rem` (6px)                       |
| `--borderRadius-large`                | `.75rem` (12px)                       |
| `--borderRadius-full`                 | pill                                  |
| `--borderWidth-thin`                  | `.0625rem` (1px)                      |
| `--borderWidth-default`               | 1px                                   |
| `--borderWidth-thick`                 | `.125rem` (2px)                       |
| `--boxShadow-thick` / `-thicker`      | **inset** (contorno), não drop shadow |

> **Nota:** não há token de sombra projetada no tema. Cards que precisarem de elevação usam borda (`borderColor-default`) — é o padrão do TabNews e deve ser mantido.

### 1.5 Cores (`--fgColor-*`, `--bgColor-*`, `--borderColor-*`) — tema claro

| Papel               | Token                       | Hex         |
| ------------------- | --------------------------- | ----------- |
| Texto principal     | `--fgColor-default`         | `#1f2328`   |
| Texto secundário    | `--fgColor-muted`           | `#59636e`   |
| Link / acento       | `--fgColor-accent`          | `#0969da`   |
| Sucesso             | `--fgColor-success`         | `#1a7f37`   |
| Atenção             | `--fgColor-attention`       | `#9a6700`   |
| Perigo              | `--fgColor-danger`          | `#d1242f`   |
| Fundo               | `--bgColor-default`         | `#ffffff`   |
| Fundo alternado     | `--bgColor-muted`           | `#f6f8fa`   |
| Fundo acento        | `--bgColor-accent-emphasis` | `#0969da`   |
| Fundo acento suave  | `--bgColor-accent-muted`    | `#ddf4ff`   |
| Fundo sucesso suave | `--bgColor-success-muted`   | `#dafbe1`   |
| Fundo atenção suave | `--bgColor-attention-muted` | `#fff8c5`   |
| Fundo perigo suave  | `--bgColor-danger-muted`    | `#ffebe9`   |
| Borda               | `--borderColor-default`     | `#d1d9e0`   |
| Borda suave         | `--borderColor-muted`       | `#d1d9e0b3` |

**Mapeamento semântico para o portal:**

| Estado do portal         | Token                                                       |
| ------------------------ | ----------------------------------------------------------- |
| Plantão / breaking       | `--bgColor-danger-emphasis` + `--fgColor-default` invertido |
| Editoria / seção (badge) | `--bgColor-accent-muted` + `--fgColor-accent`               |
| "Atualizado" / correção  | `--bgColor-attention-muted` + `--fgColor-attention`         |
| Publicado                | `--bgColor-success-muted` + `--fgColor-success`             |
| Rascunho / revisão       | `--bgColor-muted` + `--fgColor-muted`                       |

O tema escuro é resolvido por `AutoThemeProvider` (`pages/interface/components/ThemeProvider/index.js:1`) — **usar sempre os tokens, nunca hex fixo**, para o dark mode funcionar sem custo.

### 1.6 Controles (`--control-*`)

Tamanhos `xsmall · small · medium · large · xlarge`. Botão padrão = `medium` (`--control-medium-size`, `--control-medium-paddingBlock: .375rem`, `--control-medium-paddingInline-normal: .75rem`). Alvo mínimo de toque: `--control-minTarget-fine` / `-coarse`.

---

## 2. Inventário de componentes

### 2.1 Existentes (não reescrever)

`pages/interface/components/` — a maioria re-exportada pelo barrel `pages/interface/components/TabNewsUI/index.js` (import via `@/TabNewsUI`); `Analytics`, `Head`, `Graph` e `Charts` **não estão no barrel** — importar direto (`@/Analytics`, `@/Head`, …):

| Componente                                                                | Papel                               |
| ------------------------------------------------------------------------- | ----------------------------------- |
| `Header`, `Footer`, `DefaultLayout`                                       | moldura da página                   |
| `Content`, `ContentList`                                                  | renderização e listagem de conteúdo |
| `Markdown` (`Editor` + `Viewer`)                                          | ByteMD — escrita e leitura          |
| `SearchBox`                                                               | busca (hoje Google CSE)             |
| `Turnstile`                                                               | captcha Cloudflare                  |
| `Pagination`, `RecentTabNav`                                              | navegação de lista/aba              |
| `TabCoinCount`, `TabCashCount`, `TabCoinButtons`, `TabCoinBalanceTooltip` | moedas                              |
| `PastTime`, `ReadTime`, `CharacterCount`                                  | metadata                            |
| `SkeletonLoader`, `EmptyState`, `Confetti`, `Tooltip`                     | estados                             |
| `AdBanner`                                                                | slot de anúncio (`type='ad'`)       |
| `ThemeSelector` / `ThemeSwitcher`                                         | tema claro/escuro                   |
| `UserHeader`, `UserList`                                                  | perfis                              |
| `Analytics`, `Head`, `Graph`, `Charts`                                    | infra de página                     |

### 2.2 Novos — Fase 0B

| Componente        | Responsabilidade                                               | Onde vive                                |
| ----------------- | -------------------------------------------------------------- | ---------------------------------------- |
| `SectionNav`      | barra de editorias no header + páginas de editoria             | `pages/interface/components/SectionNav/` |
| `HeroCard`        | manchete com `hero_image_url`, `caption`, `credit`, `subtitle` | `.../HeroCard/`                          |
| `EditorialBadge`  | selo de `kind` (notícia, análise, opinião, tutorial)           | `.../EditorialBadge/`                    |
| `CorrectionBlock` | bloco "correção" no fim da matéria                             | `.../CorrectionBlock/`                   |
| `ConsentBanner`   | banner de cookies LGPD                                         | `.../ConsentBanner/`                     |

### 2.3 Novos — Fase 1

| Componente       | Responsabilidade                                   |
| ---------------- | -------------------------------------------------- |
| `BreakingBar`    | faixa de últimas notícias (`is_breaking`)          |
| `EditorialPanel` | painel: fila de revisão, editor de seção/kind/capa |
| `SchedulePicker` | agendamento (`scheduled_at`)                       |
| `LiveBlogFeed`   | entradas do live blog com timestamp                |
| `NewsletterForm` | opt-in de newsletter                               |
| `SearchResults`  | resultados da busca própria                        |

### 2.4 Novos — Fase 2

| Componente         | Responsabilidade                                |
| ------------------ | ----------------------------------------------- |
| `RelatedContent`   | "leia também"                                   |
| `FollowButton`     | seguir editoria/autor                           |
| `VideoEmbed`       | incorporação YouTube/Vimeo via `src` http/https |
| `PaywallGate`      | corte para assinantes                           |
| `MetricsDashboard` | painel de métricas editoriais                   |

---

## 3. Wireframes

Legenda: `[...]` campo/elemento clicável · `│` borda · caixas em escala reduzida.

### 3.1 Home

```
┌──────────────────────────────────────────────────────────────────┐
│ [logo]  [Editorias ▾]  [Busca________]   [Entrar] [Cadastrar]   │
├──────────────────────────────────────────────────────────────────┤
│ ⚠ PLANTÃO: título da notícia em desenvolvimento        [fechar] │  ← BreakingBar (Fase 1)
├──────────────────────────────────────────────────────────────────┤
│ ┌────────────────┐                                               │
│ │                │   Manchete (editor decide — home_slots)       │
│ │   hero_image   │   TÍTULO GRANDE  --text-display-size          │
│ │   (URL ext.)   │   linha fina  --text-subtitle-size            │
│ │                │   [ANÁLISE] Autor · há 2h · Economia          │
│ └────────────────┘   legenda / crédito sobre a imagem            │
├──────────────────────────────────────────────────────────────────┤
│ DESTAQUES                        │  EM ALTA  [Relevantes|Recentes]│
│ ┌───────┐ ┌───────┐ ┌───────┐   │  1. Título da notícia  ● 42   │
│ │ img   │ │ img   │ │ img   │   │  2. Título da notícia  ● 17   │
│ │ título│ │ título│ │ título│   │  3. Título da notícia  ●  9   │
│ └───────┘ └───────┘ └───────┘   │  ...  (rankingQueries.js)     │
├──────────────────────────────────────────────────────────────────┤
│ POLÍTICA │ ECONOMIA │ ESPORTES │ TECNOLOGIA │ CULTURA │ SAÚDE    │  ← SectionNav
│ ┌───────┐ ┌───────┐ ┌───────┐                                    │
│ │ card  │ │ card  │ │ card  │   grid por editoria                │
│ └───────┘ └───────┘ └───────┘                                    │
├──────────────────────────────────────────────────────────────────┤
│ Footer: Sobre │ FAQ │ Termos │ Status │ RSS │ Contato            │
└──────────────────────────────────────────────────────────────────┘
```

### 3.2 Matéria

```
┌──────────────────────────────────────────────────────────────────┐
│ [logo]  [Editorias ▾]  [Busca________]   [Entrar] [Cadastrar]   │
├──────────────────────────────────────────────────────────────────┤
│ Início / Economia /                                            │  breadcrumb
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│   [ANÁLISE]                       ← EditorialBadge (kind)        │
│   TÍTULO DA MATÉRIA  --text-title-large                          │
│   linha fina / subtitle                                          │
│   Autor · publicado 05/12/2026 · atualizado 05/12 14:32  [★ 42] │
│                                                                  │
│ ┌──────────────────────────────────────────────┐                 │
│ │              hero_image_url                  │                 │
│ │              (URL externa)                   │                 │
│ └──────────────────────────────────────────────┘                 │
│ legenda da imagem                    crédito: Foto / Agência      │
│                                                                  │
│ ┌──────────────────────────────────────────────┐                 │
│ │ corpos do markdown (Viewer)                  │                 │
│ │ ...                                          │                 │
│ └──────────────────────────────────────────────┘                 │
│                                                                  │
│ ┌──────────────────────────────────────────────┐                 │
│ │ ⚠ Esta matéria foi atualizada em 05/12.      │ ← CorrectionBlock│
│ │ Correção: ...                                │                 │
│ └──────────────────────────────────────────────┘                 │
│                                                                  │
│ [Compartilhar] [Seguir autor]                                    │
├──────────────────────────────────────────────────────────────────┤
│ LEIA TAMBÉM                       │  MAIS LIDOS DE HOJE          │
│ ┌─────┐ ┌─────┐ ┌─────┐          │  1. ...  2. ...  3. ...      │
│ └─────┘ └─────┘ └─────┘          │  (rankingQueries)            │
├──────────────────────────────────────────────────────────────────┤
│ Comentários (árvore — ContentList, inalterado)                   │
└──────────────────────────────────────────────────────────────────┘
```

### 3.3 Editor (Fase 1)

```
┌──────────────────────────────────────────────────────────────────┐
│ [logo]  Painel editorial                          [Sair]         │
├──────────────────────────────────────────────────────────────────┤
│ Nova matéria                                       [Rascunho]     │
├──────────────────────────────────────────────────────────────────┤
│ Editoria *    [Economia ▾]     Tipo *   [Notícia ▾]               │
│                                                                  │
│ Título *      [________________________________]  0/256          │
│ Linha fina    [________________________________]  0/256          │
│ Resumo        [____________________________________] p/ listagem │
│                                                                  │
│ Imagem de capa (URL externa)                                     │
│   URL      [https://................................]  http/https│
│   Alt *    [descreva a imagem_____________________]  obrigatório│
│   Legenda  [________________________________________]            │
│   Crédito  [________________________________________]            │
│   ┌────────┐  pré-visualização carrega a URL                      │
│   │ preview│                                                      │
│   └────────┘                                                      │
│                                                                  │
│ ┌──────────────────────────────────────────────┐                 │
│ │ Corpo (ByteMD Editor)                        │                 │
│ │ ...                                          │                 │
│ └──────────────────────────────────────────────┘                 │
│                                                                  │
│ [Salvar rascunho]  [Enviar p/ revisão]  [Agendar: __/__ __:__]    │
│                              [Publicar]                          │
├──────────────────────────────────────────────────────────────────┤
│ Fila: 3 aguardando revisão · 1 agendada · 12 publicadas hoje      │
└──────────────────────────────────────────────────────────────────┘
```

### 3.4 Painel editorial

```
┌──────────────────────────────────────────────────────────────────┐
│ [logo]  Painel │ Revisão (3) │ Agendadas │ Publicadas │ Métricas │
├──────────────────────────────────────────────────────────────────┤
│ FILA DE REVISÃO                                                  │
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ [ ] Título da matéria   repórter · há 40min   [Aprovar]      │ │
│ │     Economia · Notícia · sem capa             [Devolver]     │ │
│ ├──────────────────────────────────────────────────────────────┤ │
│ │ [ ] Outra matéria       repórter · há 1h      [Aprovar]      │ │
│ └──────────────────────────────────────────────────────────────┘ │
│                                                                  │
│ AGENDADAS                                                        │
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ Título · 06/12 08:00 · Esportes        [Publicar agora]      │ │
│ └──────────────────────────────────────────────────────────────┘ │
│                                                                  │
│ MÉTRICAS   [Editoria▾] [Período▾]                                │
│ publicadas: 42  ·  leitores únicos: 12.4k  ·  opt-in: 830        │
└──────────────────────────────────────────────────────────────────┘
```

### 3.5 Busca

```
┌──────────────────────────────────────────────────────────────────┐
│ [logo]  [busca por título, autor ou editoria______]  [Buscar]    │
├──────────────────────────────────────────────────────────────────┤
│ Filtros: [Editoria ▾]  [Tipo ▾]  [Período ▾]                     │
├──────────────────────────────────────────────────────────────────┤
│ 247 resultados para "juros"                                       │
│                                                                  │
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ Título da matéria com "juros" destacado      [ECONOMIA]      │ │
│ │ trecho do resumo com o termo em <mark>                       │ │
│ │ Autor · 03/12/2026                                          │ │
│ ├──────────────────────────────────────────────────────────────┤ │
│ │ ...                                                          │ │
│ └──────────────────────────────────────────────────────────────┘ │
│                                                                  │
│ [Anterior]  1  2  3  ...  [Próximo]                              │
└──────────────────────────────────────────────────────────────────┘
```

---

## 4. Navegação

**Header (todas as telas):** logo → home · `SectionNav` com as editorias (Fase 0B) · campo de busca · ações de sessão.

**Breadcrumb** em toda matéria: `Início / [Editoria] / [subeditoria]`.

**Footer:** Sobre · FAQ · Termos de Uso · Status · RSS · Contato · expediente (Fase 0B).

**Abas existentes preservadas:** `RecentTabNav` continua com "Relevantes" e "Recentes" — não substituir (ADR-1).

**URLs novas:**

| Rota                | Página                | Fase |
| ------------------- | --------------------- | ---- |
| `/editoria/[slug]`  | listagem por editoria | 0B   |
| `/tag/[slug]`       | listagem por tag      | 0B   |
| `/autor/[username]` | perfil de autor       | 1    |
| `/painel`           | painel editorial      | 1    |
| `/busca?q=`         | busca própria         | 1    |

---

## 5. Acessibilidade (WCAG 2.2 AA)

| Regra                     | Como                                                                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `alt` obrigatório em capa | `hero_image_alt` é exigido **por validação** (Joi) quando `hero_image_url` está presente — coluna anulável no DDL, `400` sem `alt`; o editor bloqueia publicar sem ele |
| Contraste                 | usar só tokens semânticos (`--fgColor-default` sobre `--bgColor-default` = 16.5:1) — nunca hex fixo                                                                    |
| Alvo de toque             | ≥ `--control-minTarget-coarse` (44px) em toda ação editorial                                                                                                           |
| Foco visível              | preservar `--outline-focus-*` do tema; não remover `outline: none`                                                                                                     |
| Plantão                   | `BreakingBar` com `role="status"` + `aria-live="polite"`                                                                                                               |
| Imagem decorativa         | `alt=""` + `aria-hidden`                                                                                                                                               |
| Wireframe 3.3             | campo "Alt \*" marcado com `aria-required`                                                                                                                             |
| Leitor de tela            | testar home, matéria e editor antes de fechar a Fase 0B (relatório §5.1 item 6 — elogio antigo de 2022, reavaliar)                                                     |

---

## 6. Responsividade

Breakpoints reais do tema:

| Token                 | Valor               | Comportamento                                                      |
| --------------------- | ------------------- | ------------------------------------------------------------------ |
| `--breakpoint-xsmall` | `20rem` (320px)     | 1 coluna; manchete empilhada (imagem acima do título)              |
| `--breakpoint-small`  | `34rem` (544px)     | grid de destaques vira 1 coluna                                    |
| `--breakpoint-medium` | `48rem` (768px)     | destaques em 2 colunas; `SectionNav` horizontal com scroll         |
| `--breakpoint-large`  | `63.25rem` (1012px) | layout atual do TabNews; destaques em 3 colunas; "em alta" ao lado |
| `--breakpoint-xlarge` | `80rem` (1280px)    | limite do container; não esticar além                              |

Regras:

- Manchete: imagem `100%` no mobile, `40%` fixo ao lado do texto ≥ `large`.
- `SectionNav`: scroll horizontal com `overflow-x: auto` abaixo de `medium` — nunca quebrar em duas linhas.
- Painel editorial: tabela vira cards abaixo de `medium`.
- Nenhum componente novo pode fixar largura em px — usar `%` ou `max-width`.
