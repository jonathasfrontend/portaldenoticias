# P3 Bloco 2 — Confiabilidade, performance e CSP — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Push broadcast sai da request e vai para job pg-boss em lotes com concorrência limitada (202 na rota); rate limit Upstash deixa de ser inerte com `RATE_LIMITS` e rotas sensíveis falham fechadas (503); atacar as causas medidas do Lighthouse (Turnstile global, ConsentBanner pós-hidratação, JS compartilhado pesado, CLS do hero, swap do título A/B) buscando **≥ 90 mobile e desktop** em home e matéria com desktop sem regressão; CSP decidida por evidência do build (remover `'unsafe-inline'` de `script-src` se o HTML pré-renderizado permitir; senão manter e registrar evidência para o ADR-7).

**Architecture:** `infra/queue.js` ganha `enqueue()` para jobs sob demanda; `jobs/index.js` separa `jobDefinitions` (cron) de `queueDefinitions` (`push-broadcast`), e o worker registra ambos. `pushSubscription.sendToAll` processa em lotes com pool de concorrência e `Promise.allSettled` (falha individual não derruba o job; at-least-once documentado). `infra/rate-limit.js` resolve o limite **antes** de tocar Upstash, cacheia instâncias e expõe `isSensitiveRoute`; o middleware responde 503 JSON em rota sensível quando o limitador falha e mantém fail-open nas rotas gerais. Performance: Turnstile carrega script só sob desafio; banner de consentimento renderiza no HTML estático; `HeroCard` reserva `aspect-ratio: 16/9`; título A/B vira valor derivado com `useMemo`; libs pesadas (recharts/vis-network/confetti) saem dos chunks compartilhados conforme evidência do build. Lighthouse antes/depois registrado.

**Tech Stack:** Next.js 15 pages router, pg-boss v10, @upstash/ratelimit + @upstash/redis, web-push, SWR, styled-components (@primer/react), Playwright (validação de console), Lighthouse 13.

**Spec:** `docs/superpowers/specs/2026-12-15-p3-escala-gateway-stripe-design.md` (§10 confiabilidade/perf/CSP, §12 ordem/gates)

## Global Constraints

- Host 8 GB: validar com `$env:NEXT_BUILD_CPUS='1'; npm run build` e `npm run start`; **nunca** `next dev`.
- `.env` local aponta Neon/Upstash reais: servidor/build/serviços **sempre** com `DATABASE_URL` e `UPSTASH_*` limpos (`$env:DATABASE_URL=''`) quando o alvo for o Postgres local; **nunca** `migration:run`; `services:seed` só com `DATABASE_URL` limpa.
- Suíte de integração zera o banco local; blocos com `--maxWorkers=2` e saída em arquivo; seed local ao final.
- Nenhum teste automatizado chama o Upstash real; nenhuma requisição real de web-push fora de mocks.
- Segredos nunca saem do `.env*`; `core.autocrlf=true`: eslint + prettier antes de cada commit; commits semânticos locais; **push só com OK explícito**; `.superpowers/**` fora do git.
- Baseline de partida (T20): home mobile **58** (LCP 6,0 s, TBT 830 ms, JS não usado 242 KiB), desktop 95; matéria mobile 78, desktop 95 (`docs/audit/10_LIGHTHOUSE_BASELINE.md`).

## Review Focus

1. **Push:** rota responde **202** `{ queued: true, job_id }` e não envia dentro da request; falha em 1 inscrição não derruba o job (lotes + `allSettled`); 404/410 removem a inscrição; sem VAPID → `skipped: 'vapid-not-configured'`; erro fatal de banco rejeita → retry do pg-boss. Testes: Tasks 1–3.
2. **Rate limit:** sem `RATE_LIMITS`/sem `rateLimitPaths` → nada limita e Upstash nunca é chamado (dev/test); limite configurado sem credenciais → 503; rota sensível com erro do limitador → 503 JSON fail-closed; rotas gerais fail-open com log; limite estourado mantém os rewrites 429 atuais. Testes: Tasks 4–5.
3. **Performance:** zero script de terceiro no load inicial sem desafio (Turnstile); `ConsentBanner` presente no HTML estático e escondido pós-hidratação com consentimento salvo; `HeroCard` sem CLS (`aspect-ratio` preservando alt/loading/referrerPolicy); título A/B derivado (idêntico com `AB_TITLE_PERCENT=0`); TBT/JS não usado caem sem quebrar editor/Markdown/gráficos. Testes: Tasks 6–9.
4. **CSP:** decisão por evidência — sem inline executável (ou conjunto fixo) → `'unsafe-inline'` removido de `script-src`; inline variável → mantido com evidência registrada para o ADR-7; `style-src` mantém inline (styled-components); console sem violação de CSP nas rotas principais. Task 10.
5. **Metas:** Lighthouse ≥ 90 mobile e desktop em home e matéria (desktop ≥ 90 garantido; se mobile não atingir, número real e causas medidas registrados sem inflar); CLS ~0; FCP/TBT não pioram. Tasks 10–11.

## File Structure

```
infra/queue.js                                          (modificado: enqueue)
jobs/index.js                                           (modificado: queueDefinitions)
infra/worker.js                                         (modificado: registra filas sob demanda)
models/push-subscription.js                             (modificado: sendToAll em lotes)
pages/api/v1/push/send/index.public.js                  (modificado: 202)
infra/rate-limit.js                                     (modificado)
middleware.public.js                                    (modificado)
pages/interface/components/Turnstile/index.js           (modificado: script lazy)
pages/interface/components/ConsentBanner/index.js       (modificado: visível por padrão)
pages/_app.public.js                                    (modificado: analyticsConsent null)
pages/interface/components/HeroCard/index.js            (modificado: aspect-ratio)
pages/interface/components/ContentList/index.js         (modificado: título derivado)
pages/status/index.public.js, pages/painel/metricas/index.public.js,
pages/[username]/[slug]/index.public.js                 (modificados: dynamic imports — conforme evidência)
next.config.js                                          (modificado: CSP + comentário)
.env.example                                            (modificado: comentário RATE_LIMITS)
docs/audit/10_LIGHTHOUSE_BASELINE.md                    (modificado: pós-P3)
tests/unit/jobs.test.js                                 (modificado)
tests/unit/infra/rate-limit.test.js                     (modificado)
tests/unit/models/push-subscription.test.js             (novo)
tests/integration/api/v1/push/send/post.test.js         (novo)
tests/integration/infra/queue.test.js                   (modificado)
tests/unit/interface/components/ContentList/index.test.js (novo)
tests/unit/interface/components/{ConsentBanner,HeroCard}/index.test.js (modificados)
```

---

### Task 1: `infra/queue.js` — helper `enqueue` para jobs sob demanda

**Files:**

- Modify: `infra/queue.js`
- Test: `tests/integration/infra/queue.test.js` (estender)

**Interfaces:**

- Produces: `enqueue(queueName, data, options = {})` → `jobId`; `startQueue()` + `boss.createQueue(queueName)` idempotente + `boss.send(queueName, data, { ...JOB_RETRY, ...options })`.
- Consumes: `startQueue`, `JOB_RETRY` (existentes).

- [ ] **Step 1: Escrever o teste**

```js
// acrescentar em tests/integration/infra/queue.test.js
import { enqueue, JOB_RETRY, startQueue, stopQueue } from 'infra/queue.js';

describe('enqueue (jobs sob demanda)', () => {
  test('cria fila se não existir e envia com retry padrão', async () => {
    const queueName = 'test-queue-enqueue';
    const jobId = await enqueue(queueName, { hello: 'world' });

    expect(jobId).toBeTruthy();

    const stored = await database.query({
      text: 'SELECT retry_limit, retry_backoff, state FROM pgboss.job WHERE id = $1;',
      values: [jobId],
    });

    expect(stored.rows[0]).toMatchObject({
      retry_limit: JOB_RETRY.retryLimit,
      retry_backoff: true,
      state: 'created',
    });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project integration --maxWorkers=2 tests/integration/infra/queue.test.js > "$env:TEMP\vitest-queue.log" 2>&1` → FAIL (`enqueue is not a function`).

- [ ] **Step 3: Implementar**

```js
// infra/queue.js
async function enqueue(queueName, data, options = {}) {
  const boss = await startQueue();
  await boss.createQueue(queueName); // idempotente

  return boss.send(queueName, data, { ...JOB_RETRY, ...options });
}
```

Adicionar `enqueue` ao export nomeado e ao default congelado.

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add infra/queue.js tests/integration/infra/queue.test.js
git commit -m "feat(queue): helper enqueue para jobs sob demanda"
```

---

### Task 2: `jobs/index.js` + `infra/worker.js` — fila `push-broadcast` sob demanda

**Files:**

- Modify: `jobs/index.js`, `infra/worker.js`
- Test: `tests/unit/jobs.test.js` (estender)

**Interfaces:**

- Produces: `jobs/index.js` exporta `queueDefinitions` = `[{ name: 'push-broadcast', description, handler }]` com `handler(data) → pushSubscription.sendToAll(data)`; `jobDefinitions` (cron) inalterado.
- Produces: `infra/worker.js` registra os dois grupos — agendados com `schedule` + `work` (como hoje); sob demanda só `createQueue` + `work`, mesmo log de sucesso/falha por job.
- Consumes: `models/push-subscription.js` (`sendToAll`).

- [ ] **Step 1: Escrever o teste**

```js
// acrescentar em tests/unit/jobs.test.js
import { queueDefinitions } from 'jobs/index.js';

describe('fila pg-boss — definições sob demanda', () => {
  test('push-broadcast existe, tem handler e não colide com jobs cron', () => {
    const queueNames = queueDefinitions.map((definition) => definition.name);
    const jobNames = jobDefinitions.map((definition) => definition.name);

    expect(queueNames).toContain('push-broadcast');

    const broadcast = queueDefinitions.find((definition) => definition.name === 'push-broadcast');

    expect(typeof broadcast.handler).toBe('function');

    for (const name of queueNames) {
      expect(jobNames).not.toContain(name);
    }
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/jobs.test.js` → FAIL (export inexistente).

- [ ] **Step 3: Implementar**

`jobs/index.js`:

```js
import pushSubscription from 'models/push-subscription.js';

// Jobs sob demanda (sem cron): enfileirados em runtime por rotas/operadores.
// Semântica at-least-once registrada no ADR-9 (spec §10.1).
const queueDefinitions = [
  {
    name: 'push-broadcast',
    description: 'Envia broadcast de web push em lotes com concorrência limitada (at-least-once).',
    handler: (data) => {
      return pushSubscription.sendToAll(data);
    },
  },
];

export default Object.freeze({ jobDefinitions, queueDefinitions, timezone });
export { jobDefinitions, queueDefinitions, timezone };
```

`infra/worker.js` — extrair o handler de `work` para uma função interna e adicionar após o loop de `jobDefinitions`:

```js
import { jobDefinitions, queueDefinitions } from 'jobs/index.js';

function createWorkHandler(definition) {
  return async (jobs) => {
    for (const job of jobs) {
      const startedAt = Date.now();

      try {
        const result = await definition.handler(job.data);

        logger.info({
          message: 'Job concluído.',
          payload: {
            job_id: job.id,
            job_name: job.name,
            duration_ms: Date.now() - startedAt,
            status: 'completed',
            result,
          },
        });
      } catch (error) {
        logger.error(
          snakeize({
            message: 'Job falhou.',
            job_id: job.id,
            job_name: job.name,
            duration_ms: Date.now() - startedAt,
            status: 'failed',
            error_message: error?.message,
            error_location_code: error?.errorLocationCode,
            stack: error?.stack,
          }),
        );

        throw error;
      }
    }
  };
}

// ... loop cron atual usando createWorkHandler(jobDefinition) ...

for (const queueDefinition of queueDefinitions) {
  await boss.createQueue(queueDefinition.name);
  await boss.work(queueDefinition.name, { batchSize: 1 }, createWorkHandler(queueDefinition));

  logger.info({
    message: 'Fila sob demanda registrada.',
    payload: { queue_name: queueDefinition.name },
  });
}
```

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add jobs/index.js infra/worker.js tests/unit/jobs.test.js
git commit -m "feat(jobs): fila sob demanda push-broadcast no worker"
```

---

### Task 3: `models/push-subscription.js` em lotes + rota 202

**Files:**

- Modify: `models/push-subscription.js`, `pages/api/v1/push/send/index.public.js`
- Test: `tests/unit/models/push-subscription.test.js` (novo), `tests/integration/api/v1/push/send/post.test.js` (novo)

**Interfaces:**

- Produces: `sendToAll(payload, options)` com lotes de `SEND_BATCH_SIZE = 100` e concorrência `SEND_CONCURRENCY = 10` (pool com `Promise.allSettled`); falha individual conta `failed` e não rejeita; 404/410 removem inscrição; sem VAPID → `{ sent: 0, failed: 0, skipped: 'vapid-not-configured' }`; erro fatal (`findAll`) rejeita → retry do job. Exportar também `runWithConcurrency` para teste.
- Produces: rota `POST /api/v1/push/send` valida corpo (como hoje), enfileira `push-broadcast` e responde **202** `{ queued: true, job_id }` — sem webpush na request.
- Consumes: `infra/queue.js.enqueue` (Task 1), `web-push`.

- [ ] **Step 1: Escrever o teste unitário**

```js
// tests/unit/models/push-subscription.test.js
vi.mock('web-push', () => ({
  sendNotification: vi.fn(),
  setVapidDetails: vi.fn(),
}));

vi.mock('infra/database.js', () => ({
  default: { query: vi.fn().mockResolvedValue({ rows: [] }) },
}));

import database from 'infra/database.js';
import pushSubscription, { runWithConcurrency, SEND_BATCH_SIZE, SEND_CONCURRENCY } from 'models/push-subscription.js';
import { sendNotification as webpushSendNotification } from 'web-push';

function fakeSubscription(index) {
  return { id: String(index), endpoint: `https://push.example/${index}`, p256dh: 'p', auth: 'a' };
}

describe('models/push-subscription — sendToAll em lotes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VAPID_PUBLIC_KEY = 'pub';
    process.env.VAPID_PRIVATE_KEY = 'priv';
    database.query.mockResolvedValue({ rows: [] });
  });

  test('sem VAPID → skipped', async () => {
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;

    const result = await pushSubscription.sendToAll({ title: 't', body: 'b' });

    expect(result).toStrictEqual({ sent: 0, failed: 0, skipped: 'vapid-not-configured' });
    expect(webpushSendNotification).not.toHaveBeenCalled();
  });

  test('payload é serializado e enviado por inscrição', async () => {
    database.query.mockResolvedValueOnce({ rows: [fakeSubscription(1), fakeSubscription(2)] });

    const result = await pushSubscription.sendToAll({ title: 't', body: 'b', url: '/x' });

    expect(result).toStrictEqual({ sent: 2, failed: 0 });
    expect(webpushSendNotification).toHaveBeenCalledTimes(2);
    expect(JSON.parse(webpushSendNotification.mock.calls[0][1])).toStrictEqual({ title: 't', body: 'b', url: '/x' });
  });

  test('falha individual não derruba o lote; 404/410 removem a inscrição', async () => {
    database.query
      // findAll
      .mockResolvedValueOnce({ rows: [fakeSubscription(1), fakeSubscription(2), fakeSubscription(3)] });

    webpushSendNotification
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }))
      .mockRejectedValueOnce(new Error('timeout qualquer'));

    const result = await pushSubscription.sendToAll({ title: 't', body: 'b' });

    expect(result).toStrictEqual({ sent: 1, failed: 2 });
    expect(database.query).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringContaining('DELETE FROM push_subscriptions') }),
    );
  });

  test('respeita concorrência máxima (pool simples)', async () => {
    const subscriptions = Array.from({ length: 25 }, (_, index) => fakeSubscription(index));
    database.query.mockResolvedValueOnce({ rows: subscriptions });

    let inFlight = 0;
    let maxInFlight = 0;

    webpushSendNotification.mockImplementation(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
    });

    await pushSubscription.sendToAll({ title: 't', body: 'b' });

    expect(maxInFlight).toBeLessThanOrEqual(SEND_CONCURRENCY);
    expect(SEND_BATCH_SIZE).toBe(100);
  });

  test('erro fatal (findAll) rejeita → retry do job', async () => {
    database.query.mockRejectedValueOnce(new Error('conexão caiu'));

    await expect(pushSubscription.sendToAll({ title: 't', body: 'b' })).rejects.toThrow('conexão caiu');
  });

  test('runWithConcurrency preserva resultado por item', async () => {
    const results = await runWithConcurrency([1, 2, 3], 2, async (value) => value * 2);

    expect(results).toStrictEqual([2, 4, 6]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/push-subscription.test.js` → FAIL (sem pool: o teste de concorrência com 25 itens serial passa `maxInFlight <= 10`, mas `runWithConcurrency`/exports não existem → erro de import).

- [ ] **Step 3: Implementar**

```js
// models/push-subscription.js — substituir sendToAll
export const SEND_BATCH_SIZE = 100;
export const SEND_CONCURRENCY = 10;

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runner() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(items[index]);
    }
  }

  // allSettled: nenhuma falha de worker derruba o lote (falha individual já é
  // tratada dentro do worker; isto é a segunda barreira).
  await Promise.allSettled(Array.from({ length: Math.min(concurrency, items.length) }, runner));

  return results;
}

async function sendOne(subscription, payload, options) {
  try {
    await webpushSendNotification(
      { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
      JSON.stringify(payload),
    );

    return 'sent';
  } catch (error) {
    if (error.statusCode === 404 || error.statusCode === 410) {
      await removeExpiredSubscription(subscription.endpoint, options);
    }

    return 'failed';
  }
}

async function sendToAll(payload, options = {}) {
  if (!configureVapid()) {
    return { sent: 0, failed: 0, skipped: 'vapid-not-configured' };
  }

  const subscriptionsFound = await findAll(options);
  let sent = 0;
  let failed = 0;

  for (let index = 0; index < subscriptionsFound.length; index += SEND_BATCH_SIZE) {
    const batch = subscriptionsFound.slice(index, index + SEND_BATCH_SIZE);
    const outcomes = await runWithConcurrency(batch, SEND_CONCURRENCY, (subscription) =>
      sendOne(subscription, payload, options),
    );

    for (const outcome of outcomes) {
      if (outcome === 'sent') {
        sent += 1;
      } else {
        failed += 1;
      }
    }
  }

  return { sent, failed };
}
```

Exportar `runWithConcurrency`, `SEND_BATCH_SIZE`, `SEND_CONCURRENCY` no default congelado. Erro em `findAll` continua propagando (reject → job retry).

- [ ] **Step 4: Rodar unitário e ver passar**

`npx vitest run --project unit tests/unit/models/push-subscription.test.js` → PASS.

- [ ] **Step 5: Escrever o teste de integração da rota**

```js
// tests/integration/api/v1/push/send/post.test.js
import database from 'infra/database.js';
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('POST /api/v1/push/send', () => {
  test('sem permissão → 403', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/push/send');
    await requestBuilder.buildUser();

    const { response } = await requestBuilder.post({ title: 't', body: 'b' });

    expect(response.status).toBe(403);
  });

  test('com publish:content → 202 { queued, job_id } e job gravado na fila', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/push/send');
    await requestBuilder.buildUser({ with: ['publish:content'] });

    const { response, responseBody } = await requestBuilder.post({ title: 't', body: 'b', push_url: '/x' });

    expect(response.status).toBe(202);
    expect(responseBody.queued).toBe(true);
    expect(responseBody.job_id).toBeTruthy();

    const stored = await database.query({
      text: 'SELECT queue_name, state FROM pgboss.job WHERE id = $1;',
      values: [responseBody.job_id],
    });

    expect(stored.rows[0]).toMatchObject({ queue_name: 'push-broadcast', state: 'created' });
  });

  test('corpo inválido → 400', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/push/send');
    await requestBuilder.buildUser({ with: ['publish:content'] });

    const { response } = await requestBuilder.post({ body: 'sem título' });

    expect(response.status).toBe(400);
  });
});
```

- [ ] **Step 6: Rodar integração e ver passar**

```powershell
$env:DATABASE_URL=''; $env:UPSTASH_REDIS_REST_URL=''; $env:UPSTASH_REDIS_REST_TOKEN=''
npx vitest run --project integration --maxWorkers=2 tests/integration/api/v1/push/send/post.test.js > "$env:TEMP\vitest-push.log" 2>&1
```

→ PASS.

- [ ] **Step 7: Lint + commit**

```bash
git add models/push-subscription.js pages/api/v1/push/send/index.public.js tests/unit/models/push-subscription.test.js tests/integration/api/v1/push/send/post.test.js
git commit -m "feat(push): broadcast via fila pg-boss com lotes e rota 202"
```

---

### Task 4: `infra/rate-limit.js` — limite antes do Upstash, cache de instâncias, `isSensitiveRoute`

**Files:**

- Modify: `infra/rate-limit.js`
- Test: `tests/unit/infra/rate-limit.test.js` (estender)

**Interfaces:**

- Produces: `check(request)` resolve `getLimit(method, path, ip)` **primeiro** — sem limite → `{ success: true }` sem tocar Upstash; com limite e credenciais ausentes → `ServiceError` 503 `MIDDLEWARE:RATE_LIMIT:CHECK:ENV_MISSING` (qualquer runtime, não só serverless); com credenciais → `Ratelimit` cacheado por processo (`requests:window`), timeout 4s mantido.
- Produces: `getLimit` com `RATE_LIMITS` inválido → `ServiceError` 503 `MIDDLEWARE:RATE_LIMIT:GET_LIMIT:INVALID_CONFIG`.
- Produces: `isSensitiveRoute(method, path)` → true apenas para as chaves explícitas do mapa (`POST /api/v1/sessions`, `DELETE /api/v1/sessions`, `POST /api/v1/users`, `PATCH /api/v1/activation`, `POST /api/v1/recovery`, `PATCH /api/v1/recovery`, `POST /api/v1/contents`).
- Mantém: `RATE_LIMITS` merge sobre defaults; `rateLimitPaths: []` default (dev/test nunca limita).

- [ ] **Step 1: Escrever os testes**

```js
// acrescentar em tests/unit/infra/rate-limit.test.js
describe('rate limit — ordem de avaliação e fail-closed', () => {
  it('sem RATE_LIMITS, check não toca Upstash nem exige credenciais', async () => {
    const result = await withEnvironment(
      { RATE_LIMITS: undefined, UPSTASH_REDIS_REST_URL: undefined, UPSTASH_REDIS_REST_TOKEN: undefined },
      () => rateLimit.check({ method: 'GET', nextUrl: { pathname: '/api/v1/contents' }, headers: {} }),
    );

    expect(result).toStrictEqual({ success: true });
  });

  it('com limite e sem credenciais → ServiceError 503 citando as variáveis', async () => {
    await expect(
      withEnvironment(
        {
          RATE_LIMITS: JSON.stringify({ rateLimitPaths: ['/api/v1'] }),
          UPSTASH_REDIS_REST_URL: undefined,
          UPSTASH_REDIS_REST_TOKEN: undefined,
        },
        () => rateLimit.check({ method: 'POST', nextUrl: { pathname: '/api/v1/contents' }, headers: {} }),
      ),
    ).rejects.toMatchObject({
      statusCode: 503,
      errorLocationCode: 'MIDDLEWARE:RATE_LIMIT:CHECK:ENV_MISSING',
      action: expect.stringContaining('UPSTASH_REDIS_REST_URL'),
    });
  });

  it('RATE_LIMITS inválido → ServiceError 503', () => {
    expect(() =>
      withEnvironment({ RATE_LIMITS: '{não é json' }, () => rateLimit.getLimit('GET', '/api/v1/status', '127.0.0.1')),
    ).toThrow(expect.objectContaining({ statusCode: 503 }));
  });

  it('isSensitiveRoute cobre as chaves explícitas e nada além', () => {
    expect(rateLimit.isSensitiveRoute('POST', '/api/v1/sessions')).toBe(true);
    expect(rateLimit.isSensitiveRoute('DELETE', '/api/v1/sessions')).toBe(true);
    expect(rateLimit.isSensitiveRoute('POST', '/api/v1/users')).toBe(true);
    expect(rateLimit.isSensitiveRoute('PATCH', '/api/v1/activation')).toBe(true);
    expect(rateLimit.isSensitiveRoute('POST', '/api/v1/recovery')).toBe(true);
    expect(rateLimit.isSensitiveRoute('PATCH', '/api/v1/recovery')).toBe(true);
    expect(rateLimit.isSensitiveRoute('POST', '/api/v1/contents')).toBe(true);

    expect(rateLimit.isSensitiveRoute('GET', '/api/v1/contents')).toBe(false);
    expect(rateLimit.isSensitiveRoute('GET', '/api/v1/status')).toBe(false);
    expect(rateLimit.isSensitiveRoute('POST', '/api/v1/billing/checkout')).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/infra/rate-limit.test.js` → FAIL (sem limite, `check` atual exige credenciais fora de serverless? — não: hoje dev retorna success, mas com `rateLimitPaths` vazio e credenciais ausentes o `check` atual retorna success antes de `getLimit`; o caso "com limite e sem credenciais" em runtime não-serverless hoje retorna success sem limitar → FAIL esperado; `isSensitiveRoute` não existe).

- [ ] **Step 3: Implementar**

```js
// infra/rate-limit.js — reordenação e novos exports
const SENSITIVE_ROUTES = new Set([
  'POST /api/v1/sessions',
  'DELETE /api/v1/sessions',
  'POST /api/v1/users',
  'PATCH /api/v1/activation',
  'POST /api/v1/recovery',
  'PATCH /api/v1/recovery',
  'POST /api/v1/contents',
]);

function isSensitiveRoute(method, path) {
  return SENSITIVE_ROUTES.has(`${method} ${path}`);
}

const ratelimitInstances = new Map();

function getRatelimitInstance(limit) {
  const cacheKey = `${limit.requests}:${limit.window}`;

  if (!ratelimitInstances.has(cacheKey)) {
    ratelimitInstances.set(
      cacheKey,
      new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(limit.requests, limit.window) }),
    );
  }

  return ratelimitInstances.get(cacheKey);
}

async function check(request) {
  // 1) O limite é resolvido ANTES de qualquer contato com o Upstash: sem
  // `rateLimitPaths`, dev/test nunca toca o serviço (spec §10.2).
  const limit = getLimit(request.method, request.nextUrl.pathname, ip.extractFromRequest(request));

  if (!limit) {
    return { success: true };
  }

  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    throw new ServiceError({
      message: 'Variáveis de ambiente UPSTASH_REDIS_REST_URL ou UPSTASH_REDIS_REST_TOKEN não encontradas.',
      action: 'Configure UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN ou remova os paths de RATE_LIMITS.',
      context: {
        upstashRedisRestUrl: Boolean(process.env.UPSTASH_REDIS_REST_URL),
        upstashRedisRestToken: Boolean(process.env.UPSTASH_REDIS_REST_TOKEN),
      },
      errorLocationCode: 'MIDDLEWARE:RATE_LIMIT:CHECK:ENV_MISSING',
      statusCode: 503,
    });
  }

  let timeout;

  try {
    const timeoutPromise = new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Upstash não respondeu dentro de 4s.')), 4000);
    });

    return await Promise.race([getRatelimitInstance(limit).limit(limit.identifier), timeoutPromise]);
  } catch (error) {
    throw new ServiceError({
      message: error.message,
      action: 'Verifique se o serviço Upstash está disponível.',
      stack: error.stack,
      context: { method: request.method, path: request.nextUrl.pathname },
      errorLocationCode: 'MIDDLEWARE:RATE_LIMIT:CHECK',
    });
  } finally {
    clearTimeout(timeout);
  }
}

function parseRateLimitsFromEnvironment() {
  if (!process.env.RATE_LIMITS) {
    return {};
  }

  try {
    return JSON.parse(process.env.RATE_LIMITS);
  } catch (error) {
    throw new ServiceError({
      message: 'A variável RATE_LIMITS não é um JSON válido.',
      action: 'Corrija o JSON de RATE_LIMITS no ambiente.',
      errorLocationCode: 'MIDDLEWARE:RATE_LIMIT:GET_LIMIT:INVALID_CONFIG',
      statusCode: 503,
      cause: error.stack,
    });
  }
}
```

`getLimit` passa a usar `parseRateLimitsFromEnvironment()`. Exportar `isSensitiveRoute` no default congelado.

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add infra/rate-limit.js tests/unit/infra/rate-limit.test.js
git commit -m "fix(rate-limit): limite resolvido antes do Upstash, cache de clientes e rotas sensíveis"
```

---

### Task 5: `middleware.public.js` — fail-closed em rota sensível

**Files:**

- Modify: `middleware.public.js`
- Test: `tests/unit/infra/rate-limit.test.js` (comportamento do helper já coberto); verificação manual opcional (nota abaixo)

**Interfaces:**

- Produces: no `catch` do rate limit — rota sensível (`rateLimit.isSensitiveRoute(method, path)`) → `503` JSON `{ message, action }` (sem rewrite 429); rotas gerais → log + `NextResponse.next()` (fail-open). Rewrites 429 (`rate-limit-reached[-sessions]`) permanecem para limite estourado.
- Nota de design: erro só chega ao catch quando o rate limit está configurado (sem `RATE_LIMITS` não há erro); logo `sensível + erro ⇒ 503` cobre "config presente ou erro de config" da spec §10.2.

- [ ] **Step 1: Implementar**

```js
// middleware.public.js — bloco catch
  } catch (error) {
    logger.error(snakeize({ message: error.message, ...error }));

    if (rateLimit.isSensitiveRoute(request.method, url.pathname)) {
      return new NextResponse(JSON.stringify({ message: error.message, action: error.action }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });
    }

    return NextResponse.next();
  }
```

`.env.example` — no bloco do rate limit, comentário explícito:

```bash
# Rate limit (Upstash Redis - plano grátis em upstash.com).
# Sem `rateLimitPaths` nenhuma rota é limitada (infra/rate-limit.js).
# OBRIGATÓRIO em produção (SEC-008): sem `RATE_LIMITS`, nada é limitado.
```

- [ ] **Step 2: Verificação manual opcional (com Upstash real do `.env`, uma requisição)**

```powershell
# com RATE_LIMITS ligado e credenciais do .env (sem estourar limite):
# GET /api/v1/contents → 200; derrubar credenciais no processo → POST /api/v1/users → 503 JSON; GET /api/v1/contents → 200 (fail-open)
```

- [ ] **Step 3: Rodar suíte existente (regressão do middleware)**

```powershell
npx vitest run --project unit --maxWorkers=2 tests/unit/infra/rate-limit.test.js > "$env:TEMP\vitest-rl.log" 2>&1
```

→ PASS.

- [ ] **Step 4: Lint + commit**

```bash
git add middleware.public.js .env.example
git commit -m "fix(middleware): rotas sensíveis falham fechadas (503) quando o rate limit falha"
```

---

### Task 6: Turnstile sob demanda

**Files:**

- Modify: `pages/interface/components/Turnstile/index.js`
- Test: `tests/unit/interface/components/Turnstile/index.test.js` (novo, projeto `ui`)

**Interfaces:**

- Comportamento: `<Script>` da Cloudflare **não** renderiza no load inicial; carrega apenas quando (a) a fila detectar desafio (`cf-mitigated: challenge`) ou (b) `turnstile.check` for acionado; a fila existente continua esperando o `onloadTurnstileCallback`. `BLOCKED_RESPONSE_MESSAGE`/modal/`ignore` preservados.
- Mecânica: flag de estado `shouldLoadScript`; módulo `turnstile` ganha `load: () => {}` setado pelo componente (`setShouldLoadScript(true)`), chamado na inserção no desafio e pelo caminho do `check` pré-carga.

- [ ] **Step 1: Escrever o teste**

```js
// tests/unit/interface/components/Turnstile/index.test.js
import { render } from '@testing-library/react';

import Turnstile from 'pages/interface/components/Turnstile';

describe('Turnstile lazy', () => {
  it('não injeta o script da Cloudflare no primeiro render', () => {
    render(<Turnstile />);

    // O next/script (afterInteractive) injeta fora do container: olhar o document.
    expect(document.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
  });

  it('renderiza o overlay oculto sem quebrar', () => {
    const { container } = render(<Turnstile />);

    expect(container.firstChild).toBeTruthy();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/components/Turnstile/index.test.js` → FAIL (o `<Script>` ansioso está sempre no render).

- [ ] **Step 3: Implementar**

```js
// pages/interface/components/Turnstile/index.js — delta
const turnstile = {
  ignore: false,
  queue: [],
  check: () => {},
  load: () => {}, // setado pelo componente; carrega o script sob demanda
};

export default function Turnstile() {
  const [isInteractive, setIsInteractive] = useState(false);
  const [shouldLoadScript, setShouldLoadScript] = useState(false);
  // ...
  useEffect(() => {
    if (!sitekey || window.onloadTurnstileCallback) return;

    turnstile.load = () => setShouldLoadScript(true);

    replaceOriginalFetch();
    // ... restante igual (options, onloadTurnstileCallback) ...
  }, []);

  // no `replaceOriginalFetch`, ao enfileirar o desafio:
  //   if (turnstile.queue.length === 1) { turnstile.load(); turnstile.check(); }
  // e no handleCancel/confirm, turnstile.check() continua como está.

  return (
    // ... Box overlay igual ...
      {shouldLoadScript && (
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onloadTurnstileCallback&render=explicit" />
      )}
    // ...
  );
}
```

(`turnstile.check` pós-onload permanece igual; a fila já espera o callback.)

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add pages/interface/components/Turnstile/index.js tests/unit/interface/components/Turnstile/index.test.js
git commit -m "perf(turnstile): carrega script da Cloudflare somente sob desafio ou verificação"
```

---

### Task 7: ConsentBanner no HTML estático + `_app` com consent `null`

**Files:**

- Modify: `pages/interface/components/ConsentBanner/index.js`, `pages/_app.public.js`
- Test: `tests/unit/interface/components/ConsentBanner/index.test.js` (estender)

**Interfaces:**

- Comportamento: banner **visível por padrão** (SSR/primeiro paint — é o elemento LCP mobile medido); `useEffect` lê o `localStorage` e esconde se houver decisão salva; usuário recorrente vê flash curto (trade-off aceito na spec §10.3.2). `_app` inicia `analyticsConsent = null` (banner renderiza no SSR); `Analytics hasConsent={analyticsConsent === 'accepted'}` (não carrega antes do consentimento real).
- Consumes: `readAnalyticsConsent` (existente).

- [ ] **Step 1: Escrever/atualizar o teste**

```js
// tests/unit/interface/components/ConsentBanner/index.test.js — acrescentar
import { renderToString } from 'react-dom/server';

it('aparece no HTML do servidor (SSR) — banner no primeiro paint (LCP)', () => {
  const html = renderToString(<ConsentBanner />);

  expect(html).toContain('Consentimento de cookies');
});
```

(Os 4 testes existentes continuam passando sem mudança: com o estado inicial visível, "aparece na primeira visita" vira trivialmente verdadeiro e "não aparece quando já existe decisão salva" continua coberto pelo efeito de hidratação. `renderToString` não roda efeitos — prova o que o HTML estático entrega.)

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/components/ConsentBanner/index.test.js` → FAIL (o teste novo falha: hoje `isVisible` inicia `false`, então o SSR não renderiza o banner).

- [ ] **Step 3: Implementar**

```js
// pages/interface/components/ConsentBanner/index.js
export default function ConsentBanner({ onDecide }) {
  // Visível por padrão: o banner precisa estar no HTML estático (é o LCP
  // mobile medido); usuários com decisão salva o veem só até a hidratação.
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (readAnalyticsConsent() !== null) {
      setIsVisible(false);
    }
  }, []);
  // ... resto igual ...
}
```

```js
// pages/_app.public.js — delta
const [analyticsConsent, setAnalyticsConsent] = useState(null);
// useEffect de leitura permanece igual
```

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS (todos os testes do arquivo).

- [ ] **Step 5: Lint + commit**

```bash
git add pages/interface/components/ConsentBanner/index.js pages/_app.public.js tests/unit/interface/components/ConsentBanner/index.test.js
git commit -m "perf(consent): banner de consentimento no HTML estático e oculto pós-hidratação"
```

---

### Task 8: HeroCard com dimensão reservada (PERF-005)

**Files:**

- Modify: `pages/interface/components/HeroCard/index.js`
- Test: `tests/unit/interface/components/HeroCard/index.test.js` (estender)

**Interfaces:**

- Produces: imagem com `aspect-ratio: 16/9`, `width: 100%`, `objectFit: cover` — sem CLS ao carregar imagem externa; `alt`/`loading`/`referrerPolicy` preservados; teto visual (`maxHeight: 480px`) **removido** (conflitaria com o espaço reservado); verificação visual no gate.

- [ ] **Step 1: Escrever o teste**

```js
// tests/unit/interface/components/HeroCard/index.test.js — acrescentar
it('reserva proporção 16/9 via CSS (sem CLS na imagem externa)', () => {
  const { container } = render(<HeroCard imageUrl="https://example.com/foto.jpg" />);

  const hasAspectRatio = Array.from(document.querySelectorAll('style')).some((style) =>
    style.textContent.includes('aspect-ratio'),
  );

  expect(container.querySelector('img')).toBeTruthy();
  expect(hasAspectRatio).toBe(true);
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/components/HeroCard/index.test.js` → FAIL (sem `aspect-ratio` no CSS gerado).

- [ ] **Step 3: Implementar**

```js
// pages/interface/components/HeroCard/index.js — sx da imagem
          sx={{
            display: 'block',
            width: '100%',
            aspectRatio: '16 / 9',
            objectFit: 'cover',
            borderRadius: '6px',
            backgroundColor: 'canvas.subtle',
          }}
```

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add pages/interface/components/HeroCard/index.js tests/unit/interface/components/HeroCard/index.test.js
git commit -m "perf(hero): reserva proporção 16/9 no HeroCard para eliminar CLS (PERF-005)"
```

---

### Task 9: Título A/B derivado sem troca em dois passos (PERF-006)

**Files:**

- Modify: `pages/interface/components/ContentList/index.js` (`ContentTitleLink`)
- Test: `tests/unit/interface/components/ContentList/index.test.js` (novo, projeto `ui`)

**Interfaces:**

- Produces: título derivado com `useMemo` a partir de `abTitlePercent`/`contentObject` — sem `useState`+`useEffect`; `handleClick` e tracking `ab-title-click` inalterados; com `AB_TITLE_PERCENT=0` comportamento idêntico (título controle, zero troca).

- [ ] **Step 1: Escrever o teste**

```js
// tests/unit/interface/components/ContentList/index.test.js
import { render, screen } from '@testing-library/react';

import ContentList from 'pages/interface/components/ContentList';

const mocks = vi.hoisted(() => ({ abTitlePercent: 0 }));

vi.mock('swr', () => ({
  default: (key) =>
    key === '/api/v1/configuration'
      ? { data: { body: { ab_title_percent: mocks.abTitlePercent } } }
      : { data: undefined },
}));

function buildList() {
  return [
    {
      id: 'c1',
      title: 'Título controle',
      variant: 'Título variante B',
      owner_username: 'autor',
      slug: 'materia',
      published_at: new Date().toISOString(),
      tabcoins: 3,
      tabcoins_credit: 3,
      tabcoins_debit: 0,
      children_deep_count: 0,
    },
  ];
}

describe('ContentList — título A/B derivado', () => {
  afterEach(() => {
    mocks.abTitlePercent = 0;
  });

  it('com percent 0 renderiza o título controle imediatamente (zero troca)', () => {
    render(<ContentList contentList={buildList()} paginationBasePath="/pagina" />);

    expect(screen.getByText('Título controle')).toBeTruthy();
  });

  it('com percent 100 o título variante é derivado no primeiro render', () => {
    mocks.abTitlePercent = 100;

    render(<ContentList contentList={buildList()} paginationBasePath="/pagina" />);

    // Derivado no primeiro render: nenhum segundo paint necessário.
    expect(screen.getByText('Título variante B')).toBeTruthy();
  });
});
```

(`AB_TITLE_PERCENT=100` força o bucket B para qualquer usuário — ver `titleVariant.getBucket`/`pickVariant`.)

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/components/ContentList/index.test.js` → FAIL no caso 100 (hoje o primeiro render mostra o controle e o swap só acontece no efeito).

- [ ] **Step 3: Implementar**

```js
// pages/interface/components/ContentList/index.js — ContentTitleLink
function ContentTitleLink({ contentObject, abTitlePercent }) {
  // Valor derivado: sem useState/useEffect, o título correto está no primeiro
  // render (PERF-006). Com percent 0 o controle é mantido e nada troca.
  const picked = useMemo(() => {
    if (!abTitlePercent || !contentObject.variant) {
      return { title: contentObject.title, variant: 'A' };
    }

    return titleVariant.getTitle({
      contentId: contentObject.id,
      controlTitle: contentObject.title,
      variantTitle: contentObject.variant,
      userAgent: typeof window === 'undefined' ? undefined : window.navigator?.userAgent,
      percent: abTitlePercent,
    });
  }, [abTitlePercent, contentObject.id, contentObject.title, contentObject.variant]);

  function handleClick() {
    if (!abTitlePercent) return;

    const variant = titleVariant.pickVariant({
      contentId: contentObject.id,
      userAgent: window.navigator?.userAgent,
      percent: abTitlePercent,
    });

    window.umami?.track?.('ab-title-click', { variant, content_id: contentObject.id });
  }

  return (
    <Link
      sx={{ wordWrap: 'break-word' }}
      href={`/${contentObject.owner_username}/${contentObject.slug}`}
      onClick={handleClick}>
      {picked.title}
    </Link>
  );
}
```

Atualizar o import de react para `{ useMemo }` (remover `useEffect`/`useState` se ficarem sem uso no arquivo).

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add pages/interface/components/ContentList/index.js tests/unit/interface/components/ContentList/index.test.js
git commit -m "perf(ab): título A/B derivado sem troca em dois passos (PERF-006)"
```

---

### Task 10: JS compartilhado por rota — medir, cortar culpados, re-medir

**Files (alvo provável, confirmar por evidência):**

- Modify: `pages/status/index.public.js` (`Graph`/vis-network), `pages/painel/metricas/index.public.js` (`Charts`/recharts), `pages/[username]/[slug]/index.public.js` (`Confetti`/react-confetti), consumers de barrel `@/TabNewsUI` que puxem os mesmos módulos
- Test: regressão via suíte `ui` + smoke manual das páginas afetadas

**Interfaces:**

- Produces: componentes pesados carregados via `next/dynamic` (com `ssr: false` quando o componente é só efeito/visual pós-pintura, ex. `Confetti`) ou via import direto do módulo (evitando barrel) conforme o culpado real medido.

- [ ] **Step 1: Medir antes (build)**

```powershell
$env:DATABASE_URL=''; $env:NEXT_BUILD_CPUS='1'
npm run build 2>&1 | Out-File "$env:TEMP\build-antes.txt"
# Registrar "First Load JS" de /, /[username]/[slug], /status, /painel/metricas em notas da task
```

- [ ] **Step 2: Identificar culpados**

Verificar na saída do build/Lighthouse (`unused-javascript`) quais libs compartilhadas (recharts, vis-network, react-confetti, mermaid via Markdown) caem em chunks globais. Confirmar quem importa o quê (`git grep -n "from '@/Graph'\|from '@/Charts'\|Confetti"`).

- [ ] **Step 3: Aplicar cortes mínimos**

```js
// exemplo: pages/status/index.public.js
import dynamic from 'next/dynamic';

const Graph = dynamic(() => import('@/Graph'), {
  ssr: false, // gráfico animado só existe pós-hidratação
  loading: () => null,
});
```

Preferir import direto (`import Graph from '@/Graph'`) quando o problema for o barrel; usar `next/dynamic` quando o módulo puder sair do chunk compartilhado. **Não** tornar `Viewer`/`Editor` dinâmicos sem evidência de que estão no chunk compartilhado da home — matéria depende deles.

- [ ] **Step 4: Re-medir e validar**

```powershell
$env:NEXT_BUILD_CPUS='1'
npm run build 2>&1 | Out-File "$env:TEMP\build-depois.txt"
```

Comparar First Load JS de `/` e matéria (antes/depois); smoke: `/status`, `/painel/metricas`, matéria, `/publicar` renderizam e console sem erros (Playwright/`browser-qa`).

- [ ] **Step 5: Lint + commit**

```bash
git add -A pages
git commit -m "perf(bundle): separa libs pesadas (recharts/vis-network/confetti) em chunks por rota"
```

---

### Task 11: CSP por evidência do build

**Files:**

- Modify: `next.config.js` (`buildContentSecurityPolicy()` + comentário do topo)
- Test: validação com navegador real (Playwright/console) — sem violação de CSP nas rotas principais

**Interfaces:**

- Produces: `script-src` **sem** `'unsafe-inline'` (com hashes se necessário) quando o HTML pré-renderizado não tiver script inline executável (ou tiver conjunto fixo); caso o inline varie por página/build → mantém `'unsafe-inline'` e registra a evidência para o ADR-7 (escrito no Bloco 3). `style-src` mantém `'unsafe-inline'` (styled-components injeta `<style>` em runtime).

- [ ] **Step 1: Inspecionar o HTML pré-renderizado**

```powershell
$env:NEXT_BUILD_CPUS='1'; npm run build
# Scripts inline por página (ignorar data blocks type="application/json" como __NEXT_DATA__):
Get-ChildItem .next/server/app -Filter *.html -Recurse | ForEach-Object {
  $html = Get-Content $_.FullName -Raw
  $inline = [regex]::Matches($html, '<script(?![^>]*type="application/json")(?![^>]*\bsrc=)[^>]*>')
  if ($inline.Count -gt 0) { "$($_.Name): $($inline.Count) inline executável(is)" }
}
```

- [ ] **Step 2: Decidir pela evidência**

- **Sem inline executável (ou conjunto fixo e idêntico entre páginas):** remover `'unsafe-inline'` de `script-src` em `next.config.js` (usar hashes `'sha256-...'` somente se restar algum inline fixo). Atualizar o comentário do topo com o número real de páginas pré-renderizadas.
- **Inline variável:** manter `'unsafe-inline'`, registrar a contagem/locais medidos (para o ADR-7) e atualizar o comentário do topo.

- [ ] **Step 3: Validar com navegador real**

Playwright (MCP `playwright` ou script): navegar `/`, `/pagina`, matéria, `/assinatura`, `/status` — console **sem** erro `Refused to execute inline script` nem quebra de hidratação.

- [ ] **Step 4: Commit (caminho escolhido)**

```bash
# se removeu:
git add next.config.js
git commit -m "fix(csp): remove unsafe-inline de script-src com evidência do build"

# se manteve:
git add next.config.js
git commit -m "docs(csp): registra evidência do inline por página para o ADR-7"
```

---

### Task 12: Gate do Bloco 2

**Files:** `docs/audit/10_LIGHTHOUSE_BASELINE.md` (resultado)

- [ ] **Step 1: Suíte completa**

```powershell
$env:DATABASE_URL=''; $env:UPSTASH_REDIS_REST_URL=''; $env:UPSTASH_REDIS_REST_TOKEN=''
npx vitest run --project unit --maxWorkers=2 > "$env:TEMP\vitest-unit.log" 2>&1
npx vitest run --project ui --maxWorkers=2 > "$env:TEMP\vitest-ui.log" 2>&1
npx vitest run --project integration --maxWorkers=2 > "$env:TEMP\vitest-integration.log" 2>&1
```

Todos PASS (inclui fila/push/rate limit novos).

- [ ] **Step 2: Build + servidor local (envs limpas) + smoke das rotas principais**

`/` (banner visível, sem Turnstile no load), busca, matéria (editor/Markdown OK, hero sem CLS visual), `/publicar`, painel editorial, `/conta/seguranca`, `/status` (graph carrega), `/painel/metricas` (charts carregam), console limpo.

- [ ] **Step 3: Lighthouse antes/depois**

```powershell
npm run lighthouse 2>&1 | Out-File "$env:TEMP\lighthouse-p3.log"
```

Registrar em `docs/audit/10_LIGHTHOUSE_BASELINE.md` (seção "Pós-P3 — Bloco 2"): números reais por rota/preset, comparação com baseline (58/95 home, 78/95 matéria), causas remanescentes medidas. Critério: ≥ 90 mobile e desktop; se mobile ficar abaixo, registrar número e causas sem inflar (desktop ≥ 90 obrigatório).

- [ ] **Step 4: Seed local e registro**

`$env:DATABASE_URL=''; npm run services:seed`; atualizar work state com resultado (números alcançados, evidência CSP escolhida — insumo do ADR-7 no Bloco 3).

- [ ] **Step 5: Commit do doc**

```bash
git add docs/audit/10_LIGHTHOUSE_BASELINE.md
git commit -m "docs(perf): registra resultado lighthouse pós bloco 2 do P3"
```
