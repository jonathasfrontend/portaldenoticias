# Auditoria de UX/UI

Escopo: `pages/*.public.js` e `pages/interface/components/`. Método: leitura direta + auditoria read-only de UI/UX (subagente) com spot-check dos críticos. Convenção: onde o defeito funcional já tem ID no catálogo (`BUG-*`), este documento descreve o impacto na experiência e referência o ID.

---

## 1. Jornadas do usuário

### 1.1 Leitor anônimo — “ler as notícias de hoje”

O que funciona: home com ranking, editorias no `SectionNav`, busca, matéria com fonte, “Leia também”, correções, plantão com dismiss, PWA offline.

O que falha:

- **A manchete principal não é clicável nem tem título** (`BUG-013`). O hero é uma imagem com subtítulo; não há “clique para ler a capa”.
- **Plantão aparece duas vezes** (`BUG-022`): faixa de texto sem link na home + `BreakingBar` linkável no layout.
- **Estados de erro parecem listas vazias** (`BUG-014/015`): busca sem resultado, editoria sem conteúdo e falha de rede são indistinguíveis.
- **Anúncios em contextos errados** (`BUG-027`): podem aparecer em busca/perfil e ocupar slot editorial.

### 1.2 Autor — “escrever e publicar”

- Editor sem nenhum campo editorial (`BUG-008`): sem capa, editoria, subtítulo, resumo, tipo. A experiência é a de um fórum, não de uma redação.
- Sem salvar rascunho (`BUG-003`): “Publicar” é a única ação; editar conteúdo em revisão o publica.
- **Agendamento decorativo** (`BUG-012`): o `SchedulePicker` aceita data e o callback não faz nada; sem spinner (`BUG-031`).
- Sem preview/validação visual de capa; sem contador de caracteres para resumo/subtítulo.

### 1.3 Editor/revisor — “gerenciar a fila”

- **Painel não abre** (`BUG-001/002`): o fluxo inteiro morre aqui.
- Mesmo aberto, não haveria texto para revisar (`BUG-004`), a aba Publicadas ficaria vazia (`BUG-006`) e “Ver matéria” daria 404 (`BUG-007`).
- Sem histórico de revisões/diff (`MISS-005`); sem “devolver com comentário”.
- Abas e labels em inglês, data inválida, “Economia” fixo (`BUG-021/033`), botões sem loading (`BUG-032`), links com reload (`BUG-034`).

### 1.4 Leitor autenticado — “notificações”

- Botão montado no header com layout de seção quebra o cabeçalho em todas as páginas (`BUG-009`).
- Clique sem feedback: sem VAPID o botão desaparece (`BUG-010`); quem já se inscreveu não descobre sem clicar (`BUG-011`).
- Nenhuma central in-app existe; a expectativa criada pelo botão não é atendida (`MISS-007`).

### 1.5 Assinante — “assinar e ler análise”

- Paywall truncado só no cliente e desativado para User-Agents de bots (`SEC-001`): o leitor comum vê o teaser, o bot vasca o paywall.
- Assinatura via provider `dev` ativa acesso pago sem aviso de simulação (`SEC-003`).
- Assinante pode ver o flash de paywall por um instante enquanto o entitlement carrega (`PaywallGate/index.js:35-49`).

---

## 2. Componentes

| Componente           | Achado                                                                                      | Severidade          | ID              |
| -------------------- | ------------------------------------------------------------------------------------------- | ------------------- | --------------- |
| `Header`             | `PushSubscribe` dentro de `PrimerHeader.Item`; bloco de seção `width:100%`                  | CRÍTICA visual      | BUG-009         |
| `Header`             | `minWidth:'max-content'` (`:56`) força overflow em mobile; `<nav>` sem `aria-label` (`:58`) | MÉDIA               | BUG-028         |
| `EditorialPanel`     | `TabNav.Item` inexistente; layout sem `DefaultLayout`                                       | CRÍTICA             | BUG-001/002/019 |
| `EditorialPanel`     | “Economia” fixo; kind/status em inglês; `Invalid Date`; links `<a>`                         | MÉDIA               | BUG-021/033/034 |
| `HeroCard`           | sem título/link; `alt` vazio como fallback                                                  | ALTA/BAIXA          | BUG-013/043     |
| `SchedulePicker`     | `sx` e `isLoading` ignorados; callback no-op                                                | ALTA                | BUG-012/031     |
| `PaywallGate`        | truncamento client-side; bypass por UA                                                      | CRÍTICA (segurança) | SEC-001         |
| `_app` SWR           | `fallbackData` global + fetcher que descarta erro                                           | ALTA                | BUG-014/015     |
| `BreakingBar` + home | duplicação de plantão; sem link na home                                                     | MÉDIA               | BUG-022         |
| `Pagination`         | desabilitado é `Text` sem `aria-disabled`                                                   | BAIXA               | BUG-039         |
| `AdBanner`           | rótulo “Publicidade” correto; tooltip com autor                                             | OK                  | —               |
| `FollowButton`       | erro vira “não segue”; 2 chamadas por página (autor + editoria)                             | MÉDIA/BAIXA         | BUG-026         |
| `SearchResults`      | paginação perde `section`                                                                   | MÉDIA               | BUG-025         |
| `Markdown`           | componentes chamados como função                                                            | BAIXA               | BUG-041         |
| `TabNewsUI`          | `LiveBlogFeed`/`NewsletterForm` exportados, nunca montados                                  | BAIXA               | BUG-042         |

---

## 3. Estados de loading/erro/vazio

Padrão dominante: **erro vira vazio**. Causas:

1. `fallbackData` global com `body: null` (`_app.public.js:22,46`).
2. Fetcher que joga fora o corpo do erro (`_app.public.js:13-15`).
3. Componentes que só olham `data`, nunca `error` (fila editorial `EditorialPanel:19-22`, `SectionNav:6-14`, `BreakingBar:16-25`, busca `pages/busca:25-33`, moderação `pages/moderacao/usuarios/[page]:27-31`, anúncios `pages/painel/anuncios:19-23`).

Recomendação de padrão (não implementada): estados explícitos `loading | error | empty | content` por componente de listagem; mensagem da API exibida com `createErrorMessage(responseBody)`.

---

## 4. Responsividade

- **ALTA** — Header quebra em mobile: `minWidth: 'max-content'` (`Header:56`) + bloco de push `width:100%` (`PushSubscribe:107-118`). Em telas estreitas o cabeçalho empurra o conteúdo e gera scroll horizontal.
- **MÉDIA** — `EditorialPanel` sem `flexWrap` na linha título/editoria (`:130-145`) e no grupo de botões (`:147-169`): títulos longos comprimem o rótulo e botões estouram.
- **BAIXA** — Hero `maxHeight: 480px` com `objectFit: 'cover'` está adequado, mas sem `width/height` explícitos há CLS no carregamento (`PERF-005`).

---

## 5. Acessibilidade (WCAG 2.2 AA)

Automatizado: axe-core sem critical/serious em home, matéria, `/publicar` e `/painel` — com as limitações declaradas de jsdom (sem contraste real, sem conteúdo client-side; `tests/integration/pages/accessibility.test.js:7-13`).

Manual (não coberto pelo teste automatizado):

- **MÉDIA** — Overflow horizontal no header (`BUG-028` + `BUG-009`) dificulta leitura/toque em viewport pequena.
- **BAIXA** — Sem skip link (`DefaultLayout:10-26`) (`BUG-040`).
- **BAIXA** — `Pagination` sem `aria-disabled` (`BUG-039`).
- **BAIXA** — `<nav>` sem `aria-label` (`BUG-028`).
- **BAIXA** — Turnstile com `theme:'dark'` fixo (`pages/interface/components/Turnstile/index.js:30`): widget escuro em tema claro.
- **BAIXA** — Cadastro usa `name="name"` para username (`pages/cadastro/index.public.js:88`): autofill inconsistente.
- **INFO** — `role="status"`/`aria-live` duplicados para plantão (home + bar).

O teste axe não exercita o painel montado (onde está o crash) nem o fluxo de push — justamente as áreas críticas.

---

## 6. Head/SEO

- **MÉDIA** — Home sem metadata própria (`BUG-036`).
- **BAIXA** — `canonicalUrl` calculado mesmo sem `canonical` (`Head:78`, render guardado em `:126`).
- **BAIXA** — Sem `og:image:alt`/`twitter:image:alt` (`Head:135-140`).
- **BAIXA** — `article:section` dentro da condição de autor (`BUG-037`).
- **BAIXA** — Coexistência `DefaultHead` + `Head` de página pode duplicar título/descrição (`Head:9-21,107-155`).

---

## 7. Textos, idioma e consistência

- Painel em inglês para status/kind (`BUG-033`); mensagem “movido para \"in_review\"” (`EditorialPanel:60`).
- Política de correções promete funcionalidade inexistente (`BUG-024`) — risco de confiança com o leitor.
- Sem feedback de simulação na página `/assinatura` (provider `dev` ativa acesso pago).
- Placeholder aleatório do título e aviso de post curto herdados do TabNews comunitário: coerentes, sem conflito.

---

## 8. Priorização de UX

| Prioridade | Ação                                                 | IDs                 |
| ---------- | ---------------------------------------------------- | ------------------- |
| P0         | Painel renderiza e navega                            | BUG-001/002/019/020 |
| P0         | Push não quebra o header e dá feedback               | BUG-009/010/011     |
| P0         | Editor expõe status (draft/revisão/agendar)          | BUG-003/012         |
| P1         | Campos editoriais no formulário com validação visual | BUG-008             |
| P1         | Hero clicável com título                             | BUG-013             |
| P1         | Estados de erro visíveis em listagens                | BUG-014/015/029     |
| P1         | RBAC coerente página↔API                            | BUG-016/017         |
| P2         | Busca mantém filtros; a11y manual; textos PT-BR      | BUG-025/033/038-040 |
| P2         | Polimento do painel (loading, links, datas)          | BUG-032/034         |
| P3         | Metadados home, canonical, og:image:alt              | BUG-036/037         |
