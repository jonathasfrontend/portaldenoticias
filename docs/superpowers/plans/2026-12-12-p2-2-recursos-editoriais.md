# P2.2 — Recursos editoriais sem UI: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar interface e proteção às features editoriais que o backend já entrega: live blog (montar + flag `is_live` + fix de autorização), newsletter (rodapé + job com `frequency` + falhas logadas), correções (formulário do autor/editor), editorias (rotas de escrita + `/painel/editorias`) e tags (rotas + vínculo por conteúdo).

**Architecture:** Next.js 15 pages router com handlers `next-connect` + models em `models/*.js` (SQL direto, validator Joi próprio) + autorização por features (`models/authorization.js`, roles em `models/role.js`). UI com `TabNewsUI` (estilo Primer), SWR no cliente, `getStaticProps`/ISR nas páginas públicas. Uma migration aditiva (`is_live`). Testes: Vitest em 3 projetos (`unit` node, `ui` jsdom em `tests/unit/interface/`, `integration` que exige build + `next start`).

**Tech Stack:** Node 22, Next.js 15, PostgreSQL (node-pg-migrate, pg-boss), React 18, SWR, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-p2-2-recursos-editoriais-design.md` (aprovado pelo Jonathas em 12/12/2026)

## Global Constraints

- Idioma PT-BR em copy de UI e mensagens de erro (padrão do projeto: `errorLocationCode` em MAIÚSCULAS_COM_UNDERSCORE).
- **Não rodar `next dev`** (host com 8 GB). Build: `$env:NEXT_BUILD_CPUS='1'; npm run build`.
- Integração exige build + `npx next start -p 3000` (background) e roda **em 3 blocos**: (1) `tests/integration/api/v1/contents`, (2) `tests/integration/api/v1` excluindo contents, (3) `tests/integration/{infra,models,pages}`. Reiniciar servidor antes de cada bloco. `npx kill-port 3000` ao final.
- **Nunca rodar `migration:run` durante a suíte** (o `.env` aponta para o Neon).
- Lint: `npm run lint` (= eslint `--max-warnings 0` + prettier `--check`); rodar `npx eslint --fix` + `npx prettier --write` nos arquivos tocados **antes de cada commit**.
- Commits semânticos pequenos, um por tarefa; nunca commitar `.env*`.
- Segredos nunca em código/log/output; e-mails em logs sempre mascarados.
- Criar conteúdo `type:'ad'` debita 100 TabCash — nos testes usar `orchestrator.createBalance({ balanceType: 'user:tabcash', amount: defaultTabCashForAdCreation })` (não se aplica a `news`).

## Review Focus

| #   | Entrada/condição                                                    | Comportamento esperado                                                                        | Teste que fixa                                    |
| --- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1   | Repórter (sem `review:content`) dono de `news` publicada posta live | 201 — o `can()` novo aceita dono                                                              | Task 3, step de teste "owner reporter posts live" |
| 2   | Usuário comum marca `is_live: true` em `type='content'`             | 422 — `is_live` só vale para `news`                                                           | Task 1, step "rejects is_live on non-news"        |
| 3   | Editor (sem `manage:sections`) faz PUT de tags com nome inexistente | 200 e tag criada on-demand (não 403)                                                          | Task 9, step "editor creates tag on the fly"      |
| 4   | Assinante `weekly` na sexta e na segunda                            | sexta: nada; segunda: digest com janela de 7 dias e assunto próprio; `frequency` nulo = daily | Task 5, steps do teste do `sendDigest`            |
| 5   | PATCH de editoria tentando trocar `slug`                            | 200 mas slug inalterado (URLs não quebram)                                                    | Task 7, step "PATCH keeps slug"                   |

---

### Task 1: `is_live` no banco, model, validator e filterInput

**Files:**

- Create: `infra/migrations/1766000000013_add_is_live_to_contents.js`
- Modify: `models/content.js` (INSERT ~linha 347, UPDATE ~linha 855, RETURNING SELECTs, `validateCreatePayload`/`validateUpdatePayload` ~linhas 508/1042)
- Modify: `models/validator.js` (blocos de schema de content, perto de `is_breaking` ~linha 380; lista de campos ~linha 340)
- Modify: `models/authorization.js` (`filterInput`, blocos `create:content` ~linha 80 e `update:content` ~linha 112)
- Test: `tests/integration/api/v1/contents/patch.test.js` (arquivo existente do contents; adicionar casos)

**Interfaces:**

- Consumes: padrão de migration node-pg-migrate existente (`exports.up = (pgm) => {...}`); `validator.js` com schemas nomeados por campo (`is_breaking` como modelo).
- Produces: coluna `contents.is_live` (boolean, NOT NULL, DEFAULT FALSE); `content.create/update/findOne` retornam `is_live`; validator aceita `is_live` boolean opcional, rejeitando `true` quando `type !== 'news'` com `ValidationError` (mensagem: `"is_live" só pode ser ativado em conteúdos do tipo "news".`, `errorLocationCode: 'MODEL:VALIDATOR:FINAL_SCHEMA'`); `filterInput` repassa `is_live` nos campos base de `create:content` e `update:content`.

- [ ] **Step 1: Write the failing test** — em `patch.test.js`, caso: PATCH em `news` publicada com `{ is_live: true }` → 200 e resposta com `is_live: true`; caso: PATCH em `content` comum com `{ is_live: true }` → 422. Usar `orchestrator.createUser` + `addFeatures` (`['create:content', 'create:content:text_root', 'create:content:news', 'update:content']`) como nos demais testes do diretório.
- [ ] **Step 2: Run test to verify it fails** — `npx vitest run --project integration "tests/integration/api/v1/contents/patch.test.js"` (precisa do servidor de integração já no ar; se o caso 422 falhar por campo ignorado, é o esperado).
- [ ] **Step 3: Implement** — migration `pgm.addColumn('contents', { is_live: { type: 'boolean', notNull: true, default: false } });`; adicionar `is_live` às colunas do INSERT/UPDATE/RETURNING e ao `values`; validator: schema `is_live` copiado do `is_breaking` (boolean, truthy/falsy, optional allow null) + regra de negócio no bloco final do validator: quando `is_live === true` e `type !== 'news'` → `ValidationError`; filterInput: `is_live: input.is_live` nos dois blocos.
- [ ] **Step 4: Run integration test to verify it passes** (mesmo comando do step 2) e rodar a migration local: `npm run services:up; npm run migration:run` (banco local, sem o guard).
- [ ] **Step 5: Commit** — `feat(editorial): is_live marca cobertura ao vivo no conteúdo (P2.2)`

### Task 2: Case `review:content` no `can()`

**Files:**

- Modify: `models/authorization.js:9-22` (switch do `can`)
- Test: `tests/unit/models/authorization.test.js` (criar se não existir; verificar pasta `tests/unit/models/`)

**Interfaces:**

- Produces: `can(user, 'review:content', resource)` → `(resource?.owner_id && user.id === resource.owner_id) || user.features.includes('review:content')`. Chamada sem recurso e com a feature continua `true`.

- [ ] **Step 1: Write the failing test** — casos: usuário com feature + recurso de terceiro → true; usuário sem feature + recurso próprio → true; usuário sem feature + recurso de terceiro → false; com feature e sem recurso → true (regressão); sem feature e sem recurso → false.
- [ ] **Step 2: Run to verify fail** — `npx vitest run --project unit tests/unit/models/authorization.test.js`
- [ ] **Step 3: Implement** — `case 'review:content': return (resource?.owner_id && user.id === resource.owner_id) || user.features.includes('review:content');`
- [ ] **Step 4: Run to verify pass** (mesmo comando) — e `npx vitest run --project unit` inteiro para regressão.
- [ ] **Step 5: Commit** — `fix(auth): can(user, review:content, resource) aceita dono do conteúdo (P2.2)`

### Task 3: Hardening do POST live

**Files:**

- Modify: `pages/api/v1/contents/[username]/[slug]/live/index.public.js` (postHandler, linhas 80-104)
- Test: `tests/integration/api/v1/contents/[username]/[slug]/live.test.js` (criar; conferir se já existe algo equivalente no diretório e estender)

**Interfaces:**

- Consumes: Task 2 (`can(user, 'review:content', contentFound)`); `content.findOne`.
- Produces: POST live exige `contentFound.type === 'news'`, `status IN ('published','corrected')` e `authorization.can(user, 'review:content', contentFound)`; violação → `ForbiddenError` 403 ("Esta cobertura ao vivo não aceita sua entrada." com `errorLocationCode: 'CONTROLLER:LIVE:POST_HANDLER:NOT_EDITABLE_CONTENT'`). GET inalterado.

- [ ] **Step 1: Write the failing tests** — casos: (a) repórter dono de `news` publicada → 201; (b) editor (`review:content`) em `news` de terceiro → 201; (c) usuário comum em `content` próprio (não-news) → 403; (d) editor em `news` rascunho → 403; (e) editor em `content` comum de terceiro → 403; (f) anônimo → 401/403 (comportamento do `canRequest` atual).
- [ ] **Step 2: Run to verify fail** — casos (c)(d)(e) devem falhar com 201.
- [ ] **Step 3: Implement** — validações no `postHandler` após `contentFound`.
- [ ] **Step 4: Run to verify pass** — `npx vitest run --project integration "tests/integration/api/v1/contents/[username]/[slug]/live.test.js"`.
- [ ] **Step 5: Commit** — `fix(live): entrada de cobertura só em news publicada e por quem pode (P2.2)`

### Task 4: Live blog na página da matéria + checkbox no editor

**Files:**

- Modify: `pages/[username]/[slug]/index.public.js` (render do corpo; localizar bloco onde `CorrectionBlock`/componentes de conteúdo raiz são montados)
- Modify: `pages/interface/components/Content/index.js` (EditMode: `newData.is_live` ~linha 303; checkbox no grupo editorial; payload no bloco `publish:content`-equivalente — aqui: no bloco de campos editoriais de raiz; resetar quando não-news pelo validator)
- Test: `tests/unit/interface/components/LiveBlogFeed/index.test.js` (criar se não existir) e `tests/unit/interface/components/Content/index.test.js` (extender)

**Interfaces:**

- Consumes: Tasks 1-3. `LiveBlogFeed` já existe (`pages/interface/components/LiveBlogFeed/index.js`), exportado em `TabNewsUI`.
- Produces: página raiz renderiza `<LiveBlogFeed content={content} />` quando `content.is_live && ['published','corrected'].includes(content.status)`; EditMode exibe checkbox "Cobertura ao vivo" no grupo editorial (`canEditEditorial`) e envia `is_live` no payload de raiz.

- [ ] **Step 1: Write the failing tests** — LiveBlogFeed: renderiza form para user com `review:content`, não renderiza para user comum, feed vazio mostra texto. Content EditMode: checkbox aparece para `create:content:news`, não aparece para user comum, payload inclui `is_live` (via submit mock fetch).
- [ ] **Step 2: Run to verify fail** — `npx vitest run --project ui`.
- [ ] **Step 3: Implement** — checkbox no EditMode; condicional na página raiz (localizar o JSX do corpo da matéria).
- [ ] **Step 4: Run to verify pass** — `npx vitest run --project ui`.
- [ ] **Step 5: Commit** — `feat(live): cobertura ao vivo na página da matéria (P2.2)`

### Task 5: Newsletter — digest com `frequency`, falhas logadas, remetente, rodapé

**Files:**

- Modify: `models/subscription.js` (`sendDailyDigest` ~linha 137 → renomear para `sendDigest(now)`; `findDailyContents` ~linha 182; exports ~linha 217)
- Modify: `jobs/index.js` (handler `newsletter-daily` chama `subscription.sendDigest()`)
- Modify: `.env.example` (linha ~56, adicionar `NEWSLETTER_FROM="TabNews <contato@tabnews.com.br>"`)
- Modify: `pages/interface/components/DefaultLayout/index.js` (montar `<NewsletterForm />` após `{children}`, antes de `<Footer>`)
- Test: `tests/unit/models/subscription.test.js` (criar) e `tests/unit/interface/components/DefaultLayout/index.test.js` (extender)

**Interfaces:**

- Produces: `sendDigest(now = new Date())` retorna `{ sent, failed }`; semanal: só segunda UTC (`now.getUTCDay() === 1`), janela `published_at >= NOW() - INTERVAL '7 days'`, assunto `Resumo semanal do TabNews`; daily (inclui `frequency` nulo): comportamento atual (10 mais recentes, assunto `Resumo diário do TabNews`); falha de envio individual → `logger.warn` com `to_email: maskEmail(email)` (`u***@dominio`) e `error_message`; remetente: `process.env.NEWSLETTER_FROM ?? 'TabNews <contato@tabnews.com.br>'` nas duas rotas de envio (digest e confirmação).

- [ ] **Step 1: Write the failing test** — mock de `infra/database.js` e `models/transactional/emails` conforme padrão de testes unit do projeto (verificar `tests/unit/models/` existentes; se usarem `vi.mock`, seguir). Casos: (a) sexta + só assinantes weekly → `sent: 0`; (b) segunda + weekly → envia com assunto semanal e query de janela 7 dias; (c) daily sempre enviado; (d) `frequency` null tratado como daily; (e) falha de envio loga warn com e-mail mascarado e conta em `failed`; (f) DefaultLayout renderiza `NewsletterForm`.
- [ ] **Step 2: Run to verify fail** — `npx vitest run --project unit tests/unit/models/subscription.test.js` e `npx vitest run --project ui tests/unit/interface/components/DefaultLayout/index.test.js`.
- [ ] **Step 3: Implement** — renomear/refatorar `sendDailyDigest` → `sendDigest`; dividir assinantes por `frequency`; `findWeeklyContents()` com SQL próprio (mesmo SELECT de `findDailyContents` + `AND published_at >= NOW() - INTERVAL '7 days'`); mascarar e-mail (`email.replace(/^(.).*(@.*)$/, '$1***$2')`); `NEWSLETTER_FROM`; atualizar `jobs/index.js`; montar o form no layout.
- [ ] **Step 4: Run to verify pass** — ambos os comandos + `npx vitest run --project unit`.
- [ ] **Step 5: Commit** — `feat(newsletter): form no rodapé, digest semanal e falhas logadas (P2.2)`

### Task 6: CorrectionForm

**Files:**

- Create: `pages/interface/components/CorrectionForm/index.js`
- Modify: `pages/[username]/[slug]/index.public.js` (montar após `CorrectionBlock`, condicional: raiz, `['draft','published','corrected'].includes(status)`, e user é dono OU tem `update:content:others`)
- Modify: `pages/interface/components/TabNewsUI/index.js` (export `CorrectionForm`)
- Test: `tests/unit/interface/components/CorrectionForm/index.test.js`

**Interfaces:**

- Consumes: POST `/api/v1/contents/[username]/[slug]/corrections` `{ text }` (201 → correção criada); `useUser()` para features.
- Produces: `CorrectionForm({ content, onCreated })` — textarea (min 1, max 2000 chars) + botão "Registrar correção"; sucesso: limpa campo, Flash de sucesso "Correção registrada. Ela aparece publicada na página." e chama `onCreated(correction)`; erro: mensagem do servidor (`createErrorMessage`).

- [ ] **Step 1: Write the failing test** — renderiza para dono (`content.owner_id === user.id`); não renderiza para user comum sem features; submit chama POST e dispara `onCreated`; erro mostra mensagem.
- [ ] **Step 2: Run to verify fail** — `npx vitest run --project ui tests/unit/interface/components/CorrectionForm`.
- [ ] **Step 3: Implement** — componente + condicional na página (usar `useUser` e `user.id` vs `content.owner_id`; editor com `update:content:others` também vê).
- [ ] **Step 4: Run to verify pass** — `npx vitest run --project ui`.
- [ ] **Step 5: Commit** — `feat(corrections): formulário de correção na página da matéria (P2.2)`

### Task 7: Editorias — `section.update` + rotas POST/PATCH

**Files:**

- Modify: `models/section.js` (adicionar `update(id, postedSection)`)
- Create: `pages/api/v1/sections/[id]/index.public.js` (PATCH)
- Modify: `pages/api/v1/sections/index.public.js` (POST)
- Test: `tests/integration/api/v1/sections/post.test.js` e `tests/integration/api/v1/sections/patch.test.js` (criar)

**Interfaces:**

- Consumes: `authorization.canRequest('manage:sections')` (feature existe em `user-features.js`); lib `slug` (já usada em `content.js`).
- Produces: POST `{ slug?, name, position?, parent_id? }` — slug ausente gerado de `name`; slug/parent duplicados ou inválidos → 422 (`errorLocationCode: 'MODEL:SECTION:CREATE:...'`); PATCH aceita `{ name?, position?, parent_id? }` — **slug nunca é alterado** (campo ignorado mesmo se enviado); 404 para id inexistente; ambos 403 sem `manage:sections`.

- [ ] **Step 1: Write the failing tests** — POST: 403 sem feature; 201 com feature (slug auto de nome com acentos); 201 com slug explícito; slug duplicado → 422; PATCH: 200 renomeando; 200 com `slug` enviado mas slug inalterado na resposta; 404 id inexistente; 403 sem feature.
- [ ] **Step 2: Run to verify fail** — `npx vitest run --project integration "tests/integration/api/v1/sections"`.
- [ ] **Step 3: Implement** — `section.update` (UPDATE name/position/parent_id, sem slug; valida existência antes); POST handler valida duplicidade via `findOneBySlug` antes de criar (422 com mensagem amigável); PATCH handler usa `section.update`.
- [ ] **Step 4: Run to verify pass** (comando do step 2) e rodar `npx vitest run --project integration "tests/integration/api/v1/sections"` inteiro.
- [ ] **Step 5: Commit** — `feat(sections): rotas de escrita de editorias gated manage:sections (P2.2)`

### Task 8: Página `/painel/editorias`

**Files:**

- Create: `pages/painel/editorias/index.public.js`
- Modify: `pages/interface/components/EditorialPanel/index.js:196-198` (adicionar link `<Link href="/painel/editorias">Editorias</Link>`)
- Modify: `pages/interface/components/TabNewsUI/index.js` (export `SectionManagePage`? — não; a página é server-side, não precisa export de componente)
- Test: `tests/unit/interface/pages/painel-editorias.test.js` (criar; seguir padrão de testes de página em `tests/unit/interface/` — se o padrão do repo for testar componentes, testar a página como componente com `@vitest-environment jsdom`)

**Interfaces:**

- Consumes: Task 7 (POST/PATCH `/api/v1/sections`); `GET /api/v1/sections`; `useUser()`; padrão de gate da página `/painel/anuncios` (`manage:sections`).
- Produces: página com lista (slug, nome, posição, pai), form de criação (nome, slug opcional, posição opcional) e edição inline de nome/posição por editoria; Flash de sucesso/erro; redirect `/login` quando não autenticado; Flash "sem permissão" sem `manage:sections`.

- [ ] **Step 1: Write the failing test** — renderiza form + lista (mock fetch/SWR conforme padrão dos testes de página existentes); sem feature mostra Flash de permissão.
- [ ] **Step 2: Run to verify fail** — `npx vitest run --project ui tests/unit/interface`.
- [ ] **Step 3: Implement** — copiar estrutura de `pages/painel/anuncios/index.public.js` trocando endpoints/gate/campos.
- [ ] **Step 4: Run to verify pass** + build de smoke da página (`$env:NEXT_BUILD_CPUS='1'; npm run build` — opcional aqui, será validado na Task 10; se o servidor de build for caro, pular).
- [ ] **Step 5: Commit** — `feat(sections): painel de editorias (P2.2)`

### Task 9: Tags — model, rotas e vínculo por conteúdo

**Files:**

- Modify: `models/tag.js` (adicionar `findAll`, `findAllByContentId`, `removeContents`, `findOneByName`)
- Create: `pages/api/v1/tags/index.public.js` (GET público + POST gated `manage:sections`)
- Create: `pages/api/v1/contents/[username]/[slug]/tags/index.public.js` (GET público + PUT)
- Test: `tests/integration/api/v1/tags/index.test.js` e `tests/integration/api/v1/contents/[username]/[slug]/tags.test.js`

**Interfaces:**

- Consumes: Task 2 (`can(user,'review:content', contentFound)`); tabelas `tags` e `content_tags` (existentes; PK composta `content_tags(content_id, tag_id)`).
- Produces:

  - `GET /api/v1/tags` → lista pública (id, slug, name); `POST /api/v1/tags { name, slug? }` gated `manage:sections`, slug gerado do nome quando ausente, 409→422 quando duplicada.
  - `GET .../tags` → tags do conteúdo (público, 200 `[]` quando nenhuma).
  - `PUT .../tags { tags: string[] }` (1..10 itens, cada 1..50 chars após trim) — gate: `review:content` + `can(user,'review:content',contentFound)`; substitui o conjunto: cria tags novas on-demand (slugified, dedupe por slug, **sem exigir `manage:sections`**), `addContent` para as que entram, `removeContents` para as que saem; retorna 200 com a lista atual (id, slug, name).
  - `tag.findAllByContentId(contentId)` → `SELECT tags.* FROM content_tags JOIN tags ON tags.id = content_tags.tag_id WHERE content_id = $1 ORDER BY name`.
  - `tag.removeContents(contentId, keepTagIds)` → `DELETE FROM content_tags WHERE content_id = $1 AND tag_id <> ALL($2)`.

- [ ] **Step 1: Write the failing tests** — (a) GET tags público vazio/lista; (b) POST 403 sem feature; (c) POST 201 com feature + slug auto; (d) POST duplicada → 422; (e) GET de tags de conteúdo → 200 []; (f) PUT por repórter dono com tag nova + existente → 200, lista com 2, tag criada; (g) PUT segunda vez com menos tags → vínculo removido; (h) PUT com 11 tags → 422; (i) PUT por editor de terceiro (`review:content` + `update:content:others`) → 200; (j) PUT por usuário comum → 403; (k) PUT em conteúdo não-news → 403 (mesma regra de formato editorial do live? — **decisão: PUT de tags vale para qualquer conteúdo raiz do dono ou editor** — ajustar: sem restrição de type; o gate é só autoria/feature).
- [ ] **Step 2: Run to verify fail** — `npx vitest run --project integration "tests/integration/api/v1/tags"`.
- [ ] **Step 3: Implement** — model + rotas; PUT: `Promise.all`/sequencial de `create-or-find` por slug + `addContent` + `removeContents` numa transação (`options.transaction` do database, seguindo padrão do `content.update`).
- [ ] **Step 4: Run to verify pass** + `npx vitest run --project integration "tests/integration/api/v1/tags"`.
- [ ] **Step 5: Commit** — `feat(tags): criação, vínculo por conteúdo e leitura pública (P2.2)`

**Nota do step 1:** o caso (k) da spec original foi refinado durante o planejamento: vínculo de tags **não** restringe `type` — só autoria (`can` com `review:content`) e raiz. O PUT rejeita conteúdo filho (400, como corrections faz).

### Task 10: Campo de tags no EditMode

**Files:**

- Modify: `pages/interface/components/Content/index.js` (EditMode: `newData.tags` string; carregar GET `.../tags` quando `contentObject?.id && canEditEditorial` (useEffect); enviar PUT após o PATCH/POST bem-sucedido de raiz; placeholder "separadas por vírgula")
- Test: `tests/unit/interface/components/Content/index.test.js` (extender)

**Interfaces:**

- Consumes: Task 9 (`GET/PUT .../tags`); `canEditEditorial` existente.
- Produces: campo "Tags" (TextInput) no grupo editorial; payload do PUT = `{ tags: newData.tags.split(',').map(t => t.trim()).filter(Boolean) }`; prefill no abrir do edit (GET) renderizado como nomes separados por vírgula.

- [ ] **Step 1: Write the failing test** — campo visível para `canEditEditorial`; prefill via GET (mock fetch 2 chamadas); submit raiz dispara PUT com array correto.
- [ ] **Step 2: Run to verify fail** — `npx vitest run --project ui`.
- [ ] **Step 3: Implement** — estado + efeito + envio em série (PATCH → 200/201 → PUT tags; falha do PUT não desfaz o conteúdo: mostra Flash de aviso "Conteúdo salvo, mas não foi possível salvar as tags.").
- [ ] **Step 4: Run to verify pass** — `npx vitest run --project ui`.
- [ ] **Step 5: Commit** — `feat(tags): campo de tags no editor editorial (P2.2)`

### Task 11: Validação final, docs e fechamento

**Files:**

- Modify: `docs/audit/09_PLANO_DE_CORRECAO.md` (registrar resultado P2.2, mesmo formato da P2.1)
- Modify: `docs/superpowers/plans/2026-12-12-p2-2-recursos-editoriais.md` (checkboxes)
- Create: `.superpowers/sdd/2026-12-12-p2-2-recursos-editoriais/progress.md` (ledger, mesmo formato da P2.1)

**Steps:**

- [ ] **Step 1: Lint** — `npm run lint` (com `--fix`/prettier antes) → 0 erros/warnings.
- [ ] **Step 2: unit + ui** — `npx vitest run --project unit` e `npx vitest run --project ui` → verde.
- [ ] **Step 3: Build** — `$env:NEXT_BUILD_CPUS='1'; npm run build` → PASS, todas as páginas.
- [ ] **Step 4: Integração em 3 blocos** — subir servidor (background) por bloco: (1) contents, (2) resto de api/v1, (3) infra/models/pages → verde.
- [ ] **Step 5: Smoke** — `/`, matéria com `is_live` (feed presente), `/painel/editorias` (200/redirect), `/api/v1/status` = 200.
- [ ] **Step 6: Migration no Neon** — `npm run migration:dry-run` confirma pendente → `$env:ALLOW_REMOTE_DATABASE='true'; npm run migration:run` (autorização do Jonathas de 12/12) → dry-run final "No migrations to run".
- [ ] **Step 7: Docs + ledger + commit final** — `docs(audit): registra execução da P2.2` e `docs(p2-2): plano da execução`.
- [ ] **Step 8: Atualizar work state (claude-mem) e reportar evidências.**
