# PRD Portal de Notícias — Plano de Produção da Documentação

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produzir os 8 documentos do PRD que transformam o fork do TabNews em portal de notícias profissional, com verificação automatizada de consistência.

**Architecture:** Fonte única = `docs/relatorio-final-portal-noticias.md` (558 linhas). Três documentos transversais (PRD, arquitetura, UX/UI) + um por fase, cada fase autocontida com Contexto/TRD/Plano/Auditoria. Um script de verificação (`verify.mjs`) é escrito primeiro e falha até que todos os documentos existam e cumpram os invariantes.

**Tech Stack:** Markdown (documentos), Node.js ESM (verificação), git (commits isolados em `docs/prd/`).

**Spec:** `docs/prd/DESIGN.md`

---

## Global Constraints

Regras de projeto — toda tarefa as inclui implicitamente:

1. **Fonte única:** `docs/relatorio-final-portal-noticias.md` + código do repo. Nada inventado; toda afirmação técnica com `arquivo:linha`.
2. **SEM upload de imagem.** URL externa apenas. Proibido nos documentos: `hero_media_id` em contexto de DDL; o caminho exato `POST /api/v1/contents/media` (fora de `DESIGN.md` — diga "endpoint de upload (não implementado)"); `media_assets` sem marcador `futuro` / `não-objetivo` / `fora do escopo`.
3. **Nome da coluna de capa = `hero_image_url`** (text), nunca `hero_media_id`.
4. **Prosa PT-BR, identificadores EN.**
5. **Estimativas = esforço relativo** (0.1 a 4), sem data. O relatório marca `[Baixa]` em confiança.
6. **Commits só em `docs/prd/`** — nunca `git add -A` (o repo tem mudanças pré-existentes em `package.json`, `infra/`, `models/`, `.env`, `package-lock.json` que não são nossas).
7. **Heading exato dos blocos de fase:** `## Contexto`, `## TRD`, `## Plano`, `## Auditoria` — o verificador casa por substring.

## Review Focus

Cinco falhas mais prováveis, e onde o teste que as prende:

1. **Documento reintroduz upload.** O relatório-fonte ainda fala de upload em 3 lugares (Fase 0B, §8, §5.2). Copiar sem filtrar contradiz a decisão do usuário. → teste: `banned-string` em `verify.mjs` (Tarefa 1).
2. **TRD sem DDL nem contratos.** O pedido central é "design técnico completo"; um TRD que só lista requisitos falha no essencial. → teste: `ddl` e `contracts` em `verify.mjs`.
3. **Fase sem bloco de auditoria.** Requisito explícito do pedido. → teste: `phase-sections` em `verify.mjs`.
4. **Estimativa virar data.** Relatório marca `[Baixa]`; pôr data cria compromisso falso. → revisão manual na Tarefa 9.
5. **Nome de coluna inconsistente entre fases** (`hero_image_url` numa, `hero_media_id` noutra) quebra o implementador. → teste: `banned-string` cobre as 8.

---

## File Structure

| Arquivo                           | Responsabilidade                                                                     | Dono       |
| --------------------------------- | ------------------------------------------------------------------------------------ | ---------- |
| `docs/prd/DESIGN.md`              | decisões de processo, já aprovado                                                    | — (existe) |
| `docs/prd/verify.mjs`             | invariantes dos 8 documentos; exit 1 se falhar                                       | Tarefa 1   |
| `docs/prd/00-PRD.md`              | escopo, personas, objetivos/não-objetivos, métricas, índice das fases                | Tarefa 2   |
| `docs/prd/01-arquitetura.md`      | mapa do sistema, schema alvo, ADRs, dependências por fase                            | Tarefa 3   |
| `docs/prd/02-ux-ui.md`            | design system, componentes, wireframes ASCII, navegação, a11y                        | Tarefa 4   |
| `docs/prd/03-fase-0A-divida.md`   | dívida instalada: rate-limit, Turnstile, CSP, article:section, e-mail, 2FA           | Tarefa 5   |
| `docs/prd/04-fase-0B-fundacao.md` | editorias, tipo, **imagem por URL**, subtítulo, institucionais, correções, SEO, LGPD | Tarefa 6   |
| `docs/prd/05-fase-1-redacao.md`   | RBAC, workflow, home builder, plantão, liveblog, newsletter, push, busca             | Tarefa 7   |
| `docs/prd/06-fase-2-audiencia.md` | follows, relacionados, vídeo, ads, paywall, métricas, A/B                            | Tarefa 8   |
| `docs/prd/07-fase-3-escala.md`    | fila de jobs, CDN/ISR, ingestão, a11y, observabilidade, PWA                          | Tarefa 9   |

**Ordem:** Tarefa 1 primeiro (harness). Tarefas 2–9 independentes — podem rodar em paralelo ou em qualquer ordem. Tarefa 10 exige todas.

---

### Task 1: Harness de verificação

**Files:**

- Create: `docs/prd/verify.mjs`

**Interfaces:**

- Consumes: nada (primeira tarefa).
- Produces: `node docs/prd/verify.mjs` → imprime `ok:`/`FAIL:` por invariante, exit 1 se houver falha. Todas as tarefas seguintes rodam isso como gate.

- [ ] **Step 1: Escrever `verify.mjs` com os invariantes**

```js
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const all = [
  'DESIGN.md',
  '00-PRD.md',
  '01-arquitetura.md',
  '02-ux-ui.md',
  '03-fase-0A-divida.md',
  '04-fase-0B-fundacao.md',
  '05-fase-1-redacao.md',
  '06-fase-2-audiencia.md',
  '07-fase-3-escala.md',
];
const phases = all.filter((f) => f.startsWith('0') && f.includes('fase-'));
const deliverables = all.filter((f) => f !== 'DESIGN.md');
const read = (f) => readFileSync(join(dir, f), 'utf8');

let fails = 0;
const fail = (m) => {
  console.error('FAIL: ' + m);
  fails++;
};
const ok = (m) => console.log('ok:   ' + m);

for (const f of all) existsSync(join(dir, f)) ? ok(`exists ${f}`) : fail(`missing ${f}`);

for (const f of phases) {
  if (!existsSync(join(dir, f))) continue;
  const t = read(f);
  for (const h of ['## Contexto', '## TRD', '## Plano', '## Auditoria'])
    t.includes(h) ? ok(`${f} ${h}`) : fail(`${f} missing ${h}`);
  /\S+\.(js|md|mjs):\d+/.test(t) ? ok(`${f} citation`) : fail(`${f} sem arquivo:linha`);
  /CREATE TABLE|ALTER TABLE|ADD COLUMN/.test(t) ? ok(`${f} DDL`) : fail(`${f} sem DDL`);
  /Critérios de aceite/i.test(t) ? ok(`${f} aceite`) : fail(`${f} sem critérios de aceite`);
  /(endpoint|rota|POST|GET|PATCH|DELETE)/i.test(t) ? ok(`${f} contratos`) : fail(`${f} sem contratos`);
}

for (const f of deliverables) {
  if (!existsSync(join(dir, f))) continue;
  const t = read(f);
  if (/hero_media_id\s+(uuid|text|int|REFERENCES)/i.test(t)) fail(`${f} usa hero_media_id em DDL`);
  if (t.includes('POST /api/v1/contents/media')) fail(`${f} cita endpoint de upload`);
  if (/media_assets/.test(t) && !/futuro|não-objetivo|fora do escopo|descartado/i.test(t))
    fail(`${f} cita media_assets sem marcar como futuro`);
  if (/\bupload de imagem\b/i.test(t) && !/não-objetivo|não vamos|sem upload|URL externa/i.test(t))
    fail(`${f} fala de upload sem declarar não-objetivo`);
}

{
  const t = read('00-PRD.md');
  /NÃO-objetivos|Não-objetivos/i.test(t) ? ok('00 non-goals') : fail('00 sem seção não-objetivos');
  /URL externa/i.test(t) ? ok('00 URL externa') : fail('00 sem decisão de URL externa');
}
if (existsSync(join(dir, '04-fase-0B-fundacao.md'))) {
  const t = read('04-fase-0B-fundacao.md');
  t.includes('hero_image_url') ? ok('04 hero_image_url') : fail('04 sem hero_image_url');
  t.includes('caption') && t.includes('credit') ? ok('04 caption+credit') : fail('04 sem caption/credit');
}

console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
process.exit(fails ? 1 : 0);
```

- [ ] **Step 2: Rodar e confirmar que falha (os 9 arquivos não existem)**

Run: `node docs/prd/verify.mjs`
Expected: `FAIL: missing 00-PRD.md` … `FAIL: missing 07-fase-3-escala.md`, exit 1. (Só `DESIGN.md` dá `ok`.)

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/verify.mjs docs/prd/DESIGN.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): harness de verificação dos invariantes do PRD"
```

---

### Task 2: `00-PRD.md` — documento mestre

**Files:**

- Create: `docs/prd/00-PRD.md`

**Interfaces:**

- Consumes: relatório §1, §5.1, §5.2, §9, §10, §11.
- Produces: índice das 5 fases que os arquivos `03`–`07` devem espelhar; lista de não-objetivos que todos os outros documentos respeitam.

- [ ] **Step 1: Escrever `00-PRD.md` com as 8 seções**

| Seção                            | Origem no relatório                                                                                                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `## 1. Visão e resumo executivo` | §1 (5 bullets, versões corrigidas: Next 15.3.2 / React 18.3.1 / Node 20)                                                                                                                  |
| `## 2. Estado atual`             | §1 + §4.1 + §4.3 (13 tabelas, `contents` 15 colunas, o que falta)                                                                                                                         |
| `## 3. Personas`                 | **novo** — 4: Leitor, Autor/comunidade, Redação (repórter/editor), Admin                                                                                                                  |
| `## 4. Objetivos`                | §7 (sequência) + §11.1 (30/60/90)                                                                                                                                                         |
| `## 5. NÃO-objetivos`            | **novo, obrigatório** — upload de imagem (URL externa apenas), app nativo, paywall na Fase 0/1, multi-idioma, `media_assets`                                                              |
| `## 6. Requisitos por fase`      | §7 tabelas — índice com link pra `03`–`07` e esforço relativo total                                                                                                                       |
| `## 7. Métricas de sucesso`      | **novo** — por fase: 0A (endpoints com limite ativo), 0B (matéria com capa e `NewsArticle` válido), 1 (fluxo completo rascunho→publicado), 2 (newsletter com opt-in), 3 (p95 de resposta) |
| `## 8. Riscos`                   | §10 (10 linhas, com coluna confiança)                                                                                                                                                     |

Regra desta tarefa: **nenhum** trecho sobre upload de imagem pode aparecer fora da seção `NÃO-objetivos`.

- [ ] **Step 2: Rodar o verificador**

Run: `node docs/prd/verify.mjs`
Expected: `ok: exists 00-PRD.md`, `ok: 00 non-goals`, `ok: 00 URL externa`; nenhum `FAIL` novo.

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/00-PRD.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): 00-PRD mestre com personas, nao-objetivos e metricas"
```

---

### Task 3: `01-arquitetura.md` — mapa e decisões

**Files:**

- Create: `docs/prd/01-arquitetura.md`

**Interfaces:**

- Consumes: relatório §3.5, §3.6, §4, §8, §7.3, §7.4.
- Produces: schema alvo (`hero_image_url`, sem `media_assets`) e ADRs que `03`–`07` citam.

- [ ] **Step 1: Escrever `01-arquitetura.md` com 6 seções**

| Seção                               | Conteúdo                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `## 1. Visão atual`                 | diagrama ASCII do relatório §3.6 (Next → models → queries → Postgres) + tabela de camadas com versões reais                                                                                                                                                                                                                                                                                                          |
| `## 2. Superfície da API`           | as 28 rotas agrupadas (relatório §3.5)                                                                                                                                                                                                                                                                                                                                                                               |
| `## 3. Schema alvo`                 | §8 **corrigido**: `contents` ganha `kind`, `subtitle`, `summary`, `section_id`, `hero_image_url` (text), `is_breaking`, `editorial_priority`, `scheduled_at`; tabelas novas `sections`, `tags`, `content_tags`, `revisions`, `corrections`, `roles`, `home_slots`, `live_posts`, `subscriptions`, `push_subscriptions`, `follows`, `source_feeds`+`ingested_items`. **`media_assets` fora — registrar como futuro.** |
| `## 4. Decisões técnicas (ADRs)`    | 5 ADRs de 1 parágrafo cada: (1) manter `rankingQueries` + `is_featured` manual; (2) separar `type='news'` da comunidade; (3) imagem por URL externa, sem upload; (4) sem fila até Fase 3 (pg-boss vs BullMQ); (5) busca `tsvector`+`pg_trgm` antes de Meilisearch                                                                                                                                                    |
| `## 5. Dependências novas por fase` | tabela fase → pacote (`otpauth`, `pg-boss`, `web-push`, …) — extrair de `03`–`07`                                                                                                                                                                                                                                                                                                                                    |
| `## 6. Padrões do repo`             | migrations `node-pg-migrate` (bin `.mjs`), teste `vitest`, commits convencionais, `git -c safe.directory=…`                                                                                                                                                                                                                                                                                                          |

- [ ] **Step 2: Rodar o verificador**

Run: `node docs/prd/verify.mjs`
Expected: `ok: exists 01-arquitetura.md`; nenhum `FAIL` novo.

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/01-arquitetura.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): 01-arquitetura com schema alvo e 5 ADRs"
```

---

### Task 4: `02-ux-ui.md` — design system + wireframes

**Files:**

- Create: `docs/prd/02-ux-ui.md`

**Interfaces:**

- Consumes: relatório §3.2 (experiência hoje), §5.2 (limitações de UI), §6.1.
- Produz: tokens, inventário de componentes e wireframes que `04`–`07` referenciam ao descrever telas novas.

- [ ] **Step 1: Escrever `02-ux-ui.md` com 6 seções**

| Seção                             | Conteúdo                                                                                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `## 1. Design system`             | tokens: cor (primária/acento/estado), tipografia (escala), spacing (escala 4/8), raio, sombra. Derivar do setup atual Tailwind do repo — **ler `tailwind.config` / CSS global antes de fixar valores**                   |
| `## 2. Inventário de componentes` | tabela componente → estado → onde vive (`pages/interface/components/…`). Incluir os já existentes (Header, Footer, SearchBox, Turnstile) e os novos (HeroCard, SectionNav, BreakingBar, EditorialBadge, CorrectionBlock) |
| `## 3. Wireframes`                | ASCII de **5 telas**: Home (manchete + destaques + em alta), Matéria (capa, linha fina, corpo, relacionados), Editor (campos novos: seção, kind, capa por URL), Painel editorial (fila de revisão), Busca                |
| `## 4. Navegação`                 | header com editorias, breadcrumb, footer                                                                                                                                                                                 |
| `## 5. Acessibilidade`            | WCAG 2.2 AA: contraste, foco, `alt` obrigatório em `hero_image`, leitor de tela                                                                                                                                          |
| `## 6. Responsividade`            | breakpoints e comportamento da manchete em mobile                                                                                                                                                                        |

Regra: wireframes em ASCII puro dentro de bloco ` ``` `, legenda de cada caixa. Nada de imagem.

- [ ] **Step 2: Rodar o verificador**

Run: `node docs/prd/verify.mjs`
Expected: `ok: exists 02-ux-ui.md`; nenhum `FAIL` novo.

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/02-ux-ui.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): 02-ux-ui com design system e 5 wireframes ASCII"
```

---

### Task 5: `03-fase-0A-divida.md`

**Files:**

- Create: `docs/prd/03-fase-0A-divida.md`

**Interfaces:**

- Consumes: relatório §5.3 (6 itens), §7 Fase 0A.
- Produce: primeiro bloco `## TRD` com DDL real (`user_totp_secrets`).

- [ ] **Step 1: Escrever com os 4 blocos obrigatórios**

`## Contexto` — por que dívida antes de feature (relatório §7 intro da Fase 0A). Tabela dos 6 itens com `arquivo:linha`.

`## TRD` — para cada um dos 6 itens: `### DDL` (só o 2FA tem: `CREATE TABLE user_totp_secrets`), `### Contratos de endpoint` (ex.: `POST /api/v1/users/me/totp/enable`), `### Arquivos` (caminhos exatos a criar/modificar — `next.config.js:67`, `Head/index.js:105`, `infra/rate-limit.js`, `.env`), `### Dependências novas` (`otpauth`), `### Critérios de aceite` (ex.: "submeter POST sem token retorna 401"; "CSP header aparece em `curl -I`").

`## Plano` — ordem das 6 tarefas, esforço relativo (0.1 / 0.1 / 0.5 / 0.1 / 0.1 / 1).

`## Auditoria` — checklist **vazio** com colunas: Item | Evidência | Status. 6 linhas (uma por item) + 3 linhas globais (rate-limit ativo em produção, Turnstile rejeitando token inválido, `curl -I` mostrando CSP).

- [ ] **Step 2: Rodar o verificador**

Run: `node docs/prd/verify.mjs`
Expected: `ok: exists 03-…`, `ok: 03-… ## Contexto/TRD/Plano/Auditoria`, `ok: 03-… DDL`, `ok: 03-… aceite`, `ok: 03-… contratos`, `ok: 03-… citation`.

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/03-fase-0A-divida.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): fase 0A dívida instalada com TRD e auditoria"
```

---

### Task 6: `04-fase-0B-fundacao.md` — **contém a decisão de imagem por URL**

**Files:**

- Create: `docs/prd/04-fase-0B-fundacao.md`

**Interfaces:**

- Consumes: relatório §7 Fase 0B (8 itens), §8, §5.2 item 10.
- Produce: schema de `hero_image_url` citado por `01-arquitetura.md` e `05`–`07`.

- [ ] **Step 1: Escrever com os 4 blocos obrigatórios**

`## Contexto` — fundação editorial antes de workflow (relatório §7.2).

`## TRD` — 8 itens do relatório §7 Fase 0B, com:

- **Editorias/tags:** `CREATE TABLE sections`, `CREATE TABLE tags`, `CREATE TABLE content_tags`, `ALTER TABLE contents ADD COLUMN section_id UUID REFERENCES sections(id)`, rota `/editoria/[slug]`.
- **Tipo de conteúdo:** `ALTER TYPE content_types_enum ADD VALUE 'news'` + `ADD COLUMN kind`.
- **Imagem por URL (decisão do usuário):** `ALTER TABLE contents ADD COLUMN hero_image_url TEXT`, `ADD COLUMN hero_image_alt TEXT`, `ADD COLUMN caption TEXT`, `ADD COLUMN credit TEXT`. Validação: `http`/`https` via Joi; sanitizer já exige (`node_modules/hast-util-sanitize/lib/schema.js:17`). **Explicitar: sem endpoint de upload, sem tabela de mídia — `media_assets` é futuro.**
- **Subtítulo/resumo:** `ADD COLUMN subtitle TEXT`, `ADD COLUMN summary TEXT`.
- **Institucionais:** páginas em `pages/`.
- **Correções:** `CREATE TABLE corrections`.
- **SEO:** JSON-LD `NewsArticle` + news sitemap.
- **LGPD:** banner de consentimento.

`## Plano` — ordem + esforço (2–3 / 1 / 2 / 1 / 1 / 1 / 1–2 / 1).

`## Auditoria` — checklist vazio: 8 itens + 3 globais ("matéria exibe capa externa em `/[user]/[slug]`", "`NewsArticle` passa no Rich Results Test", "`/sitemap.xml` retorna 200 com `lastmod`").

- [ ] **Step 2: Rodar o verificador**

Run: `node docs/prd/verify.mjs`
Expected: todos os `ok:` de `04-fase-0B-fundacao.md` incluindo `ok: 04 hero_image_url` e `ok: 04 caption+credit`; **nenhum** `FAIL` de `banned-string`.

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/04-fase-0B-fundacao.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): fase 0B fundação editorial com imagem por URL externa"
```

---

### Task 7: `05-fase-1-redacao.md`

**Files:**

- Create: `docs/prd/05-fase-1-redacao.md`

**Interfaces:**

- Consumes: relatório §7 Fase 1 (8 itens), §7.3, §7.4.
- Produce: valores de `status` novos e `home_slots` usados por `01-arquitetura.md`.

- [ ] **Step 1: Escrever com os 4 blocos obrigatórios**

`## Contexto` — workflow de redação; lembrar §7.4 (não misturar ranking com manchete).

`## TRD` — 8 itens:

- **RBAC:** estender `models/user-features.js` — tabela `roles`, features `create:content:news`, `review:content`, `publish:content`.
- **Workflow:** `ALTER TABLE contents ADD COLUMN scheduled_at TIMESTAMPTZ`; novo CHECK de `status` (valores `draft|in_review|scheduled|published|corrected|firewall|deleted` — padrão já mudou 2×, referência `1654104499933`, `1713103898124`).
- **Home builder:** `CREATE TABLE home_slots` (`slot_key`, `content_id`, `position`, `expires_at`) — **sem substituir** `queries/rankingQueries.js`.
- **Plantão:** `ADD COLUMN is_breaking BOOLEAN DEFAULT false`.
- **Liveblog:** `CREATE TABLE live_posts`.
- **Newsletter:** `CREATE TABLE subscriptions` (Resend + `@react-email/components` já em deps).
- **Web push:** `CREATE TABLE push_subscriptions` + service worker.
- **Busca:** `CREATE EXTENSION pg_trgm` + índice `tsvector`; endpoint `GET /api/v1/search`.

`## Plano` — ordem + esforço (3 / 3 / 3 / 1 / 3 / 2 / 2 / 2).

`## Auditoria` — checklist vazio: 8 itens + 3 globais ("notícia da redação não entra em 'Relevantes' por TabCoin", "agendada publica sozinha no horário", "busca devolve resultado local, não do `tabnews.com.br`").

- [ ] **Step 2: Rodar o verificador**

Run: `node docs/prd/verify.mjs`
Expected: todos os `ok:` de `05-fase-1-redacao.md`.

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/05-fase-1-redacao.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): fase 1 operação de redação com workflow e RBAC"
```

---

### Task 8: `06-fase-2-audiencia.md`

**Files:**

- Create: `docs/prd/06-fase-2-audiencia.md`

**Interfaces:**

- Consumes: relatório §7 Fase 2 (7 itens).
- Produce: `follows` e slots de anúncio citados por `07`.

- [ ] **Step 1: Escrever com os 4 blocos obrigatórios**

`## Contexto` — retenção e receita; pressupõe `section_id` da Fase 0B.

`## TRD` — 7 itens:

- **Follows:** `CREATE TABLE follows` (`user_id`, `target_type` enum `section|user`, `target_id`) + `GET /api/v1/feed`.
- **Relacionados:** query por `section_id` + sobreposição, reaproveitando `queries/rankingQueries.js`.
- **Vídeo/podcast:** `<VideoEmbed>` aceitando YouTube/Vimeo via `src` http/https (mesmo constraint do sanitizer).
- **Anúncios:** slots em layout; base já existe (`type='ad'`, `ad_tabcash_operations`).
- **Paywall:** gateway (Pix/cartão) + tabela de entitlements.
- **Métricas:** dashboard por editoria/autor sobre Umami.
- **A/B de títulos:** coluna `variant` + flag.

`## Plano` — ordem + esforço (3 / 2 / 2–4 / 2 / 4 / 2 / 2).

`## Auditoria` — checklist vazio: 7 itens + 2 globais ("usuário segue editoria e vê no feed", "paywall não bloqueia Googlebot").

- [ ] **Step 2: Rodar o verificador**

Run: `node docs/prd/verify.mjs`
Expected: todos os `ok:` de `06-fase-2-audiencia.md`.

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/06-fase-2-audiencia.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): fase 2 audiência e receita"
```

---

### Task 9: `07-fase-3-escala.md`

**Files:**

- Create: `docs/prd/07-fase-3-escala.md`

**Interfaces:**

- Consumes: relatório §7 Fase 3 (6 bullets).
- Produce: última fase; fecha o conjunto.

- [ ] **Step 1: Escrever com os 4 blocos obrigatórios**

`## Contexto` — 180 dias em diante; depende das fases anteriores.

`## TRD` — 6 itens:

- **Fila de jobs:** ADR escolhe `pg-boss` (usa o Postgres já presente; BullMQ exigiria Redis).
- **CDN/ISR:** `revalidate` no Next, headers de cache.
- **Ingestão de fontes:** `CREATE TABLE source_feeds`, `CREATE TABLE ingested_items` (`hash` p/ dedupe, `license` obrigatório).
- **Acessibilidade:** auditoria WCAG 2.2 AA.
- **Observabilidade:** logs estruturados + alertas; rate limit da API (já existe em `infra/rate-limit.js`, ativo desde 0A).
- **App/PWA:** service worker (compartilhado com push da Fase 1) + `manifest.json` já existente.

`## Plano` — ordem + esforço sem data (relatório não estimou; marcar `[Baixa]`).

`## Auditoria` — checklist vazio: 6 itens + 2 globais ("job de newsletter roda sem intervenção manual", "`lighthouse` ≥ 90 em perf/a11y/best-practices/SEO").

- [ ] **Step 2: Rodar o verificador**

Run: `node docs/prd/verify.mjs`
Expected: todos os `ok:` de `07-fase-3-escala.md`.

- [ ] **Step 3: Commit**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/07-fase-3-escala.md
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): fase 3 escala e confiança"
```

---

### Task 10: Consistência cruzada + auditoria final do conjunto

**Files:**

- Modify: `docs/prd/01-arquitetura.md` (seção 5, se as dependências mudaram)
- Modify: `docs/prd/00-PRD.md` (se o esforço total não bater)

**Interfaces:**

- Consumes: os 8 documentos das tarefas 2–9.
- Produce: conjunto fechado, `ALL PASS`.

- [ ] **Step 1: Rodar o verificador completo**

Run: `node docs/prd/verify.mjs`
Expected: `ALL PASS`, exit 0.

- [ ] **Step 2: Revisão de consistência manual (4 checagens)**

1. **Nomes de coluna** — `hero_image_url` (nunca `hero_media_id`) em `01` e `04`.
2. **Estimativas sem data** — grep por data (`202[6-9]-`, "semana de", "prazo") nos docs de fase (`03`–`07`); deve voltar vazio. Cabeçalhos `> **Data:**` de proveniência em `00`/`01`/`02`/`DESIGN` não contam como estimativa.
3. **Upload** — grep por `upload` nos 8 docs; toda ocorrência deve estar em contexto de não-objetivo/futuro.
4. **Índice do 00 bate com os arquivos** — as 5 fases listadas apontam pro caminho certo.

Run (PowerShell):

```powershell
Select-String -Path docs\prd\*.md -Pattern 'hero_media_id\s+(uuid|text|int|REFERENCES)' ; `
Select-String -Path docs\prd\0[3-7]-fase-*.md -Pattern '202[6-9]-\d\d-\d\d' ; `
Select-String -Path docs\prd\*.md -Pattern 'upload'
```

Expected: 1ª e 2ª vazias; 3ª só em contexto de não-objetivo.

- [ ] **Step 3: Commit final**

```bash
git -c safe.directory=D:/portifolios/tabnews add docs/prd/
git -c safe.directory=D:/portifolios/tabnews commit -m "docs(prd): consistência cruzada do conjunto de documentação"
```

---

## Self-Review

**1. Spec coverage** (DESIGN.md §4 metas):

- 8 arquivos em `docs/prd/` → Tarefas 2–9 ✅
- TRD com DDL + contratos + nomes de arquivo + dependências + critérios de aceite → bloco `## TRD` em cada fase, verificado por `verify.mjs` ✅
- UX/UI com spec + wireframes ASCII → Tarefa 4 ✅
- Auditoria como checklist no fim de cada fase → bloco `## Auditoria` em cada fase, verificado ✅
- DESIGN.md registrado → já existe ✅

**2. Step scan:** cada passo entrega uma coisa verificável (arquivo escrito → `verify.mjs` → commit). Nenhum passo decide nada vago.

**3. Type consistency:** `hero_image_url` usado igual em `01`, `04`, `verify.mjs`. Headings `## Contexto/TRD/Plano/Auditoria` idênticos em escopo e teste.

**4. Review Focus:** 5 falhas listadas, 4 cobertas por teste automatizado; a #4 (estimativa virar data) coberta pelo Step 2 da Tarefa 10 (grep por data).

**5. Proporção:** plano ~330 linhas vs. ~1.800 linhas de documento a produzir. Sem bloco de corpo de documento — só mapeamento de origem→destino, que é a decisão que o implementador não sozinho.
