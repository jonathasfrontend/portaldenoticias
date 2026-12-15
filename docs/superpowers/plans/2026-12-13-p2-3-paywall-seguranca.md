# P2.3 — Paywall server-side, 2FA e endurecimentos — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o paywall valer algo (texto premium fora do HTML/API pública), endurecer o 2FA (segredo no servidor, cifrado, recuperação, tela) e fechar SEC-010/012/013/014/015, ARCH-005/006 e o baseline de Lighthouse.

**Architecture:** O corte do paywall vive em `models/paywall.js` e é aplicado dentro de `authorization.filterOutput`, cobrindo página estática, API e listas de uma vez; o assinante busca o restante numa rota autenticada. O 2FA passa a gerar segredo no servidor, cifrar com AES-256-GCM, limitar tentativas no Postgres e emitir códigos de recuperação de uso único. Endurecimentos e deduplicações são tarefas isoladas por arquivo.

**Tech Stack:** Next.js 15 pages router, Node 22, PostgreSQL (node-pg-migrate), Joi, otpauth, bcryptjs, Upstash (opcional), SWR, Vitest (projetos `unit`, `ui`, `integration`), Lighthouse.

**Spec:** `docs/superpowers/specs/2026-12-13-p2-3-paywall-seguranca-design.md`

## Global Constraints

- Validar build com `$env:NEXT_BUILD_CPUS='1'; npm run build`; **nunca** rodar `next dev` nesta máquina (8 GB).
- Suíte de integração exige `next start` no ar; ela **zera o banco local** (`dropAllTables`) — rodar `npm run services:seed` ao final.
- Nunca rodar `migration:run` durante a suíte de testes. Migrations no Neon só com OK explícito do Jonathas.
- Comandos de teste: `npx vitest run --project unit`, `--project ui`, `--project integration` (o projeto é selecionado pelo `vitest.config.mjs`).
- `core.autocrlf=true`: rodar `npx eslint <arquivos> --max-warnings 0` e `npx prettier --check <arquivos>` antes de cada commit.
- Mensagens de erro em PT-BR, com `message`, `action` e `errorLocationCode` no padrão `CONTROLLER:...` / `MODEL:...`.
- Nenhum segredo em código, log, resposta ou commit. `TOTP_ENCRYPTION_KEY` nunca é ecoada.
- Migrations são aditivas; nenhum `drop` de dados de usuário.
- Preview do paywall: 3 parágrafos (`PREVIEW_PARAGRAPHS = 3`).

## Review Focus

1. **Cookie de sessão inválido numa leitura pública:** `GET /api/v1/contents/[username]/[slug]` com `session_id` expirado deve responder 200 com preview, nunca 401. Teste na Task 9.
2. **Analysis em lista:** `/pagina`, `/recentes/pagina`, busca e feed não podem devolver o `body` completo de `kind: analysis`. Teste nas Tasks 8 e 11.
3. **Assinante na matéria:** com entitlement ativo, o leitor recebe o texto completo via `/full`; sem entitlement, 403 e teaser. Testes nas Tasks 9, 10 e 11.
4. **Login com 2FA:** campo de código aparece quando exigido; código de recuperação funciona uma única vez; a segunda tentativa falha. Testes nas Tasks 15 e 16.
5. **Logout após ler matéria premium:** o texto completo não pode continuar visível no dispositivo (SWR limpo, cache do SW limpo, navegação). Teste na Task 5.

---

## Bloco A — Endurecimentos SEC

### Task 1: SEC-013 — cookie de sessão com `sameSite` explícito

**Files:**

- Modify: `models/session.js:25-35`, `models/session.js:79-89`
- Test: `tests/unit/models/session.test.js` (novo)

**Interfaces:**

- Produces: `session.setSessionIdCookieInResponse(token, response)` e `session.clearSessionIdCookie(response)` inalterados, agora com `SameSite=Lax`.

- [ ] **Step 1: Escrever o teste**

```js
import session from 'models/session.js';

function createFakeResponse() {
  const headers = {};
  return {
    getHeaders: () => headers,
    setHeader: (name, value) => {
      headers[name.toLowerCase()] = value;
    },
  };
}

test('setSessionIdCookieInResponse define SameSite=Lax', () => {
  const response = createFakeResponse();
  session.setSessionIdCookieInResponse('token-fake', response);
  expect(response.getHeaders()['set-cookie'][0]).toContain('SameSite=Lax');
});

test('clearSessionIdCookie define SameSite=Lax', () => {
  const response = createFakeResponse();
  session.clearSessionIdCookie(response);
  expect(response.getHeaders()['set-cookie'][0]).toContain('SameSite=Lax');
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/session.test.js` → FAIL (header sem `SameSite`).

- [ ] **Step 3: Implementar**

Adicionar `sameSite: 'lax',` nas duas chamadas `cookie.serialize('session_id', ...)`.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/models/session.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add models/session.js tests/unit/models/session.test.js
git commit -m "fix(sec): define SameSite=Lax explícito no cookie de sessão (SEC-013)"
```

---

### Task 2: SEC-010 — push não pode ser reatribuído entre usuários

**Files:**

- Modify: `models/push-subscription.js:44-70`
- Test: `tests/integration/api/v1/push/subscriptions/post.test.js` (novo)

**Interfaces:**

- Consumes: rota `POST /api/v1/push/subscriptions` (já existe, exige `read:session`).
- Produces: `createOrUpdate(...)` lança `ConflictError` (409) quando o `endpoint` pertence a outro usuário.

- [ ] **Step 1: Escrever o teste de integração**

```js
import { randomUUID } from 'node:crypto';

import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

async function createUserWithSession() {
  const user = await orchestrator.createUser({ email: `push-${randomUUID()}@example.com`, password: 'ValidPassword' });
  await orchestrator.activateUser(user);
  const sessionObject = await orchestrator.createSession(user);
  return { user, sessionObject };
}

test('não permite que outro usuário assuma um endpoint existente', async () => {
  const first = await createUserWithSession();
  const second = await createUserWithSession();
  const endpoint = `https://push.example.com/${randomUUID()}`;
  const subscription = { endpoint, p256dh: 'p256dh-key', push_auth: 'auth-key' };

  const firstPost = await fetch(`${orchestrator.webserverUrl}/api/v1/push/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: `session_id=${first.sessionObject.token}` },
    body: JSON.stringify(subscription),
  });
  expect(firstPost.status).toBe(201);

  const secondPost = await fetch(`${orchestrator.webserverUrl}/api/v1/push/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: `session_id=${second.sessionObject.token}` },
    body: JSON.stringify(subscription),
  });
  expect(secondPost.status).toBe(409);
  const body = await secondPost.json();
  expect(body.error_location_code).toBe('MODEL:PUSH_SUBSCRIPTION:CREATE_OR_UPDATE:ENDPOINT_OWNED_BY_ANOTHER_USER');

  const firstRepost = await fetch(`${orchestrator.webserverUrl}/api/v1/push/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: `session_id=${first.sessionObject.token}` },
    body: JSON.stringify(subscription),
  });
  expect(firstRepost.status).toBe(201);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Servidor de teste no ar; `npx vitest run --project integration tests/integration/api/v1/push/subscriptions/post.test.js` → FAIL (segundo POST devolve 201).

- [ ] **Step 3: Implementar**

No `ON CONFLICT (endpoint) DO UPDATE`, adicionar `WHERE push_subscriptions.user_id = EXCLUDED.user_id`. Se `results.rows.length === 0`, lançar `ConflictError` com a mensagem `Este endpoint de push já está registrado por outro usuário.` e o `errorLocationCode` acima.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project integration tests/integration/api/v1/push/subscriptions/post.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add models/push-subscription.js tests/integration/api/v1/push/subscriptions/post.test.js
git commit -m "fix(sec): impede reatribuição de inscrição push entre usuários (SEC-010)"
```

---

### Task 3: SEC-012 — extração de IP fail-closed em self-host

**Files:**

- Modify: `models/ip.js:15-30`
- Modify: `.env.example`
- Test: `tests/unit/models/ip.test.js` (novo)

**Interfaces:**

- `ip.extractFromRequest(request)` inalterado. Nova env `TRUSTED_PROXIES` (CSV de CIDRs).
- Fora de serverless: só confia em `x-forwarded-for` quando `request.socket.remoteAddress` pertence a `TRUSTED_PROXIES`; senão retorna o peer.

- [ ] **Step 1: Escrever o teste**

```js
import ip from 'models/ip.js';

function createRequest({ forwardedFor, remoteAddress = '203.0.113.9' }) {
  return { headers: { 'x-forwarded-for': forwardedFor }, socket: { remoteAddress } };
}

test('sem TRUSTED_PROXIES, ignora x-forwarded-for e usa o peer', () => {
  delete process.env.TRUSTED_PROXIES;
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7' }))).toBe('203.0.113.9');
});

test('com peer na lista, usa o último IP de x-forwarded-for', () => {
  process.env.TRUSTED_PROXIES = '203.0.113.0/24';
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7, 198.51.100.8' }))).toBe('198.51.100.8');
  delete process.env.TRUSTED_PROXIES;
});

test('peer fora da lista continua sendo o IP confiável', () => {
  process.env.TRUSTED_PROXIES = '10.0.0.0/8';
  expect(ip.extractFromRequest(createRequest({ forwardedFor: '198.51.100.7' }))).toBe('203.0.113.9');
  delete process.env.TRUSTED_PROXIES;
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/ip.test.js` → FAIL nos dois primeiros casos.

- [ ] **Step 3: Implementar**

Normalizar o peer (`::ffff:` e `::1`) **antes** da checagem; `getTrustedProxies()` lê e cacheia `process.env.TRUSTED_PROXIES`; helper `isTrustedPeer(peer)` usa `isInSubnet`. No ramo não-serverless, usar `x-forwarded-for` apenas quando `isTrustedPeer(peer)`.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/models/ip.test.js` → PASS.

- [ ] **Step 5: Documentar e commitar**

Adicionar em `.env.example`: `TRUSTED_PROXIES=` com comentário `# CSV de CIDRs de proxies confiáveis (self-host). Vazio = não confiar em X-Forwarded-For.`

```bash
git add models/ip.js .env.example tests/unit/models/ip.test.js
git commit -m "fix(sec): extração de IP fail-closed em self-host (SEC-012)"
```

---

### Task 4: SEC-015 — `provider` com enum fechado

**Files:**

- Modify: `models/validator.js:1303-1312` (schema `provider`) e o `billing_webhook` (~linha 1280)
- Test: `tests/unit/models/validator.test.js`

**Interfaces:**

- `validator({ provider: 'x' }, { provider: 'optional' })` rejeita fora de `['dev']`.
- `validator({ billing_webhook: {...} }, { billing_webhook: 'required' })` rejeita `provider` fora de `['dev']`.
- Fonte da verdade continua em `models/billing.js` (`SUPPORTED_PROVIDERS`); ao integrar gateway real, atualizar os dois pontos.

- [ ] **Step 1: Escrever os testes**

```js
test('provider fora da lista suportada é rejeitado', () => {
  expect(() => validator({ provider: 'paypal' }, { provider: 'optional' })).toThrow(ValidationError);
});

test('provider dev é aceito', () => {
  expect(validator({ provider: 'dev' }, { provider: 'optional' }).provider).toBe('dev');
});

test('webhook com provider desconhecido é rejeitado', () => {
  expect(() =>
    validator(
      {
        billing_webhook: {
          event_type: 'subscription.paid',
          provider: 'paypal',
          provider_ref: 'ref-1',
          user_id: '00000000-0000-4000-8000-000000000000',
          plan: 'monthly',
        },
      },
      { billing_webhook: 'required' },
    ),
  ).toThrow(ValidationError);
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/validator.test.js` → FAIL.

- [ ] **Step 3: Implementar**

Trocar `Joi.string().trim().max(40)` por `Joi.string().trim().valid('dev')` nos dois schemas.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/models/validator.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add models/validator.js tests/unit/models/validator.test.js
git commit -m "fix(sec): restringe provider de cobrança ao enum suportado (SEC-015)"
```

---

### Task 5: SEC-014 — service worker não cacheia rotas de conta; logout limpa tudo

**Files:**

- Modify: `public/sw.js` (fetch handler + message listener)
- Create: `pages/interface/hooks/useUser/clear-session.js`
- Modify: `pages/interface/hooks/useUser/index.js:75-88`
- Test: `tests/unit/interface/hooks/clear-session.test.js` (novo)

**Interfaces:**

- Produces: `clearClientSession({ mutateFn, swController })` — limpa SWR (`mutateFn(() => true, undefined, { revalidate: false })`) e envia `{ type: 'CLEAR_CACHE' }` ao `swController`.
- `logout` chama `clearClientSession({ mutateFn: mutate, swController: navigator.serviceWorker?.controller })`, depois `router.replace('/login')`.
- SW ignora cache para navegações com prefixo `/api/`, `/login`, `/cadastro`, `/painel`, `/conta`, `/perfil`, `/assinatura`, `/recuperar-senha`, `/mudar-senha`.

- [ ] **Step 1: Escrever o teste**

```js
import { clearClientSession } from 'pages/interface/hooks/useUser/clear-session.js';

test('limpa o cache SWR sem revalidar', () => {
  const mutateFn = vi.fn();
  clearClientSession({ mutateFn, swController: null });
  expect(mutateFn).toHaveBeenCalledWith(expect.any(Function), undefined, { revalidate: false });
});

test('pede ao service worker para limpar o cache', () => {
  const postMessage = vi.fn();
  clearClientSession({ mutateFn: vi.fn(), swController: { postMessage } });
  expect(postMessage).toHaveBeenCalledWith({ type: 'CLEAR_CACHE' });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/hooks/clear-session.test.js` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

`clear-session.js` exporta a função pura descrita. Em `useUser.logout`, importar `mutate` de `swr` e `useRouter`, chamar `clearClientSession` e `router.replace('/login')` após status 200. No `sw.js`: lista `NO_CACHE_PREFIXES`, checagem em `networkFirstNavigation` (se prefixo casar, `return fetch(request)` sem cachear); listener `message` com `CLEAR_CACHE` executando `caches.delete(RUNTIME_CACHE)`.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project ui tests/unit/interface/hooks/clear-session.test.js` → PASS.

- [ ] **Step 5: Verificação manual do SW e commit**

Com `npm run build && npm run start`: abrir DevTools → Application → Service Workers; navegar por `/painel` e conferir que a rota não aparece em Cache Storage; deslogar e conferir que `RUNTIME_CACHE` sumiu.

```bash
git add public/sw.js pages/interface/hooks/useUser/clear-session.js pages/interface/hooks/useUser/index.js tests/unit/interface/hooks/clear-session.test.js
git commit -m "fix(sec): SW sem cache de rotas de conta e logout limpando SWR/SW (SEC-014)"
```

---

### Task 6: SEC-011 — registrar correção já existente no catálogo

**Files:**

- Modify: `docs/audit/06_AUDITORIA_SEGURANCA.md` (entrada SEC-011)
- Modify: `docs/audit/09_PLANO_DE_CORRECAO.md` (status da P2.3)

**Interfaces:**

- Nenhuma mudança de código.

- [ ] **Step 1: Confirmar cobertura**

`npx vitest run --project integration tests/integration/api/v1/contents/[username]/[slug]/live.test.js` → PASS (rota exige `type = 'news'`, status publicado/corrigido e dono ou `review:content`).

- [ ] **Step 2: Atualizar o catálogo**

Marcar SEC-011 como **Corrigido (P2.1/P2.2)** com referência ao teste acima.

- [ ] **Step 3: Commit**

```bash
git add docs/audit/06_AUDITORIA_SEGURANCA.md docs/audit/09_PLANO_DE_CORRECAO.md
git commit -m "docs(audit): SEC-011 corrigido na P2.1/P2.2"
```

---

## Bloco B — Paywall server-side

### Task 7: `models/paywall.js`

**Files:**

- Create: `models/paywall.js`
- Test: `tests/unit/models/paywall.test.js` (novo)

**Interfaces:**

- Produces: `paywall.isPremiumContent(content)`, `paywall.truncateBody(body, paragraphs = 3)`, `paywall.hasFullAccess(user, content, { hasActiveEntitlement } = {})`, `paywall.PREVIEW_PARAGRAPHS`.

- [ ] **Step 1: Escrever os testes**

```js
import paywall from 'models/paywall.js';

const analysis = {
  parent_id: null,
  kind: 'analysis',
  status: 'published',
  owner_id: 'owner-1',
  body: 'a\n\nb\n\nc\n\nd\n\ne',
};
const anonymous = { id: undefined, features: [] };

test('analysis publicado é premium; draft, news e comentário não são', () => {
  expect(paywall.isPremiumContent(analysis)).toBe(true);
  expect(paywall.isPremiumContent({ ...analysis, status: 'draft' })).toBe(false);
  expect(paywall.isPremiumContent({ ...analysis, kind: 'news' })).toBe(false);
  expect(paywall.isPremiumContent({ ...analysis, parent_id: 'parent' })).toBe(false);
});

test('trunca para 3 blocos e preserva texto curto', () => {
  expect(paywall.truncateBody(analysis.body)).toBe('a\n\nb\n\nc');
  expect(paywall.truncateBody('a\n\nb')).toBe('a\n\nb');
  expect(paywall.truncateBody(null)).toBeNull();
});

test('acesso completo para dono, review:content e assinante', () => {
  expect(paywall.hasFullAccess({ id: 'owner-1', features: [] }, analysis, {})).toBe(true);
  expect(paywall.hasFullAccess({ id: 'other', features: ['review:content'] }, analysis, {})).toBe(true);
  expect(paywall.hasFullAccess({ id: 'other', features: [] }, analysis, { hasActiveEntitlement: true })).toBe(true);
  expect(paywall.hasFullAccess(anonymous, analysis, {})).toBe(false);
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/paywall.test.js` → FAIL.

- [ ] **Step 3: Implementar**

Módulo puro, sem imports do projeto (evita ciclo com `authorization`). `isPremiumContent` exige `!content.parent_id && content.kind === 'analysis' && ['published','corrected'].includes(content.status)`. `truncateBody` divide por `/\n{2,}/`, corta e junta com `\n\n`. `hasFullAccess` retorna `user.id === content.owner_id || user.features?.includes('review:content') || Boolean(options.hasActiveEntitlement)`.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/models/paywall.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add models/paywall.js tests/unit/models/paywall.test.js
git commit -m "feat(paywall): modelo puro de conteúdo premium e preview"
```

---

### Task 8: `filterOutput` com opção de entitlement e truncamento

**Files:**

- Modify: `models/authorization.js` (import + `filterOutput` assinatura + blocos `read:content` e `read:content:list`)
- Test: `tests/unit/models/authorization.test.js` (adicionar `describe('filterOutput paywall')`)

**Interfaces:**

- Consumes: `paywall` (Task 7).
- Produces: `filterOutput(user, feature, output, options = { hasActiveEntitlement: boolean })`; para analysis publicado sem acesso, `body` truncado e `is_premium: true`; com acesso, `body` intacto e sem `is_premium`.

- [ ] **Step 1: Escrever os testes**

```js
const publishedAnalysis = {
  id: 'content-1',
  owner_id: 'owner-1',
  parent_id: null,
  kind: 'analysis',
  status: 'published',
  body: 'p1\n\np2\n\np3\n\np4',
};

test('anônimo recebe preview e is_premium', () => {
  const result = authorization.filterOutput({ id: undefined, features: [] }, 'read:content', publishedAnalysis);
  expect(result.body).toBe('p1\n\np2\n\np3');
  expect(result.is_premium).toBe(true);
});

test('dono e assinante recebem o texto completo', () => {
  const owner = authorization.filterOutput({ id: 'owner-1', features: [] }, 'read:content', publishedAnalysis);
  expect(owner.body).toBe(publishedAnalysis.body);
  expect(owner.is_premium).toBeUndefined();

  const subscriber = authorization.filterOutput({ id: 'sub', features: [] }, 'read:content', publishedAnalysis, {
    hasActiveEntitlement: true,
  });
  expect(subscriber.body).toBe(publishedAnalysis.body);
});

test('lista trunca cada analysis sem afetar notícia', () => {
  const list = authorization.filterOutput({ id: undefined, features: [] }, 'read:content:list', [
    publishedAnalysis,
    { ...publishedAnalysis, id: 'content-2', kind: 'news' },
  ]);
  expect(list[0].is_premium).toBe(true);
  expect(list[1].body).toBe(publishedAnalysis.body);
  expect(list[1].is_premium).toBeUndefined();
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/authorization.test.js` → FAIL.

- [ ] **Step 3: Implementar**

Assinatura `filterOutput(user, feature, output, options = {})`. Em `read:content`, **após** `validator(clonedOutput, { content: 'required' })`: se `paywall.isPremiumContent(output)` e `!paywall.hasFullAccess(user, output, options)`, truncar `filteredOutputValues.body` e setar `is_premium = true`. Em `read:content:list`, aplicar por item depois do validator do item. Nunca setar `is_premium` em conteúdo não premium.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/models/authorization.test.js` → PASS. Rodar também `--project unit` completo.

- [ ] **Step 5: Commit**

```bash
git add models/authorization.js tests/unit/models/authorization.test.js
git commit -m "feat(paywall): trunca conteúdo premium no filterOutput (HTML, API e listas)"
```

---

### Task 9: GET público de conteúdo com sessão tolerante, entitlement e cache por usuário

**Files:**

- Modify: `models/authentication.js` (`injectAnonymousOrUser` + novo `injectOptionalUser`)
- Modify: `pages/api/v1/contents/[username]/[slug]/index.public.js:20-65`
- Test: `tests/integration/api/v1/contents/[username]/[slug]/paywall.test.js` (novo)

**Interfaces:**

- Consumes: `authorization.filterOutput(..., { hasActiveEntitlement })` (Task 8); `entitlement.findActiveByUserId(userId)`; `authentication.injectOptionalUser` (sessão inválida → anônimo, nunca 401).
- Produces: GET devolve `body` truncado + `is_premium` para quem não tem acesso; completo para dono e assinante. `Cache-Control` `no-cache, no-store...` para autenticado e `public, s-maxage=10...` para anônimo.

- [ ] **Step 1: Escrever o teste de integração**

```js
import { randomUUID } from 'node:crypto';

import entitlement from 'models/entitlement.js';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

async function createAnalysis(owner) {
  return orchestrator.createContent({
    owner_id: owner.id,
    title: 'Análise premium',
    body: 'p1\n\np2\n\np3\n\np4',
    kind: 'analysis',
    status: 'published',
  });
}

test('anônimo recebe preview e is_premium', async () => {
  const owner = await orchestrator.createUser({
    email: `paywall-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  const content = await createAnalysis(owner);

  const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}`);
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(body.body).toBe('p1\n\np2\n\np3');
  expect(body.is_premium).toBe(true);
  expect(response.headers.get('cache-control')).toContain('s-maxage=10');
});

test('assinante recebe o texto completo', async () => {
  const owner = await orchestrator.createUser({
    email: `paywall-owner-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  const content = await createAnalysis(owner);
  const subscriber = await orchestrator.createUser({
    email: `paywall-sub-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  await orchestrator.activateUser(subscriber);
  await entitlement.grant({ user_id: subscriber.id, plan: 'monthly', provider: 'dev', provider_ref: randomUUID() });
  const sessionObject = await orchestrator.createSession(subscriber);

  const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}`, {
    headers: { cookie: `session_id=${sessionObject.token}` },
  });
  const body = await response.json();
  expect(body.body).toBe('p1\n\np2\n\np3\n\np4');
  expect(body.is_premium).toBeUndefined();
  expect(response.headers.get('cache-control')).toContain('no-store');
});

test('cookie de sessão inválido não quebra a leitura pública', async () => {
  const owner = await orchestrator.createUser({
    email: `paywall-stale-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  const content = await createAnalysis(owner);

  const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}`, {
    headers: { cookie: 'session_id=token-invalido' },
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.is_premium).toBe(true);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Servidor no ar; `npx vitest run --project integration tests/integration/api/v1/contents/[username]/[slug]/paywall.test.js` → FAIL.

- [ ] **Step 3: Implementar**

`authentication.js`: aceitar `options.optional` em `injectAnonymousOrUser`; no `catch` de `UnauthorizedError` com `optional`, limpar cookie e injetar anônimo antes do `next()`. Exportar `injectOptionalUser` que chama com `{ optional: true }`. A rota GET: trocar `cacheControl.swrMaxAge(10)` por `injectOptionalUser` no `.get` e decidir o header no handler (`noCache` se `request.context.user.id`, senão `swrMaxAge(10)`); buscar entitlement só se autenticado; passar `{ hasActiveEntitlement }` ao `filterOutput`.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project integration tests/integration/api/v1/contents/[username]/[slug]/paywall.test.js` → PASS. Rodar `tests/integration/api/v1/contents/[username]/[slug]/get.test.js` para regressão.

- [ ] **Step 5: Commit**

```bash
git add models/authentication.js "pages/api/v1/contents/[username]/[slug]/index.public.js" "tests/integration/api/v1/contents/[username]/[slug]/paywall.test.js"
git commit -m "feat(paywall): GET de conteúdo com sessão tolerante, entitlement e cache por usuário"
```

---

### Task 10: rota autenticada `/full`

**Files:**

- Create: `pages/api/v1/contents/[username]/[slug]/full/index.public.js`
- Test: `tests/integration/api/v1/contents/[username]/[slug]/paywall.test.js` (adicionar `describe`)

**Interfaces:**

- Consumes: `authentication.injectAnonymousOrUser`, `entitlement.findActiveByUserId`, `authorization.can(user, 'review:content', content)`.
- Produces: `GET /api/v1/contents/[username]/[slug]/full` → 200 `{ body }`; 401 anônimo; 403 autenticado sem direito; 404 fora de `published/corrected`; `Cache-Control` no-store.

- [ ] **Step 1: Escrever os testes**

```js
describe('GET /api/v1/contents/[username]/[slug]/full', () => {
  test('anônimo recebe 401', async () => {
    const owner = await orchestrator.createUser({
      email: `full-anon-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    const content = await createAnalysis(owner);
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}/full`);
    expect(response.status).toBe(401);
  });

  test('autenticado sem entitlement recebe 403', async () => {
    const owner = await orchestrator.createUser({
      email: `full-nosub-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    const content = await createAnalysis(owner);
    const reader = await orchestrator.createUser({
      email: `full-reader-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    await orchestrator.activateUser(reader);
    const sessionObject = await orchestrator.createSession(reader);

    const response = await fetch(
      `${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}/full`,
      {
        headers: { cookie: `session_id=${sessionObject.token}` },
      },
    );
    expect(response.status).toBe(403);
  });

  test('assinante recebe o body completo', async () => {
    const owner = await orchestrator.createUser({
      email: `full-owner-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    const content = await createAnalysis(owner);
    const subscriber = await orchestrator.createUser({
      email: `full-sub-${randomUUID()}@example.com`,
      password: 'ValidPassword',
    });
    await orchestrator.activateUser(subscriber);
    await entitlement.grant({ user_id: subscriber.id, plan: 'monthly', provider: 'dev', provider_ref: randomUUID() });
    const sessionObject = await orchestrator.createSession(subscriber);

    const response = await fetch(
      `${orchestrator.webserverUrl}/api/v1/contents/${owner.username}/${content.slug}/full`,
      {
        headers: { cookie: `session_id=${sessionObject.token}` },
      },
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.body).toBe('p1\n\np2\n\np3\n\np4');
    expect(response.headers.get('cache-control')).toContain('no-store');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project integration tests/integration/api/v1/contents/[username]/[slug]/paywall.test.js` → FAIL no novo `describe`.

- [ ] **Step 3: Implementar**

Rota com `injectAnonymousOrUser` + `noCache`; 401 se `!user.id`; buscar conteúdo `published/corrected` (404 se não); autorizar dono, `review:content` ou entitlement ativo (403 caso contrário); responder `{ body: contentFound.body }`.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project integration tests/integration/api/v1/contents/[username]/[slug]/paywall.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add "pages/api/v1/contents/[username]/[slug]/full/index.public.js" "tests/integration/api/v1/contents/[username]/[slug]/paywall.test.js"
git commit -m "feat(paywall): rota autenticada para o texto completo"
```

---

### Task 11: UI do paywall e JSON-LD

**Files:**

- Modify: `pages/interface/components/PaywallGate/index.js`
- Modify: `pages/interface/components/Content/index.js:275-281`
- Modify: `pages/interface/components/Head/index.js` (bloco `jsonLd`)
- Modify: `pages/[username]/[slug]/index.public.js` (`getStaticProps`, metadata)
- Test: `tests/unit/interface/components/PaywallGate/index.test.js` (novo)
- Test: `tests/unit/interface/components/Head/index.test.js` (adicionar caso)
- Test: `tests/integration/seo.test.js` (adicionar caso de analysis)

**Interfaces:**

- Consumes: `is_premium` (Task 8) e `/full` (Task 10).
- Produces: `PaywallGate({ body, clobberPrefix, isPremium, fullBodyUrl })`; `metadata.isAccessibleForFree === false` gera `isAccessibleForFree` e `hasPart.cssSelector = '.paywall'` no JSON-LD; bloco do CTA tem `className="paywall"`.

- [ ] **Step 1: Escrever os testes**

```js
// PaywallGate: mockar 'swr' com useSWR controlado
test('sem acesso, mostra 3 parágrafos e o CTA .paywall', () => {
  useSWRMock.mockReturnValue({ data: undefined, error: new Error('403') });
  render(<PaywallGate body={'p1\n\np2\n\np3\n\np4'} isPremium fullBodyUrl="/full" clobberPrefix="x-" />);
  expect(screen.queryByText('p4')).not.toBeInTheDocument();
  expect(container.querySelector('.paywall')).toBeInTheDocument();
});

test('com acesso, renderiza o texto completo', () => {
  useSWRMock.mockReturnValue({ data: { body: 'p1\n\np2\n\np3\n\np4' }, error: null });
  render(<PaywallGate body={'p1\n\np2\n\np3'} isPremium fullBodyUrl="/full" clobberPrefix="x-" />);
  expect(await screen.findByText('p4')).toBeInTheDocument();
});
```

```js
// Head: metadata com isAccessibleForFree false
test('marca matéria premium como paywall no JSON-LD', () => {
  render(
    <Head title="Análise" type="article" headline="Análise" published_time="2026-01-01" isAccessibleForFree={false} />,
  );
  const jsonLd = JSON.parse(container.querySelector('script[type="application/ld+json"]').textContent);
  expect(jsonLd.isAccessibleForFree).toBe(false);
  expect(jsonLd.hasPart.cssSelector).toBe('.paywall');
});
```

```js
// seo.test.js: analysis publicado não expõe o corpo inteiro no HTML
test('matéria premium serve preview no HTML estático', async () => {
  const owner = await orchestrator.createUser({
    email: `seo-premium-${randomUUID()}@example.com`,
    password: 'ValidPassword',
  });
  const content = await orchestrator.createContent({
    owner_id: owner.id,
    title: 'Análise premium SEO',
    body: 'p1\n\np2\n\np3\n\np4',
    kind: 'analysis',
    status: 'published',
  });
  const html = await fetch(`${orchestrator.webserverUrl}/${owner.username}/${content.slug}`).then((r) => r.text());
  expect(html).toContain('p3');
  expect(html).not.toContain('p4');
  expect(html).toContain('"isAccessibleForFree":false');
  expect(html).toContain('.paywall');
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/components/PaywallGate/index.test.js tests/unit/interface/components/Head/index.test.js` → FAIL.

- [ ] **Step 3: Implementar**

`PaywallGate`: remover `BOT_PATTERN`/`isBotUserAgent`; `useSWR(isPremium ? fullBodyUrl : null, { revalidateOnFocus: false })`; renderizar `data?.body ?? body`; sem acesso (sem `data`), preview + CTA com `className="paywall"`. `Content`: `isPremium={contentObject.is_premium === true}` e `fullBodyUrl` montado de `owner_username`/`slug`. `Head`: aceitar `isAccessibleForFree` e adicionar os campos ao `jsonLd`. `getStaticProps` da matéria: `isAccessibleForFree: !paywall.isPremiumContent(secureContentFound)` no metadata.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project ui` → PASS. Servidor no ar: `npx vitest run --project integration tests/integration/seo.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/interface/components/PaywallGate/index.js pages/interface/components/Content/index.js pages/interface/components/Head/index.js "pages/[username]/[slug]/index.public.js" tests/unit/interface/components/PaywallGate/index.test.js tests/unit/interface/components/Head/index.test.js tests/integration/seo.test.js
git commit -m "feat(paywall): teaser no cliente, fetch autenticado e JSON-LD isAccessibleForFree"
```

---

## Bloco C — 2FA

### Task 12: migrations e cifra

**Files:**

- Create: `infra/migrations/1766000000014_add_totp_hardening.js`
- Create: `infra/migrations/1766000000015_add_totp_recovery_codes.js`
- Create: `infra/totp-crypto.js`
- Modify: `tests/setup.js`, `.env.example`
- Test: `tests/unit/infra/totp-crypto.test.js` (novo)

**Interfaces:**

- Produces: `encryptSecret(plain)`, `decryptSecret(value)`, `hashRecoveryCode(code)`, `normalizeRecoveryCode(code)`; env `TOTP_ENCRYPTION_KEY` (base64 de 32 bytes).

- [ ] **Step 1: Escrever os testes**

```js
import totpCrypto from 'infra/totp-crypto.js';

test('cifra e decifra o segredo', () => {
  const encrypted = totpCrypto.encryptSecret('JBSWY3DPEHPK3PXP');
  expect(encrypted.startsWith('v1.')).toBe(true);
  expect(totpCrypto.decryptSecret(encrypted)).toBe('JBSWY3DPEHPK3PXP');
});

test('aceita segredo legado em claro', () => {
  expect(totpCrypto.decryptSecret('JBSWY3DPEHPK3PXP')).toBe('JBSWY3DPEHPK3PXP');
});

test('normaliza e faz HMAC do código de recuperação', () => {
  expect(totpCrypto.normalizeRecoveryCode(' abcd-efgh ')).toBe('ABCDEFGH');
  expect(totpCrypto.hashRecoveryCode('ABCD-EFGH')).toBe(totpCrypto.hashRecoveryCode('abcdefgh'));
  expect(totpCrypto.hashRecoveryCode('ABCD-EFGH')).not.toBe(totpCrypto.hashRecoveryCode('ABCD-EFGI'));
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/infra/totp-crypto.test.js` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

`tests/setup.js`: `process.env.TOTP_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');`
`infra/totp-crypto.js`: AES-256-GCM com `node:crypto`; envelope `v1.<iv>.<tag>.<ct>` em base64; `decryptSecret` retorna o valor cru quando não começa com `v1.`; HMAC-SHA256 com a mesma chave e digest hex.
Migrations: `1766000000014` adiciona `failed_attempts integer not null default 0` e `last_failed_at timestamptz` em `user_totp_secrets`; `1766000000015` cria `user_totp_recovery_codes` conforme o design (PK uuid, FK cascade, `code_hash`, `used_at`, `created_at`) + índice em `user_id`. `.env.example`: `TOTP_ENCRYPTION_KEY=` com comentário.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/infra/totp-crypto.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add infra/migrations/1766000000014_add_totp_hardening.js infra/migrations/1766000000015_add_totp_recovery_codes.js infra/totp-crypto.js tests/setup.js .env.example tests/unit/infra/totp-crypto.test.js
git commit -m "feat(totp): cifra de segredo e tabela de códigos de recuperação"
```

---

### Task 13: `models/user-totp.js` endurecido

**Files:**

- Modify: `models/user-totp.js` (reescrita)
- Test: `tests/unit/models/user-totp.test.js` (reescrita)

**Interfaces:**

- Produces: `createSetup({ userId, username })` → `{ secret, uri }`; `enable({ userId, code })` → `{ enabledAt, recoveryCodes }`; `verify({ userId, code })` → `true`; `disable({ userId, code })`; `getStatus({ userId })` → `{ enabled, recoveryCodesRemaining }`.
- Mantém exportados `generateSecret`, `buildUri`, `generateCode`, `isValidCode` (usados por testes de integração).

- [ ] **Step 1: Escrever os testes**

Casos (mock de `infra/database.js` como no arquivo atual):

- `createSetup` grava segredo cifrado (`v1.`) com `enabled_at NULL` e retorna URI `otpauth://totp/`.
- `createSetup` com linha já habilitada → `ConflictError`.
- `enable` com código válido do segredo pendente → `enabledAt` e 8 códigos `XXXX-XXXX`.
- `enable` com código inválido → `UnauthorizedError`.
- `verify` com TOTP válido → `true`; com código de recuperação válido → `true` e consome; segundo uso do mesmo código → `UnauthorizedError`.
- 3 falhas em 5 min → `TooManyRequestsError`.
- `disable` apaga `user_totp_secrets` e `user_totp_recovery_codes`.

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/user-totp.test.js` → FAIL.

- [ ] **Step 3: Implementar**

Regras do design: segredo no servidor; cifra via `infra/totp-crypto.js`; rate limit em `failed_attempts`/`last_failed_at` com `UPDATE ... RETURNING`; recifragem preguiçosa no `verify` quando o valor não começa com `v1.`; geração de 8 códigos no alfabeto Crockford (`23456789ABCDEFGHJKMNPQRSTVWXYZ`), formato `XXXX-XXXX`; HMAC gravado, nunca o código. Remover o `Map` de tentativas.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/models/user-totp.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add models/user-totp.js tests/unit/models/user-totp.test.js
git commit -m "feat(totp): segredo gerado no servidor, cifrado, com recuperação e rate limit no banco"
```

---

### Task 14: rotas de 2FA e limitador de senha

**Files:**

- Create: `infra/attempt-limiter.js`
- Create: `pages/api/v1/users/me/totp/index.public.js` (GET status)
- Create: `pages/api/v1/users/me/totp/setup/index.public.js`
- Modify: `pages/api/v1/users/me/totp/enable/index.public.js`
- Modify: `pages/api/v1/users/me/totp/disable/index.public.js`
- Test: `tests/unit/infra/attempt-limiter.test.js` (novo)
- Test: `tests/integration/api/v1/users/me/totp/post.test.js` (reescrita) e `get.test.js` (novo)

**Interfaces:**

- Produces: `attemptLimiter.consume(key, { limit = 5, windowSeconds = 300 })` → `{ success: boolean }`; `attemptLimiter.reset(key)`.
- Rotas: `POST /totp/setup` `{ password }`; `POST /totp/enable` `{ code }`; `POST /totp/disable` `{ password, code }`; `GET /totp` → `{ enabled, recovery_codes_remaining }`.

- [ ] **Step 1: Escrever os testes**

Unit do limitador: 5 `consume` liberam, o 6º retorna `{ success: false }`; `reset` libera de novo.
Integração:

- `GET /totp` sem 2FA → `{ enabled: false, recovery_codes_remaining: 0 }`.
- `POST /setup` com senha correta → 200 com `secret` e `uri`; senha errada → 401.
- `POST /enable` com código do segredo pendente → 200 com 8 códigos; sem setup → 409; código errado → 401.
- `POST /disable` exige senha e código; sem senha → 400; com ambos → 200 e `GET /totp` volta a `enabled: false`.

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/infra/attempt-limiter.test.js` e, com servidor, `npx vitest run --project integration tests/integration/api/v1/users/me/totp` → FAIL.

- [ ] **Step 3: Implementar**

`attempt-limiter.js`: Upstash quando `UPSTASH_REDIS_REST_URL/TOKEN` existirem, senão `Map` com expiração por timestamp. Rotas: validação Joi (`password`, `code`), `user.findOneById` + `authentication.comparePasswords` no setup/disable com `attemptLimiter.consume('totp:' + userId)`; erros com `errorLocationCode` próprios; `noCache`; `GET` retorna o status do modelo.

- [ ] **Step 4: Rodar e ver passar**

Unit PASS; integração PASS.

- [ ] **Step 5: Commit**

```bash
git add infra/attempt-limiter.js "pages/api/v1/users/me/totp" tests/unit/infra/attempt-limiter.test.js "tests/integration/api/v1/users/me/totp"
git commit -m "feat(totp): rotas de setup/status/disable com senha e limitador de tentativas"
```

---

### Task 15: login aceita código de recuperação

**Files:**

- Modify: `pages/api/v1/sessions/index.public.js` (`validateSecondFactorCode`)
- Test: `tests/integration/api/v1/sessions/post.test.js`

**Interfaces:**

- Consumes: `userTotp.verify({ userId, code })` (Task 13) — detecta TOTP vs recuperação.
- Produces: login sem código com 2FA ativo → 401 `TOTP_CODE_REQUIRED`; código de recuperação válido → 201; reutilizado → 401.

- [ ] **Step 1: Escrever os testes**

```js
test('login com código de recuperação funciona uma vez', async () => {
  const { user, recoveryCode } = await createUserWithTotp(); // helper: setup + enable, guarda um código
  const first = await postLogin(user.email, 'ValidPassword', recoveryCode);
  expect(first.status).toBe(201);
  const second = await postLogin(user.email, 'ValidPassword', recoveryCode);
  expect(second.status).toBe(401);
});

test('login sem código com 2FA ativo devolve TOTP_CODE_REQUIRED', async () => {
  const { user } = await createUserWithTotp();
  const response = await postLogin(user.email, 'ValidPassword');
  expect(response.status).toBe(401);
  expect((await response.json()).error_location_code).toBe('CONTROLLER:SESSIONS:POST_HANDLER:TOTP_CODE_REQUIRED');
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project integration tests/integration/api/v1/sessions/post.test.js` → FAIL.

- [ ] **Step 3: Implementar**

`validateSecondFactorCode` passa a chamar `userTotp.verify({ userId: storedUser.id, code })` sem segredo; erros `UnauthorizedError` viram `TOTP_CODE_INVALID`; `TooManyRequestsError` propaga. Nenhuma outra mudança no handler.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project integration tests/integration/api/v1/sessions/post.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/api/v1/sessions/index.public.js tests/integration/api/v1/sessions/post.test.js
git commit -m "feat(totp): login aceita código de recuperação de uso único"
```

---

### Task 16: campo de código no login

**Files:**

- Modify: `pages/login/index.public.js`
- Test: `tests/unit/interface/pages/login.test.js` (novo)

**Interfaces:**

- Produces: ao receber 401 com `error_location_code` terminando em `TOTP_CODE_REQUIRED`/`TOTP_CODE_INVALID`, exibe campo “Código de 6 dígitos” e reenvia com `code`.

- [ ] **Step 1: Escrever o teste**

```js
test('revela o campo de código quando o servidor exige 2FA', async () => {
  global.fetch = vi.fn().mockResolvedValue({
    status: 401,
    json: async () => ({ error_location_code: 'CONTROLLER:SESSIONS:POST_HANDLER:TOTP_CODE_REQUIRED' }),
  });
  render(<Login />);
  await userEvent.type(screen.getByLabelText('Email'), 'user@example.com');
  await userEvent.type(screen.getByLabelText('Senha'), 'ValidPassword');
  await userEvent.click(screen.getByRole('button', { name: 'Login' }));
  expect(await screen.findByLabelText('Código de 6 dígitos')).toBeInTheDocument();
});

test('reenvia o código junto com email e senha', async () => {
  // fetch: 1ª resposta 401 TOTP_CODE_REQUIRED, 2ª 201
  // digitar código e submeter; expect(fetch.mock.calls[1][1].body).toContain('"code"');
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/pages/login.test.js` → FAIL.

- [ ] **Step 3: Implementar**

Estado `needsCode`; no 401, checar `responseBody.error_location_code?.endsWith('TOTP_CODE_REQUIRED') || ...('TOTP_CODE_INVALID')`; renderizar `<FormField>` de código com `inputMode="numeric"` e `maxLength={6}`; incluir `code` no body quando presente. Manter o campo visível após erro de código.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project ui tests/unit/interface/pages/login.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/login/index.public.js tests/unit/interface/pages/login.test.js
git commit -m "feat(totp): campo de código de verificação no login"
```

---

### Task 17: tela `/conta/seguranca`

**Files:**

- Create: `pages/conta/seguranca/index.public.js`
- Modify: `pages/interface/components/Header/index.js` (menu do usuário)
- Modify: `package.json` (dependência `qrcode`, aprovada no design)
- Test: `tests/unit/interface/pages/conta-seguranca.test.js` (novo)

**Interfaces:**

- Consumes: `GET/POST /api/v1/users/me/totp*` (Task 14).
- Produces: fluxo de ativação (senha → QR + segredo → código → 8 códigos exibidos uma vez) e de desativação (senha + código); link “Segurança” no menu.

- [ ] **Step 1: Escrever o teste**

```js
test('exibe o fluxo de ativação quando o 2FA está desativado', async () => {
  global.fetch = vi
    .fn()
    .mockResolvedValue({ status: 200, json: async () => ({ enabled: false, recovery_codes_remaining: 0 }) });
  render(<Seguranca />);
  expect(await screen.findByRole('button', { name: 'Ativar autenticação em dois fatores' })).toBeInTheDocument();
});

test('após ativar, mostra os códigos de recuperação uma vez', async () => {
  // GET enabled:false; POST setup → { secret, uri }; POST enable → { recovery_codes: ['AAAA-BBBB', ...] }
  // digitar senha e código; expect 8 códigos visíveis e botão "Copiar códigos".
});

test('com 2FA ativo, mostra status e botão desativar', async () => {
  global.fetch = vi
    .fn()
    .mockResolvedValue({ status: 200, json: async () => ({ enabled: true, recovery_codes_remaining: 6 }) });
  render(<Seguranca />);
  expect(await screen.findByText('6 códigos de recuperação restantes')).toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/pages/conta-seguranca.test.js` → FAIL.

- [ ] **Step 3: Implementar**

Página client com guarda de login (`user?.id` ausente → `router.replace('/login?redirect=/conta/seguranca')`), `DefaultLayout`, estados carregando/desativado/ativado. QR via `import QRCode from 'qrcode'` → `QRCode.toDataURL(uri)`. Bloco de códigos com `navigator.clipboard.writeText`. `aria-live="polite"` no status. Link `<NavItem href="/conta/seguranca">Segurança</NavItem>` no menu do `Header`.

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project ui tests/unit/interface/pages/conta-seguranca.test.js` → PASS.

- [ ] **Step 5: Commit**

```bash
git add "pages/conta/seguranca/index.public.js" pages/interface/components/Header/index.js package.json package-lock.json tests/unit/interface/pages/conta-seguranca.test.js
git commit -m "feat(totp): tela de segurança com QR, códigos de recuperação e desativação"
```

---

## Bloco D — ARCH

### Task 18: consolidar as páginas de "Recentes"

**Files:**

- Create: `queries/recentQueries.js`
- Modify: `pages/recentes/pagina/[page]/index.public.js`
- Modify: `pages/recentes/todos/[page]/index.public.js`
- Modify: `pages/recentes/comentarios/[page]/index.public.js`
- Modify: `pages/recentes/classificados/[page]/index.public.js`
- Modify: `pages/pagina/[page]/index.public.js`
- Test: `tests/unit/queries/recentQueries.test.js` (novo)

**Interfaces:**

- Produces: `getRecentStaticProps({ strategy, where, attributes, basePath, revalidate, redirectRevalidate = { near: 1, far: 10 } })` → função `async (context)` com `{ props | redirect | notFound }`. `filterOutput('read:content:list')` é aplicado dentro do helper.

- [ ] **Step 1: Escrever o teste**

```js
// mockar models/content.js, models/advertisement.js e authorization.filterOutput
test('redireciona página vazia para a última válida', async () => {
  // findWithStrategy devolve { rows: [], pagination: { lastPage: 3 } }; page = 5
  const getProps = getRecentStaticProps({ strategy: 'new', where: {}, basePath: '/recentes/todos' });
  const result = await getProps({ params: { page: '5' } });
  expect(result.redirect.destination).toBe('/recentes/todos/3');
  expect(result.revalidate).toBe(10);
});

test('página 1 vazia não redireciona', async () => {
  // rows: [], page = 1 → props com lista vazia
});

test('aplica filterOutput read:content:list e sorteia anúncio', async () => {
  // rows: [content]; ad.getRandom(1) devolve [ad]
  // expect(filterOutput).toHaveBeenCalledWith(expect.anything(), 'read:content:list', [content]);
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/queries/recentQueries.test.js` → FAIL.

- [ ] **Step 3: Implementar**

Helper com a lógica copiada das páginas (validação `page`/`per_page`, redirect com `webserver.isBuildTime`, `filterOutput`, anúncio, `revalidate`). Cada página mantém o componente e passa a exportar `getStaticProps = getStaticPropsRevalidate(getRecentStaticProps({ ... }))`, preservando `metadata`, `paginationBasePath`, `strategy`, `where`, `attributes` e `revalidate` atuais (60 em `recentes/pagina` e `pagina`, 1 em `todos`, os mesmos valores das outras duas).

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/queries/recentQueries.test.js` → PASS. Smoke: `/pagina/1`, `/recentes/pagina/1`, `/recentes/todos/1`, `/recentes/comentarios/1`, `/recentes/classificados/1` com 200.

- [ ] **Step 5: Commit**

```bash
git add queries/recentQueries.js pages/recentes "pages/pagina/[page]/index.public.js" tests/unit/queries/recentQueries.test.js
git commit -m "refactor(recentes): getStaticProps compartilhado para as páginas de recentes (ARCH-005)"
```

---

### Task 19: remover exportações mortas (ARCH-006)

**Files:**

- Modify: `models/follow.js` (`isFollowing` + export)
- Modify: `models/search.js` (`defaultPerPage` + export)
- Test: `tests/unit/models/follow.test.js` e `tests/unit/models/search.test.js` (remover casos, se existirem)

**Interfaces:**

- Remove `follow.isFollowing` e `search.defaultPerPage`; nenhum outro símbolo muda.

- [ ] **Step 1: Confirmar zero chamadores**

`grep -R "isFollowing(" --include=*.js models pages queries infra` e `grep -R "defaultPerPage" --include=*.js models pages queries infra` → só definição/export.

- [ ] **Step 2: Remover e ajustar testes**

Remover as funções, os exports e os testes correspondentes.

- [ ] **Step 3: Rodar a suíte**

`npx vitest run --project unit` → PASS.

- [ ] **Step 4: Commit**

```bash
git add models/follow.js models/search.js tests/unit
git commit -m "refactor: remove exportações sem chamadores (ARCH-006)"
```

---

## Bloco E — Lighthouse baseline

### Task 20: baseline medido

**Files:**

- Create: `infra/scripts/lighthouse-baseline.mjs`
- Modify: `package.json` (`"lighthouse": "node infra/scripts/lighthouse-baseline.mjs"`; devDeps `lighthouse` e `chrome-launcher`)
- Generated: `docs/audit/lighthouse/*.json`, `docs/audit/10_LIGHTHOUSE_BASELINE.md`

**Interfaces:**

- Produces: script que roda mobile e desktop em `/` e numa matéria publicada, grava JSON e um resumo em markdown.

- [ ] **Step 1: Implementar o script**

`lighthouse` programático com `chrome-launcher`; URLs e porta por env (`LH_BASE_URL`, default `http://localhost:3000`); matéria de exemplo via `LH_ARTICLE_PATH` ou a primeira matéria publicada do banco local; usa `CHROME_PATH` quando definido (fallback Edge no Windows); falha com mensagem clara se não achar Chrome.

- [ ] **Step 2: Rodar contra o build**

```powershell
$env:NEXT_BUILD_CPUS='1'; npm run build
npm run start   # em background
npm run lighthouse
```

Esperado: 4 relatórios JSON em `docs/audit/lighthouse/` e o markdown com scores de performance/acessibilidade/best-practices/SEO por URL e preset.

- [ ] **Step 3: Commit**

```bash
git add infra/scripts/lighthouse-baseline.mjs package.json package-lock.json docs/audit/lighthouse docs/audit/10_LIGHTHOUSE_BASELINE.md
git commit -m "perf(lighthouse): baseline de home e matéria (mobile e desktop)"
```

---

## Validação final

### Task 21: gate completo

- [ ] **Step 1: Lint**

`npm run lint` → 0 erros, 0 warnings.

- [ ] **Step 2: Unit e UI**

`npx vitest run --project unit` e `npx vitest run --project ui` → PASS.

- [ ] **Step 3: Build**

`$env:NEXT_BUILD_CPUS='1'; npm run build` → PASS.

- [ ] **Step 4: Integração em 3 blocos**

`npm run start` em background; rodar `npx vitest run --project integration` em 3 blocos (com `kill-port 3000` e `npm run start` entre eles). Esperado: PASS; reiniciar o servidor entre blocos.

- [ ] **Step 5: Smoke**

`/`, `/busca`, `/painel`, `/painel/editorias`, `/conta/seguranca`, uma matéria `analysis` (preview no HTML, `/full` 200 com assinante e 403 sem), `/status` → todos 200 (matéria premium: HTML sem o último parágrafo).

- [ ] **Step 6: Seed e commit final**

`npm run services:seed` (a suíte zera o banco local) e commit de qualquer ajuste residual.

### Task 22: migrations no Neon (bloqueada até OK do Jonathas)

- [ ] **Step 1: Pedir confirmação explícita.**

- [ ] **Step 2: Com OK**

`$env:ALLOW_REMOTE_DATABASE='true'; npm run migration:run` → aplica `1766000000014` e `1766000000015`; `npm run migration:dry-run` → "No migrations to run!".

- [ ] **Step 3: Registrar** no `docs/audit/09_PLANO_DE_CORRECAO.md` e no ledger da fase.
