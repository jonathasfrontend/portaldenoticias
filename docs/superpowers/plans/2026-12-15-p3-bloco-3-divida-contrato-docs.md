# P3 Bloco 3 — Dívida estrutural, contrato tipado e docs — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extrair `editorial`/`ranking` de `models/content.js` (~1,5 mil linhas) preservando comportamento, centralizar status/transições em `constants/content-status.js` (fonte única JS, validador incluído), adicionar contrato tipado frontend↔API do conteúdo editorial via JSDoc + `tsc --noEmit` (sem migrar para TS), e fechar a documentação: schema vigente, ADRs 6–10, dependências, checklist de variáveis de produção, `.env.example`/`.env` (limpeza da chave legada Turnstile), baseline Lighthouse e status do `09_PLANO_DE_CORRECAO.md`.

**Architecture:** Refactor de extração: `models/ranking.js` recebe `rankContentListByRelevance`/`getContentScore`; `models/editorial.js` recebe `validateStatusTransition`, `findEditorialQueue`, `publishScheduled` (e `findBreaking` — remover como código morto se não houver chamador, seguindo o critério da P2.3); `models/content.js` importa e **não reexporta**. `constants/content-status.js` é consumido por validador, rota editorial, `authorization.js` e modelos; SQL mantém literais. Contrato: `models/contracts/editorial.js` com `@typedef`, rota e painel anotados, `tsconfig.json` escopado e script `npm run typecheck`. Docs reconciliam o que existe (migrations 0A–3) com o PRD.

**Tech Stack:** Node 22 ESM, Joi, PostgreSQL local, TypeScript (devDependency, `noEmit`), Vitest (`unit`, `ui`, `integration`), Prettier/ESLint.

**Spec:** `docs/superpowers/specs/2026-12-15-p3-escala-gateway-stripe-design.md` (§11 dívida/contrato/docs, §12 ordem/gates)

## Global Constraints

- Host 8 GB: validar com `$env:NEXT_BUILD_CPUS='1'; npm run build` e `npm run start`; **nunca** `next dev`.
- `.env` local aponta Neon/Upstash reais: servidor/build **sempre** com `DATABASE_URL` e `UPSTASH_*` limpos quando o alvo for o Postgres local; **nunca** `migration:run`; `services:seed` só com `DATABASE_URL` limpa.
- Refactor **preserva comportamento**: sem mudar SQL/regras; suíte existente de editorial/integração é a rede de regressão; commits pequenos por etapa.
- Sem ciclo de imports: `models/editorial.js` **não** importa `models/content.js`.
- `core.autocrlf=true`: eslint + prettier antes de cada commit; commits semânticos locais; **push só com OK explícito do Jonathas**; `.superpowers/**` fora do git.
- A chave legada `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SECRET_KEY` é removida do `.env` local **sem exibir o valor**; `.env` não é rastreado.
- Nenhum segredo em docs/commits; checklist de produção lista **apenas nomes** de variáveis.

## Review Focus

1. **Status único:** `constants/content-status.js` é a única definição JS — `EDITORIAL_PANEL_STATUSES` inclui `published` (BUG-006), default da fila sem `?status` = `draft/in_review/scheduled`, transições idênticas às de `models/content.js:1322`. Teste na Task 1 (paridade de transições válidas/inválidas e permissões).
2. **Extração sem regressão:** `models/content.js` não reexporta; chamadores atualizados (rota editorial, rota/job `publish-scheduled`, PATCH de conteúdo, `jobs/index.js`, testes); `findBreaking` removido **só** se grep não achar chamador fora do export; suíte editorial verde. Tasks 2–3.
3. **Ranking:** `models/ranking.js` com `getContentScore` (publicado → score; não publicado → −10; boost < 10 min; gravidade) e ordenação desc. Teste na Task 2.
4. **Contrato:** `npm run typecheck` passa com escopo restrito; `EditorialContent`/`EditorialContentList` anotam rota e `EditorialPanel`; runtime continua Joi + `authorization.filterOutput` (sem schema novo). Task 4.
5. **Docs/env:** schema vigente com `entitlements` completo; ADRs 6–10; checklist de produção sem valores; `.env.example` coerente; `.env` local sem a variável legada; baseline e plano de correção atualizados. Task 5.

## File Structure

```
constants/content-status.js                        (novo)
models/ranking.js                                  (novo)
models/editorial.js                                (novo)
models/contracts/editorial.js                      (novo)
models/content.js                                  (modificado: blocos removidos)
models/validator.js                                (modificado: enum de constants)
models/authorization.js                            (modificado: PUBLIC_CONTENT_STATUSES)
pages/api/v1/editorial/contents/index.public.js    (modificado: constants + anotações)
pages/api/v1/contents/[username]/[slug]/index.public.js (modificado: validateStatusTransition)
pages/api/v1/jobs/publish-scheduled/index.public.js (modificado: editorial.publishScheduled)
jobs/index.js                                      (modificado: editorial.publishScheduled)
pages/interface/components/EditorialPanel/index.js (modificado: anotações JSDoc)
tsconfig.json                                      (novo)
package.json                                       (modificado: typecheck + devDeps)
.env.example / .env (local) / docs/prd/01-arquitetura.md / docs/audit/{09,10}*.md (modificados)
tests/unit/constants/content-status.test.js        (novo)
tests/unit/models/ranking.test.js                  (novo)
tests/unit/models/editorial.test.js                (novo)
```

---

### Task 1: `constants/content-status.js` + validador

**Files:**

- Create: `constants/content-status.js`
- Modify: `models/validator.js` (schema `status`, ~L339)
- Test: `tests/unit/constants/content-status.test.js` (novo)

**Interfaces:**

- Produces: `CONTENT_STATUSES` (enum exato do validador/migration), `PUBLIC_CONTENT_STATUSES = ['published','corrected']`, `EDITORIAL_PANEL_STATUSES = ['draft','in_review','scheduled','published']`, `EDITORIAL_QUEUE_STATUSES = ['draft','in_review','scheduled']`, `DELETED_STATUS = 'deleted'`, `FIREWALL_STATUS = 'firewall'`, `EDITORIAL_STATUS_TRANSITIONS` (mapa de `models/content.js:1322`).

- [ ] **Step 1: Escrever o teste**

```js
// tests/unit/constants/content-status.test.js
import {
  CONTENT_STATUSES,
  DELETED_STATUS,
  EDITORIAL_PANEL_STATUSES,
  EDITORIAL_QUEUE_STATUSES,
  EDITORIAL_STATUS_TRANSITIONS,
  FIREWALL_STATUS,
  PUBLIC_CONTENT_STATUSES,
} from 'constants/content-status.js';

describe('constants/content-status', () => {
  it('enum completo com os 7 status vigentes', () => {
    expect(CONTENT_STATUSES).toStrictEqual([
      'draft',
      'in_review',
      'scheduled',
      'published',
      'corrected',
      'deleted',
      'firewall',
    ]);
  });

  it('painel editorial inclui published (BUG-006) e exclui deleted/firewall', () => {
    expect(EDITORIAL_PANEL_STATUSES).toStrictEqual(['draft', 'in_review', 'scheduled', 'published']);
    expect(EDITORIAL_PANEL_STATUSES).not.toContain(DELETED_STATUS);
    expect(EDITORIAL_PANEL_STATUSES).not.toContain(FIREWALL_STATUS);
  });

  it('fila padrão sem ?status tem os três de trabalho', () => {
    expect(EDITORIAL_QUEUE_STATUSES).toStrictEqual(['draft', 'in_review', 'scheduled']);
  });

  it('público = published + corrected (authorization.filterOutput)', () => {
    expect(PUBLIC_CONTENT_STATUSES).toStrictEqual(['published', 'corrected']);
  });

  it('transições editoriais: nenhuma pula a revisão (TRD Fase 1)', () => {
    expect(EDITORIAL_STATUS_TRANSITIONS).toStrictEqual({
      draft: ['in_review', 'deleted'],
      in_review: ['draft', 'scheduled', 'published', 'deleted'],
      scheduled: ['published', 'deleted'],
      published: ['corrected', 'deleted'],
      corrected: ['published', 'deleted'],
    });

    for (const targets of Object.values(EDITORIAL_STATUS_TRANSITIONS)) {
      expect(targets.every((target) => CONTENT_STATUSES.includes(target))).toBe(true);
    }
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/constants/content-status.test.js` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

```js
// constants/content-status.js
// Fonte única de status de conteúdo (spec §11.1): validador, rotas e modelos
// consomem daqui. SQL pode manter literais; JS não.
export const CONTENT_STATUSES = Object.freeze([
  'draft',
  'in_review',
  'scheduled',
  'published',
  'corrected',
  'deleted',
  'firewall',
]);

export const PUBLIC_CONTENT_STATUSES = Object.freeze(['published', 'corrected']);

// Whitelist do filtro ?status= da rota editorial (aba Publicadas incluída — BUG-006).
export const EDITORIAL_PANEL_STATUSES = Object.freeze(['draft', 'in_review', 'scheduled', 'published']);

// Default da fila editorial quando não há ?status.
export const EDITORIAL_QUEUE_STATUSES = Object.freeze(['draft', 'in_review', 'scheduled']);

export const DELETED_STATUS = 'deleted';
export const FIREWALL_STATUS = 'firewall';

// Fidelidade ao TRD da Fase 1 (`05-fase-1-redacao.md` item 2).
export const EDITORIAL_STATUS_TRANSITIONS = Object.freeze({
  draft: ['in_review', 'deleted'],
  in_review: ['draft', 'scheduled', 'published', 'deleted'],
  scheduled: ['published', 'deleted'],
  published: ['corrected', 'deleted'],
  corrected: ['published', 'deleted'],
});
```

`models/validator.js`:

```js
  status: function () {
    return Joi.object({
      status: Joi.string()
        .trim()
        .valid(...CONTENT_STATUSES)
        .when('$required.status', { is: 'required', then: Joi.required(), otherwise: Joi.optional() }),
    });
  },
```

(importar `CONTENT_STATUSES` de `constants/content-status.js`.)

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS. Regressão rápida: `npx vitest run --project unit --maxWorkers=2 tests/unit/models > "$env:TEMP\vitest-models.log" 2>&1` → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add constants/content-status.js models/validator.js tests/unit/constants/content-status.test.js
git commit -m "refactor(status): fonte única de status de conteúdo em constants/content-status.js"
```

---

### Task 2: `models/ranking.js` extraído

**Files:**

- Create: `models/ranking.js`
- Modify: `models/content.js` (remover `rankContentListByRelevance` L1281–1303, `getContentScore` L1305–1317 e constantes de idade/boost; importar ranking)
- Test: `tests/unit/models/ranking.test.js` (novo)

**Interfaces:**

- Produces: `ranking.rankContentListByRelevance(contentList)` (cópia ordenada com `score` injetado) e `ranking.getContentScore(contentObject)`; usos em `content.findAll` (L267) e `content.findTree` (L1259) passam a `ranking.rankContentListByRelevance(...)`.
- Mantém: `queries/rankingQueries.js` como está.

- [ ] **Step 1: Escrever o teste**

```js
// tests/unit/models/ranking.test.js
import ranking from 'models/ranking.js';

const HOUR = 3_600_000;

function content({ status = 'published', tabcoins = 10, publishedAt = new Date() }) {
  return { status, tabcoins, published_at: publishedAt.toISOString() };
}

describe('models/ranking — getContentScore', () => {
  it('não publicado → -10', () => {
    expect(ranking.getContentScore(content({ status: 'draft' }))).toBe(-10);
    expect(ranking.getContentScore(content({ status: 'deleted' }))).toBe(-10);
  });

  it('publicado dentro do boost inicial (10 min) tem score maior que fora', () => {
    const recent = ranking.getContentScore(content({ publishedAt: new Date(Date.now() - 5 * 60_000) }));
    const older = ranking.getContentScore(content({ publishedAt: new Date(Date.now() - 2 * HOUR) }));

    expect(recent).toBeGreaterThan(older);
  });

  it('gravidade: mais idade, menos score', () => {
    const oneHour = ranking.getContentScore(content({ publishedAt: new Date(Date.now() - 1 * HOUR) }));
    const sixHours = ranking.getContentScore(content({ publishedAt: new Date(Date.now() - 6 * HOUR) }));

    expect(oneHour).toBeGreaterThan(sixHours);
  });

  it('rankContentListByRelevance ordena por score desc e injeta score', () => {
    const ranked = ranking.rankContentListByRelevance([
      content({ tabcoins: 5, publishedAt: new Date(Date.now() - 6 * HOUR) }),
      content({ tabcoins: 50, publishedAt: new Date(Date.now() - 30 * 60_000) }),
      content({ tabcoins: 10, publishedAt: new Date(Date.now() - 1 * HOUR) }),
    ]);

    expect(ranked[0].tabcoins).toBe(50);
    expect(ranked.every((item) => typeof item.score === 'number')).toBe(true);
    // Lista original não é mutada
    expect(ranked).not.toBe(ranked[0]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/ranking.test.js` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

Mover de `models/content.js` para `models/ranking.js`, sem alteração de lógica: `rankContentListByRelevance`, `getContentScore`, `ageBaseInMilliseconds`, `boostPeriodInMilliseconds`, `offset` (com os comentários originais de inspiração HN/Reddit). Export default congelado `{ rankContentListByRelevance, getContentScore }`.

`models/content.js`:

```js
import ranking from 'models/ranking.js';
// ...
results.rows = ranking.rankContentListByRelevance(contentList); // L267
// ...
node.children = ranking.rankContentListByRelevance(node.children); // L1259
```

Remover os blocos movidos. Conferir que nenhum outro símbolo local dependia deles.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/models/ranking.test.js` → PASS. Regressão: `npx vitest run --project integration --maxWorkers=2 tests/integration/api/v1/contents > "$env:TEMP\vitest-contents.log" 2>&1` → PASS (listas ordenadas).

- [ ] **Step 5: Lint + commit**

```bash
git add models/ranking.js models/content.js tests/unit/models/ranking.test.js
git commit -m "refactor(ranking): extrai ranking de relevância para models/ranking.js"
```

---

### Task 3: `models/editorial.js` extraído + chamadores atualizados

**Files:**

- Create: `models/editorial.js`
- Modify: `models/content.js`, `pages/api/v1/editorial/contents/index.public.js`, `pages/api/v1/contents/[username]/[slug]/index.public.js` (L175), `pages/api/v1/jobs/publish-scheduled/index.public.js`, `jobs/index.js`
- Test: `tests/unit/models/editorial.test.js` (novo) + suíte editorial/integração como rede

**Interfaces:**

- Produces: `editorial.validateStatusTransition(oldContent, newContent, user)`, `editorial.findEditorialQueue(statuses)`, `editorial.publishScheduled(options)`; `findBreaking` **só** se houver chamador (verificar com grep; hoje não há chamador fora do export → remover como código morto, registrando a decisão).
- Produces: rota editorial usa `EDITORIAL_PANEL_STATUSES` (whitelist do `?status=`) e `EDITORIAL_QUEUE_STATUSES` (default) de `constants/content-status.js`; `content.update` chama `editorial.validateStatusTransition`.
- Restrição: `models/editorial.js` importa `constants/content-status.js`, `infra/database.js`, `models/authorization.js`, `errors` — **nunca** `models/content.js`.

- [ ] **Step 1: Escrever o teste unitário de transições**

```js
// tests/unit/models/editorial.test.js
import editorial from 'models/editorial.js';
import { EDITORIAL_STATUS_TRANSITIONS } from 'constants/content-status.js';

const author = (id = 'autor-1') => ({ id, features: ['create:content:news'] });
const editor = (id = 'editor-1') => ({ id, features: ['create:content:news', 'review:content'] });
const publisher = (id = 'pub-1') => ({ id, features: ['create:content:news', 'review:content', 'publish:content'] });

describe('models/editorial — validateStatusTransition', () => {
  const oldContent = { status: 'in_review', owner_id: 'autor-1' };

  it('aceita cada transição declarada para a redação', () => {
    for (const [from, targets] of Object.entries(EDITORIAL_STATUS_TRANSITIONS)) {
      for (const to of targets) {
        expect(() =>
          editorial.validateStatusTransition(
            { status: from, owner_id: 'autor-1' },
            { status: to, type: 'news' },
            publisher(),
          ),
        ).not.toThrow();
      }
    }
  });

  it('rejeita transição fora do mapa com 422', () => {
    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'scheduled', type: 'news' }, editor()),
    ).toThrow(expect.objectContaining({ statusCode: 422 }));

    expect(() =>
      editorial.validateStatusTransition(
        { status: 'draft', owner_id: 'autor-1' },
        { status: 'published', type: 'news' },
        author(),
      ),
    ).toThrow(expect.objectContaining({ statusCode: 422 }));
  });

  it('autor só move draft→in_review; editor aprova in_review→published/scheduled', () => {
    expect(() =>
      editorial.validateStatusTransition(
        { status: 'draft', owner_id: 'autor-1' },
        { status: 'in_review', type: 'news' },
        author(),
      ),
    ).not.toThrow();

    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'published', type: 'news' }, editor()),
    ).not.toThrow();

    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'published', type: 'news' }, author()),
    ).toThrow(expect.objectContaining({ statusCode: 422 }));
  });

  it('fluxo comunitário (type content) e same-status não passam pelo workflow', () => {
    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'published', type: 'content' }, author()),
    ).not.toThrow();

    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'in_review', type: 'news' }, author()),
    ).not.toThrow();
  });

  it('deleted e usuário sem vínculo editorial mantêm fluxo atual', () => {
    expect(() =>
      editorial.validateStatusTransition(
        { status: 'published', owner_id: 'x' },
        { status: 'deleted', type: 'news' },
        null,
      ),
    ).not.toThrow();

    expect(() =>
      editorial.validateStatusTransition(
        { status: 'draft', owner_id: 'x' },
        { status: 'published', type: 'news' },
        { id: 'sem-vinculo', features: [] },
      ),
    ).not.toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/editorial.test.js` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

Mover de `models/content.js` para `models/editorial.js`, sem mudança de lógica:

- `validateStatusTransition` (L1332–1379) — importa `authorization` e `EDITORIAL_STATUS_TRANSITIONS` de `constants/content-status.js`;
- `findEditorialQueue` (L1424–1470) — default do parâmetro passa a `[...EDITORIAL_QUEUE_STATUSES]`;
- `publishScheduled` (L1472–1508);
- `findBreaking` (L1381–1422) — **grep primeiro**: `git grep -n "content\.findBreaking\|findBreaking" -- "*.js" ":!docs" ":!node_modules"`; se nenhum chamador além do export → remover (decisão registrada no commit), senão mover junto.

`models/content.js`:

- `update` (L823): `editorial.validateStatusTransition(oldContent, newContent, options.user);`
- Remover blocos movidos e as entradas `findBreaking`, `findEditorialQueue`, `publishScheduled`, `validateStatusTransition` do export; **sem reexportar**.

Chamadores:

```js
// pages/api/v1/editorial/contents/index.public.js
import editorial from 'models/editorial.js';
import { EDITORIAL_PANEL_STATUSES, EDITORIAL_QUEUE_STATUSES } from 'constants/content-status.js';

// whitelist (getValidationHandler):
if (cleanValues.status && !EDITORIAL_PANEL_STATUSES.includes(cleanValues.status)) {
  /* 422 igual */
}
// default (getHandler):
const statuses = request.query.status ? [request.query.status] : [...EDITORIAL_QUEUE_STATUSES];
const editorialContents = await editorial.findEditorialQueue(statuses);
```

```js
// pages/api/v1/contents/[username]/[slug]/index.public.js (L175)
import editorial from 'models/editorial.js';
editorial.validateStatusTransition(contentToBeUpdated, filteredBodyValues, userTryingToPatch);
```

```js
// pages/api/v1/jobs/publish-scheduled/index.public.js + jobs/index.js
import editorial from 'models/editorial.js';
const publishedContents = await editorial.publishScheduled();
```

- [ ] **Step 4: Rodar e ver passar**

```powershell
npx vitest run --project unit --maxWorkers=2 tests/unit/models/editorial.test.js > "$env:TEMP\vitest-editorial-unit.log" 2>&1
$env:DATABASE_URL=''; $env:UPSTASH_REDIS_REST_URL=''; $env:UPSTASH_REDIS_REST_TOKEN=''
npx vitest run --project integration --maxWorkers=2 tests/integration/api/v1/contents/editorial-fields.test.js tests/integration/api/v1/fase-1.test.js > "$env:TEMP\vitest-editorial-int.log" 2>&1
```

→ PASS nos dois.

- [ ] **Step 5: Lint + commit**

```bash
git add models/editorial.js models/content.js pages/api/v1/editorial/contents/index.public.js "pages/api/v1/contents/[username]/[slug]/index.public.js" pages/api/v1/jobs/publish-scheduled/index.public.js jobs/index.js tests/unit/models/editorial.test.js
git commit -m "refactor(editorial): extrai fila, transições e publicação agendada para models/editorial.js"
```

---

### Task 4: Contrato tipado (JSDoc + `tsc --noEmit`)

**Files:**

- Create: `models/contracts/editorial.js`, `tsconfig.json`
- Modify: `pages/api/v1/editorial/contents/index.public.js`, `pages/interface/components/EditorialPanel/index.js`, `package.json` (script + devDeps)
- Test: gate `npm run typecheck` (sem teste unitário — é checagem estática)

**Interfaces:**

- Produces: `npm run typecheck` = `tsc --noEmit` passando sobre o escopo do contrato/rota/painel.
- Produces: `@typedef EditorialStatus`, `ContentKind`, `EditorialContent`, `EditorialContentList` em `models/contracts/editorial.js`; rota anota a saída; `EditorialPanel` anota os dados consumidos (mesmo tipo importado via JSDoc).
- Mantém: validação de execução continua Joi + `authorization.filterOutput`.
- Nota do builder (spec §14): se o grafo transitive do `allowJs` explodir em erros fora do escopo, usar `checkJs: false` + comentário `// @ts-check` nos três arquivos anotados e registrar a decisão para o ADR-8.

- [ ] **Step 1: Instalar typescript (devDependency) e criar tsconfig**

```bash
npm install --save-dev --save-exact typescript @types/node @types/react
node -e "console.log(require('./node_modules/typescript/package.json').version)"  # registrar a versão instalada
```

```json
// tsconfig.json
{
  "compilerOptions": {
    "allowJs": true,
    "checkJs": true,
    "noEmit": true,
    "strict": true,
    "skipLibCheck": true,
    "module": "NodeNext",
    "moduleResolution": "nodenext",
    "target": "es2022",
    "baseUrl": ".",
    "types": [],
    "paths": {
      "@/*": ["pages/interface/components/*"]
    }
  },
  "include": [
    "models/contracts/editorial.js",
    "pages/api/v1/editorial/contents/index.public.js",
    "pages/interface/components/EditorialPanel/index.js"
  ]
}
```

`package.json`: `"typecheck": "tsc --noEmit"` em `scripts`.

- [ ] **Step 2: Escrever o contrato**

```js
// models/contracts/editorial.js
/**
 * Contrato frontend↔API do conteúdo editorial (spec §11.2). Fonte de tipos
 * apenas — a validação de execução continua no Joi (models/validator.js) e no
 * authorization.filterOutput.
 *
 * Campos espelham o SELECT de `findEditorialQueue` + output de
 * `authorization.filterOutput` para `read:content:list`; conferir o SELECT
 * real no momento da implementação e listar exatamente os campos devolvidos.
 *
 * @typedef {'draft'|'in_review'|'scheduled'|'published'} EditorialStatus
 * @typedef {'news'|'analysis'|'opinion'|'tutorial'} ContentKind
 *
 * @typedef {object} EditorialContent
 * @property {string} id
 * @property {string} owner_id
 * @property {string} owner_username
 * @property {string|null} section_id
 * @property {string} slug
 * @property {string} title
 * @property {string} body
 * @property {EditorialStatus} status
 * @property {'content'|'news'|'ad'} type
 * @property {ContentKind|null} kind
 * @property {string|null} subtitle
 * @property {string|null} summary
 * @property {string|null} source_url
 * @property {string|null} hero_image_url
 * @property {string|null} hero_image_alt
 * @property {string|null} caption
 * @property {string|null} variant
 * @property {boolean} [is_live]
 * @property {boolean} [breaking]
 * @property {string|null} [editorial_priority]
 * @property {string|null} [scheduled_at]
 * @property {string|null} [published_at]
 * @property {string} updated_at
 * @property {string} created_at
 * @property {string|null} [deleted_at]
 * @property {number} [tabcoins]
 * @property {number} [children_deep_count]
 *
 * @typedef {EditorialContent[]} EditorialContentList
 */

export {};
```

- [ ] **Step 3: Anotar rota e painel**

```js
// pages/api/v1/editorial/contents/index.public.js
/** @type {import('models/contracts/editorial.js').EditorialContentList} */
let editorialContents;
editorialContents = await editorial.findEditorialQueue(statuses);
// ...
const secureOutputValues = /** @type {import('models/contracts/editorial.js').EditorialContentList} */ (
  authorization.filterOutput(userTryingToGet, 'read:content:list', editorialContents)
);

return response.status(200).json(secureOutputValues);
```

```js
// pages/interface/components/EditorialPanel/index.js (topo do componente)
/** @type {import('models/contracts/editorial.js').EditorialContentList} */
const queueContents = queue?.body ?? [];
/** @type {import('models/contracts/editorial.js').EditorialContentList} */
const publishedContents = publishedQueue?.body ?? [];
```

(substituir os usos de `queue?.body ?? []`/`publishedQueue?.body ?? []` em `contentsByStatus` pelas variáveis anotadas.)

- [ ] **Step 4: Rodar o typecheck e fechar os erros do escopo**

```powershell
npm run typecheck
```

→ 0 erros. Ajustar anotações (não o código de execução) até limpar; erros vindos de arquivos fora do escopo indicam `include` largo demais ou o fallback `// @ts-check` da nota do builder.

- [ ] **Step 5: Lint + commit**

```bash
git add models/contracts/editorial.js tsconfig.json package.json package-lock.json pages/api/v1/editorial/contents/index.public.js pages/interface/components/EditorialPanel/index.js
git commit -m "feat(contrato): contrato editorial tipado (JSDoc + tsc --noEmit)"
```

---

### Task 5: Docs, `.env.example`, checklist de produção e `.env` local

**Files:**

- Modify: `docs/prd/01-arquitetura.md`, `.env.example`, `docs/audit/10_LIGHTHOUSE_BASELINE.md`, `docs/audit/09_PLANO_DE_CORRECAO.md`, `.env` (local, não rastreado)

**Interfaces:**

- Produces: §3 schema vigente reconciliado (migrations 0A–3, incluindo `entitlements` completo: `plan`, `provider`, `provider_ref`, `started_at`, `expires_at`, `revoked_at`, unique `(provider, provider_ref)`; e `user_totp_recovery_codes`, `follows`, `roles`, `home_slots`, `live_posts`, `subscriptions`, `push_subscriptions`, `revisions`, `source_feeds`, `ingested_items`, `sections`/`tags`/`content_tags`/`corrections`), §4 ADR-6 a ADR-10, §5 dependências atualizadas, nova seção "Checklist de variáveis de produção" (só nomes, sem valores).

- [ ] **Step 1: Reconciliar o schema**

Ler `infra/migrations/` (lista de arquivos 0A→3) e gerar a lista de tabelas/colunas reais; comparar com o §3 atual e reescrever como "Schema vigente" (remover do "alvo" o que virou real; apontar tabela/coluna ↔ migration de origem). Fonte: `docker exec postgres-dev psql -U postgres -d postgres_dev -c "\dt"` para conferência.

- [ ] **Step 2: Escrever os ADRs 6–10**

Estrutura no padrão dos ADR-1..5 (Contexto → Decisão → Consequências):

- **ADR-6 — Billing via Stripe sem SDK:** REST/fetch + `node:crypto`; Checkout Session `mode=subscription` com metadata em `subscription_data` e `Idempotency-Key` determinística por usuário/plano/dia UTC; webhook `stripe-signature` (HMAC-SHA256, tolerância 300 s); entitlement nasce só no webhook (`invoice.paid`); upsert com `GREATEST` e `revoked_at` pegajoso; tombstone para ordem invertida; reembolso **total** revoga e parcial ignora — operador cancela a subscription no painel Stripe no fluxo de reembolso (runbook: reembolso total → revogar entitlement → cancelar subscription; nova subscription gera `provider_ref` novo); 409 para checkout com assinatura ativa; eventos externos/desconhecidos → 200 ignorado; `dev` bloqueado em produção (checkout e webhook); `STRIPE_API_BASE_URL` só local.
- **ADR-7 — CSP:** decisão do Bloco 2 com a evidência (hashes/remoção **ou** manutenção justificada); `style-src` mantém `'unsafe-inline'` (styled-components); sem nonce/SSR e por quê.
- **ADR-8 — Contrato tipado JSDoc+`tsc`:** escopo restrito (contrato/rota/painel), `noEmit`; por que não migrar o repo para TS (custo/migração vs. benefício localizado).
- **ADR-9 — Broadcast de push via job pg-boss:** rota 202, lotes/concorrência, at-least-once (duplicação possível em retry é trade-off aceito e documentado); motivo de não fazer na request.
- **ADR-10 — Rate limit Upstash por `RATE_LIMITS`:** fail-closed só em rotas sensíveis configuradas (503), fail-open nas gerais; ativação depende de configuração de produção (SEC-008).

- [ ] **Step 3: Dependências e checklist de produção**

§5 atualizado: Stripe **sem** SDK novo; pg-boss já existente; `typescript`/tipos como devDependency; Upstash; Turnstile/SMTP (conta externa). Nova seção "Checklist de variáveis de produção" — tabela por grupo, só nomes:

| Grupo           | Variáveis                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Banco           | `DATABASE_URL` ou `POSTGRES_*`                                                                                                                         |
| Billing         | `BILLING_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL` (`STRIPE_API_VERSION` opcional) |
| Turnstile       | `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY` (de **produção**, não a de teste) e `TURNSTILE_SECRET_KEY`                                                 |
| SMTP/Newsletter | `EMAIL_*`, `NEWSLETTER_FROM`                                                                                                                           |
| Rate limit      | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMITS` (**obrigatório** com `rateLimitPaths`)                                             |
| Jobs            | `CRON_SECRET`, `JOBS_TZ`, crons `*_CRON`, worker em execução (MISS-015)                                                                                |
| Segurança       | `TOTP_ENCRYPTION_KEY`, VAPID (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`)                                                                      |
| Observabilidade | `AXIOM_*`, `ALERT_WEBHOOK_URL` (MISS-016)                                                                                                              |

- [ ] **Step 4: `.env.example` + limpeza do `.env` local (sem exibir valor)**

Conferir comentários de produção (Turnstile de produção, SMTP/`NEWSLETTER_FROM`, `RATE_LIMITS` obrigatório, Stripe). Remover a linha legada do `.env` local sem imprimir o valor:

```powershell
node -e "const fs=require('fs');const lines=fs.readFileSync('.env','utf8').split(/\r?\n/).filter(l=>!l.trim().startsWith('NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SECRET_KEY='));fs.writeFileSync('.env',lines.join('\n'))"
node -e "const fs=require('fs');console.log('legado', fs.readFileSync('.env','utf8').split(/\r?\n/).some(l=>l.trim().startsWith('NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SECRET_KEY=')) ? 'presente' : 'ausente')"
# conferir que o código lê apenas TURNSTILE_SECRET_KEY:
git grep -n "TURNSTILE_SECRET_KEY" -- "*.js" "*.mjs"
```

- [ ] **Step 5: Baseline e plano de correção**

`docs/audit/10_LIGHTHOUSE_BASELINE.md`: consolidar seção pós-P3 final (números do gate do Bloco 2/3). `docs/audit/09_PLANO_DE_CORRECAO.md`: marcar itens P3 entregues (push em fila, LCP/TBT/bundle, extração editorial/ranking, status único, contrato tipado, CSP, docs/ADRs) e listar pendências externas: credenciais Stripe, hospedagem/worker (MISS-015), chaves de produção Turnstile/SMTP, alertas (MISS-016), ativação `RATE_LIMITS` em produção.

- [ ] **Step 6: Lint + commit**

```bash
git add docs/prd/01-arquitetura.md .env.example docs/audit/10_LIGHTHOUSE_BASELINE.md docs/audit/09_PLANO_DE_CORRECAO.md
git commit -m "docs(p3): schema vigente, ADRs 6-10, checklist de produção e status da fase"
```

---

### Task 6: Gate final do P3

**Files:** nenhum (validação).

- [ ] **Step 1: Suíte completa**

```powershell
$env:DATABASE_URL=''; $env:UPSTASH_REDIS_REST_URL=''; $env:UPSTASH_REDIS_REST_TOKEN=''
npm run lint
npm run typecheck
npx vitest run --project unit --maxWorkers=2 > "$env:TEMP\vitest-unit.log" 2>&1
npx vitest run --project ui --maxWorkers=2 > "$env:TEMP\vitest-ui.log" 2>&1
npx vitest run --project integration --maxWorkers=2 > "$env:TEMP\vitest-integration.log" 2>&1
```

Todos PASS (baseline T20 66 arquivos/715 passed + 2 skipped, mais os novos dos 3 blocos).

- [ ] **Step 2: Build + smoke das jornadas**

```powershell
$env:DATABASE_URL=''; $env:UPSTASH_REDIS_REST_URL=''; $env:UPSTASH_REDIS_REST_TOKEN=''
$env:NEXT_BUILD_CPUS='1'
npm run build
npm run start
```

Smoke: home, busca, matéria, paywall (não assinante → teaser; assinante → completo), `/assinatura` dev e mensagem stripe sem chave, painel editorial (3 abas + publicadas), `/conta/seguranca`, `/status`. Console limpo.

- [ ] **Step 3: Lighthouse final + seed**

`npm run lighthouse` (números finais no doc); `$env:DATABASE_URL=''; npm run services:seed` ao final.

- [ ] **Step 4: Conferência de fechamento**

Working tree só com os arquivos esperados (`git status --short`); nenhum `.superpowers/**` commitado; nenhum segredo em diff; **nenhum push** (esperar OK explícito do Jonathas); Neon intocado. Atualizar work state (claude-mem) com o fechamento do P3 e pendências externas restantes.
