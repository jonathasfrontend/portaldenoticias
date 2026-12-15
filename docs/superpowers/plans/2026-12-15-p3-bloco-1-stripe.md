# P3 Bloco 1 — Gateway Stripe real (env-gated) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provider `stripe` real em `models/billing.js` — checkout via Checkout Session (assinatura recorrente) e webhook com verificação `stripe-signature` — sem SDK (`fetch` + `node:crypto`), validado localmente com webhook simulado e testes, sem credenciais reais. Entitlement de assinatura só nasce no webhook; renovação estende `expires_at`; cancelamento e reembolso **total** revogam (parcial ignorado); revogação é pegajosa (tombstone) e cobre inversão de ordem de eventos; replay é idempotente; checkout duplicado → 409. `dev` segue para testes locais e é bloqueado em produção (checkout **e** webhook).

**Architecture:** Novo `infra/stripe.js` com primitivas REST e assinatura (fetch injetável, testável sem rede). `models/entitlement.js` ganha upsert com `GREATEST` (extensão) e `revokeWithTombstone` (linha já revogada para ordem invertida). `models/billing.js` resolve provider (`body` → `BILLING_PROVIDER` → `dev`), guarda 409 para assinatura ativa antes de qualquer ramo, cria Checkout Session com `Idempotency-Key` determinística e processa o webhook Stripe com despacho por `event.type` e resolução tolerante de metadata/período. A rota do webhook despacha por header (`stripe-signature` → Stripe; senão HMAC legado `dev`). UI `/assinatura` redireciona para `checkout_url` absoluta, trata 409 e revalida em `?checkout=sucesso`. Simulador local assina eventos reais no formato Stripe.

**Tech Stack:** Next.js 15 pages router, Node 22, PostgreSQL local (`postgres-dev`), Joi, pg-boss (não usado neste bloco), SWR, Vitest (`unit`, `ui`, `integration`), script Node ESM para simulação.

**Spec:** `docs/superpowers/specs/2026-12-15-p3-escala-gateway-stripe-design.md` (§9 Stripe, §12 ordem/gates)

## Global Constraints

- Host 8 GB: validar com `$env:NEXT_BUILD_CPUS='1'; npm run build` e `npm run start`; **nunca** `next dev` nesta máquina.
- `.env` local aponta Neon/Upstash reais: subir servidor/build/serviços **sempre** com `DATABASE_URL` e `UPSTASH_*` limpos no processo (`$env:DATABASE_URL=''`) quando o alvo for o Postgres local; **nunca** `migration:run` (P3 não cria migration; Neon intocado); `services:seed` só com `DATABASE_URL` limpa (guard SEC-006).
- Suíte de integração zera o banco local; rodar em blocos com `--maxWorkers=2` e saída em arquivo; ao final do bloco, `services:seed` local.
- Segredos nunca saem do `.env*`: `BILLING_WEBHOOK_SECRET`, `STRIPE_*` nunca em logs, respostas, diffs ou commits. Env do Stripe nunca ecoa chave nem header `Authorization`.
- `core.autocrlf=true`: `npx eslint <arquivos> --max-warnings 0` e `npx prettier --check <arquivos>` antes de cada commit.
- Commits semânticos locais; **push só com OK explícito do Jonathas**; `.superpowers/**` não commitado.
- Mensagens de erro em PT-BR com `message`, `action` e `errorLocationCode` no padrão `INFRA:...`/`MODEL:...`.
- Os testes de integração de billing assumem que o servidor foi subido com `NODE_ENV='test'` e segredos de teste no processo: `$env:NODE_ENV='test'; $env:STRIPE_WEBHOOK_SECRET='whsec_test_local'; $env:BILLING_WEBHOOK_SECRET='whsec_test_local'` antes de `npm run start`. Motivo verificado no código do Next: o `next start` só define `NODE_ENV=production` quando a variável não existe (`next/dist/server/lib/router-server.js:101-103`); sem isso, os guards de produção do provider `dev` derrubariam os casos locais (checkout dev 201 e webhook legado 200). Vale SÓ na máquina local — em produção de verdade o `NODE_ENV=production` permanece.

## Review Focus

1. **Assinatura do webhook:** corpo alterado → 401; `t` fora de 300 s → 401; múltiplos `v1` (um válido) passa; `v0` e chaves desconhecidas ignoradas; header malformado → 401; sem `STRIPE_WEBHOOK_SECRET` → 503; evento desconhecido → 200 ignorado sem tocar no banco. Testes: Tasks 1 e 5.
2. **Entitlement só no webhook:** checkout stripe não concede entitlement; `invoice.paid` concede/estende via upsert (`GREATEST`); replay idêntico → `duplicated: true`; entitlement revogada nunca volta por retry. Testes: Tasks 2, 4 e 5.
3. **Ordem invertida:** `customer.subscription.deleted`/reembolso total antes do 1º `invoice.paid` criam tombstone (linha já revogada); `invoice.paid` posterior não ressuscita; reembolso parcial → 200 ignorado. Testes: Tasks 2 e 5.
4. **Cobrança duplicada/config:** entitlement ativa → 409 **antes** de chamar o gateway (dev e stripe); `Idempotency-Key` determinística `checkout:{user_id}:{plan}:{UTC YYYY-MM-DD}`; stripe sem chaves → 503 com nomes de variáveis; resolução de provider `body` > `BILLING_PROVIDER` > `dev`; `dev` bloqueado em produção (checkout e webhook). Testes: Tasks 4 e 5.
5. **UI/rota:** header `stripe-signature` → caminho Stripe; ausente → legado dev (503 em produção); 409 mostra flash e revalida; `checkout_url` absoluta redireciona, relativa mantém flash+`mutate()`; `?checkout=sucesso` revalida em intervalo curto até a entitlement aparecer. Testes: Tasks 6 e 7.

## File Structure

```
infra/stripe.js                                            (novo)
infra/scripts/stripe-webhook-simulate.mjs                  (novo, autossuficiente)
models/billing.js                                          (modificado)
models/entitlement.js                                      (modificado)
models/validator.js                                        (modificado: provider)
pages/api/v1/billing/webhook/index.public.js               (modificado)
pages/api/v1/configuration/index.public.js                 (modificado)
pages/assinatura/index.public.js                           (modificado)
.env.example                                               (modificado)
tests/unit/infra/stripe.test.js                            (novo)
tests/unit/models/billing.test.js                          (modificado)
tests/unit/interface/pages/assinatura.test.js              (novo)
tests/integration/models/entitlement.test.js               (novo)
tests/integration/api/v1/billing/checkout/post.test.js     (novo)
tests/integration/api/v1/billing/webhook/post.test.js      (novo)
```

---

### Task 1: `infra/stripe.js` — assinatura `stripe-signature` e base URL

**Files:**

- Create: `infra/stripe.js`
- Test: `tests/unit/infra/stripe.test.js` (novo)

**Interfaces:**

- Produces: `signWebhookPayload(rawBody, secret, timestamp)` → `t=<ts>,v1=<hex>`; sem segredo → `ServiceError` 503.
- Produces: `verifyWebhookSignature(rawBody, signatureHeader, { secret, toleranceSeconds = 300, now = Date.now() })` → `void`; inválido/fora de tolerância/malformado → `UnauthorizedError` 401; sem segredo → `ServiceError` 503.
- Produces: `resolveApiBaseUrl()` → `STRIPE_API_BASE_URL` em não-produção, senão `https://api.stripe.com`.

- [ ] **Step 1: Escrever o teste**

```js
// tests/unit/infra/stripe.test.js
import crypto from 'node:crypto';

import stripe from 'infra/stripe.js';

const SECRET = 'whsec_test';
const BODY = JSON.stringify({ id: 'evt_1', type: 'invoice.paid' });

function sign(rawBody, secret, timestamp) {
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  return `t=${timestamp},v1=${signature}`;
}

describe('infra/stripe — assinatura de webhook', () => {
  const timestamp = 1_800_000_000;

  it('aceita assinatura válida', () => {
    expect(() =>
      stripe.verifyWebhookSignature(BODY, sign(BODY, SECRET, timestamp), {
        secret: SECRET,
        now: (timestamp + 60) * 1000,
      }),
    ).not.toThrow();
  });

  it('rejeita corpo alterado, segredo errado e timestamp fora da tolerância', () => {
    const header = sign(BODY, SECRET, timestamp);

    expect(() => stripe.verifyWebhookSignature(BODY + 'x', header, { secret: SECRET, now: timestamp * 1000 })).toThrow(
      expect.objectContaining({ statusCode: 401 }),
    );
    expect(() =>
      stripe.verifyWebhookSignature(BODY, sign(BODY, 'whsec_errado', timestamp), {
        secret: SECRET,
        now: timestamp * 1000,
      }),
    ).toThrow(expect.objectContaining({ statusCode: 401 }));
    expect(() =>
      stripe.verifyWebhookSignature(BODY, header, { secret: SECRET, now: (timestamp + 301) * 1000 }),
    ).toThrow(expect.objectContaining({ statusCode: 401 }));
  });

  it('aceita múltiplos v1 (um válido) e ignora v0/chaves desconhecidas', () => {
    const unknown = `t=${timestamp},v0=abcd,k=v,` + sign(BODY, SECRET, timestamp).split(',').pop();

    expect(() => stripe.verifyWebhookSignature(BODY, unknown, { secret: SECRET, now: timestamp * 1000 })).not.toThrow();
  });

  it('rejeita header malformado/ausente', () => {
    for (const header of [undefined, '', 'sem-igual', 't=abc,v1=zz', 'v1=' + 'a'.repeat(64)]) {
      expect(() => stripe.verifyWebhookSignature(BODY, header, { secret: SECRET, now: 1_800_000_000_000 })).toThrow(
        expect.objectContaining({ statusCode: 401 }),
      );
    }
  });

  it('sem segredo → 503 com nome da variável', () => {
    expect(() => stripe.verifyWebhookSignature(BODY, sign(BODY, SECRET, timestamp), { secret: undefined })).toThrow(
      expect.objectContaining({ statusCode: 503, action: expect.stringContaining('STRIPE_WEBHOOK_SECRET') }),
    );
  });

  it('signWebhookPayload produz header no formato real', () => {
    const header = stripe.signWebhookPayload(BODY, SECRET, timestamp);

    expect(header).toBe(sign(BODY, SECRET, timestamp));
  });

  it('resolveApiBaseUrl ignora STRIPE_API_BASE_URL em produção', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.STRIPE_API_BASE_URL = 'http://localhost:18999';
    process.env.NODE_ENV = 'production';
    expect(stripe.resolveApiBaseUrl()).toBe('https://api.stripe.com');
    process.env.NODE_ENV = 'test';
    expect(stripe.resolveApiBaseUrl()).toBe('http://localhost:18999');
    process.env.NODE_ENV = originalNodeEnv;
    delete process.env.STRIPE_API_BASE_URL;
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/infra/stripe.test.js` → FAIL (`infra/stripe.js` não existe).

- [ ] **Step 3: Implementar**

```js
// infra/stripe.js
import crypto from 'node:crypto';

import { ServiceError, UnauthorizedError } from 'errors';

const DEFAULT_API_BASE_URL = 'https://api.stripe.com';
const DEFAULT_TOLERANCE_SECONDS = 300;

function resolveApiBaseUrl() {
  if (process.env.NODE_ENV === 'production') {
    return DEFAULT_API_BASE_URL;
  }

  return process.env.STRIPE_API_BASE_URL || DEFAULT_API_BASE_URL;
}

function signWebhookPayload(rawBody, secret, timestamp = Math.floor(Date.now() / 1000)) {
  if (!secret) {
    throw new ServiceError({
      message: 'O segredo do webhook do Stripe não está configurado.',
      action: 'Defina "STRIPE_WEBHOOK_SECRET" no ambiente.',
      errorLocationCode: 'INFRA:STRIPE:SIGN_WEBHOOK_PAYLOAD:SECRET_NOT_FOUND',
      statusCode: 503,
    });
  }

  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  return `t=${timestamp},v1=${signature}`;
}

function parseSignatureHeader(signatureHeader) {
  if (typeof signatureHeader !== 'string' || signatureHeader.length === 0) {
    return null;
  }

  const parts = signatureHeader.split(',').map((part) => {
    const separatorIndex = part.indexOf('=');

    return separatorIndex === -1 ? null : [part.slice(0, separatorIndex).trim(), part.slice(separatorIndex + 1).trim()];
  });

  if (parts.some((part) => part === null)) {
    return null;
  }

  // `v0` e chaves desconhecidas são ignoradas por design (spec §9.2).
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);

  if (!Number.isInteger(timestamp) || signatures.length === 0) {
    return null;
  }

  return { timestamp, signatures };
}

function signaturesMatch(expectedHex, receivedHexList) {
  const expected = Buffer.from(expectedHex, 'hex');

  return receivedHexList.some((receivedHex) => {
    const received = Buffer.from(receivedHex, 'hex');

    // `timingSafeEqual` exige buffers de mesmo tamanho; comparar sem vazar
    // timing quando o comprimento difere.
    return received.length === expected.length && crypto.timingSafeEqual(received, expected);
  });
}

function verifyWebhookSignature(
  rawBody,
  signatureHeader,
  { secret = process.env.STRIPE_WEBHOOK_SECRET, toleranceSeconds = DEFAULT_TOLERANCE_SECONDS, now = Date.now() } = {},
) {
  if (!secret) {
    throw new ServiceError({
      message: 'O segredo do webhook do Stripe não está configurado.',
      action: 'Defina "STRIPE_WEBHOOK_SECRET" no ambiente.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:SECRET_NOT_FOUND',
      statusCode: 503,
    });
  }

  const parsed = parseSignatureHeader(signatureHeader);

  if (!parsed) {
    throw new UnauthorizedError({
      message: 'O header "stripe-signature" está ausente ou malformado.',
      action: 'Envie o header no formato t=timestamp,v1=assinatura.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:INVALID_HEADER',
    });
  }

  const ageInSeconds = Math.abs(Math.floor(now / 1000) - parsed.timestamp);

  if (ageInSeconds > toleranceSeconds) {
    throw new UnauthorizedError({
      message: 'O timestamp da assinatura do webhook está fora da tolerância.',
      action: 'Verifique o relógio do emissor e reenvie o evento.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:TIMESTAMP_OUT_OF_TOLERANCE',
    });
  }

  const expectedHex = crypto.createHmac('sha256', secret).update(`${parsed.timestamp}.${rawBody}`).digest('hex');

  if (!signaturesMatch(expectedHex, parsed.signatures)) {
    throw new UnauthorizedError({
      message: 'A assinatura do webhook do Stripe é inválida.',
      action: 'Verifique o segredo configurado e se o corpo não foi alterado.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:INVALID_SIGNATURE',
    });
  }
}

export { resolveApiBaseUrl, signWebhookPayload, verifyWebhookSignature };
export default Object.freeze({ resolveApiBaseUrl, signWebhookPayload, verifyWebhookSignature });
```

- [ ] **Step 4: Rodar e ver passar**

`npx vitest run --project unit tests/unit/infra/stripe.test.js` → PASS.

- [ ] **Step 5: Lint + commit**

```bash
npx eslint infra/stripe.js tests/unit/infra/stripe.test.js --max-warnings 0
npx prettier --check infra/stripe.js tests/unit/infra/stripe.test.js
git add infra/stripe.js tests/unit/infra/stripe.test.js
git commit -m "feat(stripe): assinatura e verificação de webhook stripe-signature"
```

---

### Task 2: `models/entitlement.js` — upsert com extensão e `revokeWithTombstone`

**Files:**

- Modify: `models/entitlement.js` (`grant` em L58–124; adicionar `revokeWithTombstone`)
- Test: `tests/integration/models/entitlement.test.js` (novo)

**Interfaces:**

- Produces: `grant({ user_id, plan, provider, provider_ref, expires_at }, options)` → `{ entitlement, duplicated }`:
  - linha inexistente → insere, `duplicated: false`;
  - linha ativa com `expires_at` maior → estende, `duplicated: false`;
  - linha sem mudança ou **já revogada** → inalterada, `duplicated: true`.
- Produces: `revokeWithTombstone({ provider, provider_ref, user_id, plan }, options)` → linha criada já revogada ou `revoked_at` preenchido se nulo (idempotente).
- Consumes: `models/validator.js` (`user_id`, `plan`, `provider`, `provider_ref`), `infra/database.js`.
- Sem migration: `expires_at`/`revoked_at` são nullable, `started_at` tem default.

- [ ] **Step 1: Escrever o teste de integração (comportamento real no banco local)**

```js
// tests/integration/models/entitlement.test.js
import database from 'infra/database.js';
import entitlement from 'models/entitlement.js';
import orchestrator from 'tests/orchestrator.js';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('models/entitlement — grant (upsert)', () => {
  test('insere nova entitlement', async () => {
    const { entitlement: created, duplicated } = await entitlement.grant({
      user_id: (await orchestrator.createUser()).id,
      plan: 'monthly',
      provider: 'stripe',
      provider_ref: 'sub_test_1',
    });

    expect(duplicated).toBe(false);
    expect(created.provider_ref).toBe('sub_test_1');
    expect(created.revoked_at).toBeNull();
    // default PLAN_DURATION_DAYS: monthly → ~30 dias
    expect(new Date(created.expires_at) > new Date(Date.now() + 29 * 86_400_000)).toBe(true);
  });

  test('replay idêntico não duplica', async () => {
    const input = {
      user_id: (await orchestrator.createUser()).id,
      plan: 'monthly',
      provider: 'stripe',
      provider_ref: 'sub_test_2',
    };
    await entitlement.grant(input);
    const second = await entitlement.grant(input);

    expect(second.duplicated).toBe(true);
  });

  test('expires_at maior estende; igual/menor não regride', async () => {
    const user = await orchestrator.createUser();
    const input = { user_id: user.id, plan: 'annual', provider: 'stripe', provider_ref: 'sub_test_3' };
    const first = await entitlement.grant(input);
    const extended = await entitlement.grant({ ...input, expires_at: new Date(Date.now() + 400 * 86_400_000) });

    expect(extended.duplicated).toBe(false);
    expect(new Date(extended.entitlement.expires_at) > new Date(first.entitlement.expires_at)).toBe(true);

    const third = await entitlement.grant({ ...input, expires_at: new Date(Date.now() + 10 * 86_400_000) });

    expect(third.duplicated).toBe(true);
    expect(new Date(third.entitlement.expires_at)).toStrictEqual(new Date(extended.entitlement.expires_at));
  });

  test('revogada nunca volta por retry de evento pago', async () => {
    const user = await orchestrator.createUser();
    const input = { user_id: user.id, plan: 'monthly', provider: 'stripe', provider_ref: 'sub_test_4' };
    await entitlement.grant(input);
    await entitlement.revokeByProviderRef('stripe', 'sub_test_4');

    const retry = await entitlement.grant({ ...input, expires_at: new Date(Date.now() + 90 * 86_400_000) });

    expect(retry.duplicated).toBe(true);
    expect(retry.entitlement.revoked_at).not.toBeNull();
  });
});

describe('models/entitlement — revokeWithTombstone', () => {
  test('sem linha prévia cria a linha já revogada (ordem invertida)', async () => {
    const user = await orchestrator.createUser();
    const tombstone = await entitlement.revokeWithTombstone({
      provider: 'stripe',
      provider_ref: 'sub_test_5',
      user_id: user.id,
      plan: 'monthly',
    });

    expect(tombstone.revoked_at).not.toBeNull();
    expect(tombstone.expires_at).not.toBeNull();

    const laterPaid = await entitlement.grant({
      user_id: user.id,
      plan: 'monthly',
      provider: 'stripe',
      provider_ref: 'sub_test_5',
      expires_at: new Date(Date.now() + 30 * 86_400_000),
    });

    expect(laterPaid.duplicated).toBe(true);
    expect(laterPaid.entitlement.revoked_at).not.toBeNull();
  });

  test('com linha ativa apenas preenche revoked_at (idempotente)', async () => {
    const user = await orchestrator.createUser();
    const input = { user_id: user.id, plan: 'annual', provider: 'stripe', provider_ref: 'sub_test_6' };
    await entitlement.grant(input);

    const first = await entitlement.revokeWithTombstone({
      provider: 'stripe',
      provider_ref: 'sub_test_6',
      user_id: user.id,
      plan: 'annual',
    });
    const second = await entitlement.revokeWithTombstone({
      provider: 'stripe',
      provider_ref: 'sub_test_6',
      user_id: user.id,
      plan: 'annual',
    });

    expect(first.revoked_at).not.toBeNull();
    expect(new Date(second.revoked_at)).toStrictEqual(new Date(first.revoked_at));
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project integration --maxWorkers=2 tests/integration/models/entitlement.test.js > %TEMP%\vitest-entitlement.log 2>&1` → FAIL (extensão não acontece: `duplicated: true` no caso "expires_at maior estende"; `revokeWithTombstone is not a function`).

- [ ] **Step 3: Implementar**

Em `models/entitlement.js`, trocar o corpo do `grant` por upsert e adicionar o tombstone:

```js
async function grant({ user_id, plan, provider, provider_ref, expires_at }, options = {}) {
  const cleanValues = validateGrantInput({ user_id, plan, provider, provider_ref, expires_at });

  const finalExpiresAt =
    cleanValues.expires_at ?? new Date(Date.now() + PLAN_DURATION_DAYS[cleanValues.plan] * 24 * 60 * 60 * 1000);

  const results = await database.query(
    {
      text: `
        INSERT INTO entitlements
          (user_id, plan, provider, provider_ref, expires_at)
        VALUES
          ($1, $2, $3, $4, $5)
        ON CONFLICT
          (provider, provider_ref)
        DO UPDATE SET
          expires_at = GREATEST(entitlements.expires_at, EXCLUDED.expires_at)
        WHERE
          entitlements.revoked_at IS NULL
          AND EXCLUDED.expires_at > entitlements.expires_at
        RETURNING
          id, user_id, plan, provider, provider_ref, started_at, expires_at, revoked_at
        ;`,
      values: [cleanValues.user_id, cleanValues.plan, cleanValues.provider, cleanValues.provider_ref, finalExpiresAt],
    },
    options,
  );

  // INSERT novo ou UPDATE de extensão → linha de volta, `duplicated: false`
  // (o WHERE do DO UPDATE só deixa passar linha ativa e estendida).
  // Sem linha (revogada, mesmo/menor expires_at) → busca a existente abaixo.
  if (results.rows.length) {
    return { entitlement: results.rows[0], duplicated: false };
  }

  const existing = await database.query(
    {
      text: `SELECT id, user_id, plan, provider, provider_ref, started_at, expires_at, revoked_at
             FROM entitlements WHERE provider = $1 AND provider_ref = $2 LIMIT 1;`,
      values: [cleanValues.provider, cleanValues.provider_ref],
    },
    options,
  );

  return { entitlement: existing.rows[0] ?? null, duplicated: true };
}

async function revokeWithTombstone(input, options = {}) {
  const cleanValues = validator(input, {
    user_id: 'required',
    plan: 'required',
    provider: 'required',
    provider_ref: 'required',
  });

  const results = await database.query(
    {
      text: `
        INSERT INTO entitlements
          (user_id, plan, provider, provider_ref, expires_at, revoked_at)
        VALUES
          ($1, $2, $3, $4, (now() at time zone 'utc'), (now() at time zone 'utc'))
        ON CONFLICT
          (provider, provider_ref)
        DO UPDATE SET
          revoked_at = COALESCE(entitlements.revoked_at, (now() at time zone 'utc'))
        RETURNING
          id, user_id, plan, provider, provider_ref, started_at, expires_at, revoked_at
        ;`,
      values: [cleanValues.user_id, cleanValues.plan, cleanValues.provider, cleanValues.provider_ref],
    },
    options,
  );

  return results.rows[0] ?? null;
}
```

Adicionar `revokeWithTombstone` ao export congelado. `revokeByProviderRef` inalterado.

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando do Step 2 → PASS.

- [ ] **Step 5: Lint + commit**

```bash
npx eslint models/entitlement.js tests/integration/models/entitlement.test.js --max-warnings 0
npx prettier --check models/entitlement.js tests/integration/models/entitlement.test.js
git add models/entitlement.js tests/integration/models/entitlement.test.js
git commit -m "feat(entitlement): upsert com extensão de expires_at e tombstone de revogação"
```

---

### Task 3: `infra/stripe.js` — helpers REST (`createCheckoutSession`, `retrieveSubscription`, `retrieveInvoice`)

**Files:**

- Modify: `infra/stripe.js`
- Test: `tests/unit/infra/stripe.test.js` (estender)

**Interfaces:**

- Produces: `createCheckoutSession({ secretKey, priceId, userId, plan, successUrl, cancelUrl, apiBaseUrl, apiVersion, idempotencyKey, fetchImpl })` → `{ id, url }`.
  - `POST {apiBaseUrl}/v1/checkout/sessions`; `Authorization: Basic base64(secretKey + ':')`; `Content-Type: application/x-www-form-urlencoded`; `Idempotency-Key` quando recebida; `Stripe-Version` quando `apiVersion`; `signal: AbortSignal.timeout(10_000)`.
  - Campos: `mode=subscription`, `line_items[0][price]`, `line_items[0][quantity]=1`, `success_url`, `cancel_url`, `client_reference_id={userId}`, `metadata[user_id]`, `metadata[plan]`, `subscription_data[metadata][user_id]`, `subscription_data[metadata][plan]`.
  - Resposta não-ok/inválida ou falha de rede/timeout → `ServiceError` 502 com `context` `{ status, stripe_error_code, request_id }` — **nunca** a chave nem o corpo inteiro.
- Produces: `retrieveSubscription(subscriptionId, { secretKey, apiBaseUrl, apiVersion, fetchImpl })` → objeto parseado; `404` → `null`; 5xx/rede → `ServiceError` 502.
- Produces: `retrieveInvoice(invoiceId, opts)` → mesma política.

- [ ] **Step 1: Escrever o teste**

```js
// acrescentar em tests/unit/infra/stripe.test.js
describe('infra/stripe — helpers REST', () => {
  const base = {
    secretKey: 'sk_test_123',
    apiBaseUrl: 'https://api.stripe.test',
  };

  it('createCheckoutSession monta request com auth básica, form e idempotência', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }), {
        status: 200,
      }),
    );

    const session = await stripe.createCheckoutSession({
      ...base,
      priceId: 'price_monthly',
      userId: '9c3d' + '1a2b-0000-4000-8000-000000000000',
      plan: 'monthly',
      successUrl: 'http://localhost:3000/assinatura?checkout=sucesso',
      cancelUrl: 'http://localhost:3000/assinatura?checkout=cancelado',
      idempotencyKey: 'checkout:user:monthly:2026-12-15',
      apiVersion: '2024-06-20',
      fetchImpl,
    });

    expect(session).toStrictEqual({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' });

    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.stripe.test/v1/checkout/sessions');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe(`Basic ${Buffer.from('sk_test_123:').toString('base64')}`);
    expect(options.headers['Stripe-Version']).toBe('2024-06-20');
    expect(options.headers['Idempotency-Key']).toBe('checkout:user:monthly:2026-12-15');

    const form = Object.fromEntries(new URLSearchParams(options.body));
    expect(form).toMatchObject({
      mode: 'subscription',
      'line_items[0][price]': 'price_monthly',
      'line_items[0][quantity]': '1',
      'metadata[plan]': 'monthly',
      'subscription_data[metadata][plan]': 'monthly',
    });
  });

  it('createCheckoutSession mapeia erro da API para 502 sanitizado (sem chave no erro)', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: { code: 'card_declined' } }), { status: 402 }));

    await expect(
      stripe.createCheckoutSession({ ...base, priceId: 'price', userId: 'u', plan: 'monthly' }),
    ).rejects.toMatchObject({ statusCode: 502 });
  });

  it('retrieveSubscription: 404 → null; 5xx/rede → 502', async () => {
    const notFound = vi.fn().mockResolvedValue(new Response('{}', { status: 404 }));
    await expect(stripe.retrieveSubscription('sub_x', { ...base, fetchImpl: notFound })).resolves.toBeNull();

    const boom = vi.fn().mockResolvedValue(new Response('{}', { status: 500 }));
    await expect(stripe.retrieveSubscription('sub_x', { ...base, fetchImpl: boom })).rejects.toMatchObject({
      statusCode: 502,
    });

    const network = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(stripe.retrieveSubscription('sub_x', { ...base, fetchImpl: network })).rejects.toMatchObject({
      statusCode: 502,
    });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Mesmo comando do Task 1 → FAIL (funções inexistentes).

- [ ] **Step 3: Implementar**

Acrescentar em `infra/stripe.js` um cliente mínimo compartilhado:

```js
async function stripeRequest({
  method,
  path,
  secretKey,
  apiBaseUrl,
  apiVersion,
  body,
  fetchImpl = globalThis.fetch,
  errorLocationCode,
}) {
  try {
    const headers = { Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}` };

    if (apiVersion) {
      headers['Stripe-Version'] = apiVersion;
    }

    const response = await fetchImpl(`${apiBaseUrl}${path}`, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });

    const rawBody = await response.text();
    let parsed = null;

    try {
      parsed = JSON.parse(rawBody);
    } catch {
      parsed = null;
    }

    if (response.status === 404) {
      return { notFound: true };
    }

    if (!response.ok || parsed === null) {
      throw new ServiceError({
        message: 'A API do Stripe respondeu com erro.',
        action: 'Verifique as credenciais e o status do serviço Stripe; o Stripe retenta eventos com 502.',
        errorLocationCode,
        statusCode: 502,
        context: {
          status: response.status,
          stripe_error_code: parsed?.error?.code ?? null,
          request_id: parsed?.request_id ?? null,
        },
      });
    }

    return parsed;
  } catch (error) {
    if (error instanceof ServiceError) {
      throw error;
    }

    throw new ServiceError({
      message: 'Não foi possível falar com a API do Stripe.',
      action: 'Verifique a conectividade de saída; o Stripe retenta eventos com 502.',
      errorLocationCode,
      statusCode: 502,
      cause: error.stack,
    });
  }
}

async function createCheckoutSession({
  secretKey,
  priceId,
  userId,
  plan,
  successUrl,
  cancelUrl,
  apiBaseUrl,
  apiVersion,
  idempotencyKey,
  fetchImpl,
}) {
  const fields = new URLSearchParams({
    mode: 'subscription',
    'line_items[0][price]': priceId,
    'line_items[0][quantity]': '1',
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: userId,
    'metadata[user_id]': userId,
    'metadata[plan]': plan,
    'subscription_data[metadata][user_id]': userId,
    'subscription_data[metadata][plan]': plan,
  });

  const headers = {};

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const session = await stripeRequest({
    method: 'POST',
    path: '/v1/checkout/sessions',
    secretKey,
    apiBaseUrl,
    apiVersion,
    body: fields.toString(),
    fetchImpl,
    headers, // mesclar em stripeRequest: `{ ...headers, Authorization, ... }`
    errorLocationCode: 'INFRA:STRIPE:CREATE_CHECKOUT_SESSION:API_ERROR',
  });

  return { id: session.id, url: session.url };
}

async function retrieveSubscription(subscriptionId, opts = {}) {
  const result = await stripeRequest({
    method: 'GET',
    path: `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
    secretKey: opts.secretKey,
    apiBaseUrl: opts.apiBaseUrl ?? resolveApiBaseUrl(),
    apiVersion: opts.apiVersion,
    fetchImpl: opts.fetchImpl,
    errorLocationCode: 'INFRA:STRIPE:RETRIEVE_SUBSCRIPTION:API_ERROR',
  });

  return result.notFound ? null : result;
}

async function retrieveInvoice(invoiceId, opts = {}) {
  // mesma forma de retrieveSubscription com path /v1/invoices/:id
}
```

(Ajuste mecânico: `stripeRequest` aceita `headers` extras e os mescla.) Atualizar o export congelado.

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add infra/stripe.js tests/unit/infra/stripe.test.js
git commit -m "feat(stripe): helpers REST de checkout e consulta com fetch injetável"
```

---

### Task 4: `models/billing.js` — checkout com provider stripe, guard 409 e validator

**Files:**

- Modify: `models/billing.js`, `models/validator.js` (schema `provider`, ~L1308)
- Test: `tests/unit/models/billing.test.js` (estender), `tests/integration/api/v1/billing/checkout/post.test.js` (novo)

**Interfaces:**

- Produces: `billing.createCheckout(currentUser, postedCheckout, options = {})` com resolução `postedCheckout?.provider ?? process.env.BILLING_PROVIDER ?? 'dev'`; inválido → 422 `PROVIDER_NOT_SUPPORTED`; `dev`+produção → 503 (existente); entitlement ativa → `ConflictError` 409 **antes de qualquer ramo de gateway**; ramo `stripe` → sem chaves 503 `MODEL:BILLING:CREATE_CHECKOUT:STRIPE_CONFIG_MISSING` (só nomes de variáveis), retorna `{ provider: 'stripe', plan, provider_ref: session.id, checkout_url: session.url }` **sem** `entitlement`.
- Produces: `billing.processWebhook` com guard `dev`+produção → 503.
- Modifies: `models/validator.js` `provider` → `Joi.string().trim().valid('dev', 'stripe')` **sem** `.default('dev')` (default resolvido no billing; o default Joi atropelaria `BILLING_PROVIDER`).
- Consumes: `infra/stripe.js` (Task 3), `models/entitlement.js` (Task 2), `infra/webserver.js`.

- [ ] **Step 1: Escrever os testes unitários (mock de `entitlement` e `infra/stripe`)**

```js
// acrescentar no topo de tests/unit/models/billing.test.js
vi.mock('models/entitlement.js', () => ({
  default: {
    findActiveByUserId: vi.fn().mockResolvedValue(null),
    grant: vi.fn().mockResolvedValue({ entitlement: { id: 'ent_1' }, duplicated: false }),
    revokeByProviderRef: vi.fn(),
    revokeWithTombstone: vi.fn(),
  },
}));

vi.mock('infra/stripe.js', () => ({
  default: {
    createCheckoutSession: vi.fn().mockResolvedValue({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/x' }),
    resolveApiBaseUrl: vi.fn(() => 'https://api.stripe.com'),
    verifyWebhookSignature: vi.fn(),
    signWebhookPayload: vi.fn(),
    retrieveSubscription: vi.fn(),
    retrieveInvoice: vi.fn(),
  },
}));

import entitlement from 'models/entitlement.js';
import stripe from 'infra/stripe.js';
```

Casos novos:

```js
describe('models/billing — createCheckout com provider stripe', () => {
  const user = { id: '9c3d1a2b-0000-4000-8000-000000000001' };

  afterEach(() => {
    vi.clearAllMocks();
    delete process.env.BILLING_PROVIDER;
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PRICE_MONTHLY;
    delete process.env.STRIPE_PRICE_ANNUAL;
  });

  test('BILLING_PROVIDER=stripe sem body usa stripe e não concede entitlement', async () => {
    process.env.BILLING_PROVIDER = 'stripe';
    process.env.STRIPE_SECRET_KEY = 'sk_test';
    process.env.STRIPE_PRICE_MONTHLY = 'price_m';

    const checkout = await billing.createCheckout(user, { plan: 'monthly' });

    expect(checkout).toStrictEqual({
      provider: 'stripe',
      plan: 'monthly',
      provider_ref: 'cs_test_1',
      checkout_url: 'https://checkout.stripe.com/c/pay/x',
    });
    expect(entitlement.grant).not.toHaveBeenCalled();
    expect(stripe.createCheckoutSession).toHaveBeenCalledTimes(1);

    const args = stripe.createCheckoutSession.mock.calls[0][0];
    expect(args.priceId).toBe('price_m');
    expect(args.idempotencyKey).toBe(`checkout:${user.id}:monthly:${new Date().toISOString().slice(0, 10)}`);
    expect(args.successUrl).toContain('/assinatura?checkout=sucesso');
    expect(args.cancelUrl).toContain('/assinatura?checkout=cancelado');
  });

  test('body provider vence BILLING_PROVIDER', async () => {
    process.env.BILLING_PROVIDER = 'stripe';
    process.env.NODE_ENV = 'test';
    await billing.createCheckout(user, { plan: 'monthly', provider: 'dev' });
    expect(entitlement.grant).toHaveBeenCalled();
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  test('stripe sem chave/price → 503 citando as variáveis', async () => {
    await expect(billing.createCheckout(user, { plan: 'monthly', provider: 'stripe' })).rejects.toMatchObject({
      statusCode: 503,
      action: expect.stringContaining('STRIPE_SECRET_KEY'),
    });

    process.env.STRIPE_SECRET_KEY = 'sk_test';
    await expect(billing.createCheckout(user, { plan: 'annual', provider: 'stripe' })).rejects.toMatchObject({
      statusCode: 503,
      action: expect.stringContaining('STRIPE_PRICE_ANNUAL'),
    });
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
  });

  test('entitlement ativa → 409 antes de chamar o gateway (dev e stripe)', async () => {
    entitlement.findActiveByUserId.mockResolvedValueOnce({ id: 'ent_ativa' });

    await expect(billing.createCheckout(user, { plan: 'monthly', provider: 'stripe' })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(stripe.createCheckoutSession).not.toHaveBeenCalled();

    process.env.NODE_ENV = 'test';
    await expect(billing.createCheckout(user, { plan: 'monthly', provider: 'dev' })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(entitlement.grant).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/billing.test.js` → FAIL (409 não existe; stripe branch inexistente; provider `stripe` rejeitado pelo validator).

- [ ] **Step 3: Implementar**

`models/validator.js` (~L1308):

```js
  provider: function () {
    return Joi.object({
      provider: Joi.string()
        .trim()
        .valid('dev', 'stripe') // sem .default('dev'): o default é resolvido no billing
        .when('$required.provider', { is: 'required', then: Joi.required(), otherwise: Joi.optional() }),
    });
  },
```

`models/billing.js`:

```js
import stripe from 'infra/stripe.js';
import webserver from 'infra/webserver.js';
import { ConflictError, ServiceError, UnauthorizedError, ValidationError } from 'errors';

const SUPPORTED_PROVIDERS = new Set(['dev', 'stripe']);

const STRIPE_PRICE_ENV_BY_PLAN = Object.freeze({
  monthly: 'STRIPE_PRICE_MONTHLY',
  annual: 'STRIPE_PRICE_ANNUAL',
});

function assertStripeCheckoutConfig(plan) {
  const missingVariables = ['STRIPE_SECRET_KEY', STRIPE_PRICE_ENV_BY_PLAN[plan]].filter((name) => !process.env[name]);

  if (missingVariables.length > 0) {
    throw new ServiceError({
      message: 'O gateway Stripe não está configurado neste ambiente.',
      action: `Defina as variáveis ${missingVariables.join(', ')} no ambiente para habilitar o checkout.`,
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:STRIPE_CONFIG_MISSING',
      statusCode: 503,
      context: { missing_variables: missingVariables },
    });
  }
}

function buildStripeIdempotencyKey(userId, plan) {
  // Determinística por usuário/plano/dia UTC: colapsa duplo clique e abas
  // múltiplas antes do webhook (spec §9.3).
  return `checkout:${userId}:${plan}:${new Date().toISOString().slice(0, 10)}`;
}

async function createCheckout(currentUser, postedCheckout, options = {}) {
  const provider = postedCheckout?.provider ?? process.env.BILLING_PROVIDER ?? 'dev';

  if (!SUPPORTED_PROVIDERS.has(provider)) {
    throw new ValidationError({
      /* PROVIDER_NOT_SUPPORTED: igual ao atual */
    });
  }

  const cleanValues = validator(postedCheckout, { plan: 'required', provider: 'optional' });

  if (provider === 'dev' && process.env.NODE_ENV === 'production') {
    throw new ServiceError({
      /* DEV_PROVIDER_IN_PRODUCTION: igual ao atual */
    });
  }

  // Guarda de assinatura ativa ANTES de qualquer ramo de gateway (spec §9.3).
  const activeEntitlement = await entitlement.findActiveByUserId(currentUser.id, options);

  if (activeEntitlement) {
    throw new ConflictError({
      message: 'Você já possui uma assinatura ativa.',
      action: 'Aguarde a expiração ou cancele a assinatura atual antes de contratar novamente.',
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:ENTITLEMENT_ALREADY_ACTIVE',
    });
  }

  if (provider === 'stripe') {
    assertStripeCheckoutConfig(cleanValues.plan);

    const session = await stripe.createCheckoutSession({
      secretKey: process.env.STRIPE_SECRET_KEY,
      priceId: process.env[STRIPE_PRICE_ENV_BY_PLAN[cleanValues.plan]],
      userId: currentUser.id,
      plan: cleanValues.plan,
      successUrl: `${webserver.host}/assinatura?checkout=sucesso`,
      cancelUrl: `${webserver.host}/assinatura?checkout=cancelado`,
      apiBaseUrl: stripe.resolveApiBaseUrl(),
      apiVersion: process.env.STRIPE_API_VERSION,
      idempotencyKey: buildStripeIdempotencyKey(currentUser.id, cleanValues.plan),
      fetchImpl: options.fetchImpl,
    });

    return { provider, plan: cleanValues.plan, provider_ref: session.id, checkout_url: session.url };
  }

  // ... ramo `dev` atual inalterado (grant imediato) ...
}

async function processWebhook(payload, options = {}) {
  const cleanValues = validator({ billing_webhook: payload }, { billing_webhook: 'required' }).billing_webhook;

  // Webhook legado `dev` também é bloqueado em produção (SEC-003).
  if (cleanValues.provider === 'dev' && process.env.NODE_ENV === 'production') {
    throw new ServiceError({
      message: 'O webhook do provider de desenvolvimento não pode ser usado em produção.',
      action: 'Configure o webhook do gateway real (Stripe) antes de habilitar em produção.',
      errorLocationCode: 'MODEL:BILLING:PROCESS_WEBHOOK:DEV_PROVIDER_IN_PRODUCTION',
      statusCode: 503,
    });
  }

  // ... resto igual ...
}
```

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Escrever o teste de integração da rota**

```js
// tests/integration/api/v1/billing/checkout/post.test.js
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('POST /api/v1/billing/checkout', () => {
  test('anônimo → 401', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}/api/v1/billing/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: 'monthly' }),
    });

    expect(response.status).toBe(401);
  });

  test('dev: cria entitlement e segundo POST → 409 (guard)', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/billing/checkout');
    await requestBuilder.buildUser();

    const first = await requestBuilder.post({ plan: 'monthly' });

    expect(first.response.status).toBe(201);
    expect(first.responseBody.provider).toBe('dev');
    expect(first.responseBody.entitlement).toBeTruthy();

    const second = await requestBuilder.post({ plan: 'annual' });

    expect(second.response.status).toBe(409);
    expect(second.responseBody.error_location_code).toBe('MODEL:BILLING:CREATE_CHECKOUT:ENTITLEMENT_ALREADY_ACTIVE');
  });

  test('stripe sem chaves → 503 citando variáveis e sem entitlement no banco', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/billing/checkout');
    const user = await requestBuilder.buildUser();

    const { response, responseBody } = await requestBuilder.post({ plan: 'monthly', provider: 'stripe' });

    expect(response.status).toBe(503);
    expect(responseBody.action).toContain('STRIPE_SECRET_KEY');
  });

  test('provider inválido → 422', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/billing/checkout');
    await requestBuilder.buildUser();

    const { response } = await requestBuilder.post({ plan: 'monthly', provider: 'pix' });

    expect(response.status).toBe(422);
  });
});
```

- [ ] **Step 6: Rodar integração e ver passar**

```powershell
$env:DATABASE_URL=''; $env:UPSTASH_REDIS_REST_URL=''; $env:UPSTASH_REDIS_REST_TOKEN=''
npx vitest run --project integration --maxWorkers=2 tests/integration/api/v1/billing/checkout/post.test.js > "$env:TEMP\vitest-checkout.log" 2>&1
```

→ PASS (servidor `next start` no ar com `$env:NODE_ENV='test'` e envs limpas — ver Global Constraints).

- [ ] **Step 7: Lint + commit**

```bash
git add models/billing.js models/validator.js tests/unit/models/billing.test.js tests/integration/api/v1/billing/checkout/post.test.js
git commit -m "feat(billing): checkout com provider stripe, guard de assinatura ativa e resolução de provider"
```

---

### Task 5: `models/billing.js` — `processStripeWebhook` (concessão, revogação, tombstone)

**Files:**

- Modify: `models/billing.js`
- Test: `tests/unit/models/billing.test.js` (estender)

**Interfaces:**

- Produces: `billing.processStripeWebhook(rawBody, signatureHeader, options = {})` →
  - concede/revoga: `{ received: true, event_type, duplicated, entitlement }` (mesma forma do legado);
  - ignorado: `{ received: true, ignored: true, event_type?, reason? }` sempre **200**;
  - assinatura inválida → 401 (lança); JSON inválido com assinatura válida → 422; 5xx/rede da Stripe na resolução → 502; usuário inexistente com metadata válida → 422.
- Consumes: `infra/stripe.js` (assinatura + retrieves com `options.fetchImpl`), `entitlement.grant`/`revokeWithTombstone`/`revokeByProviderRef`, `user.findOneById`, `infra/logger.js`.

- [ ] **Step 1: Escrever os testes**

Setup: `process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test'`; assinar payloads com `stripe.signWebhookPayload(rawBody, 'whsec_test')`. Mocks (já presentes do Task 4): `entitlement`, `user` (`vi.mock('models/user.js', ...)` com `findOneById`), `infra/logger.js` silenciado. Casos:

```js
describe('models/billing — processStripeWebhook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    user.findOneById.mockResolvedValue({ id: USER_ID });
    entitlement.grant.mockResolvedValue({ entitlement: { id: 'ent_ok' }, duplicated: false });
  });

  function stripeEvent(type, dataObject, extras = {}) {
    return {
      id: `evt_${Math.random().toString(16).slice(2)}`,
      type,
      created: 1_800_000_000,
      data: { object: dataObject },
      ...extras,
    };
  }

  function signedBody(event) {
    const rawBody = JSON.stringify(event);

    return { rawBody, header: stripe.signWebhookPayload(rawBody, 'whsec_test') };
  }

  test('invoice.paid com metadata no evento concede com provider_ref da subscription', async () => {
    user.findOneById.mockResolvedValue({ id: USER_ID });
    entitlement.grant.mockResolvedValue({ entitlement: { id: 'ent_9' }, duplicated: false });

    const event = stripeEvent('invoice.paid', {
      subscription: 'sub_123',
      parent: { subscription_details: { metadata: { user_id: USER_ID, plan: 'monthly' } } },
      lines: { data: [{ period: { end: 1_800_259_200 } }] },
    });
    const { rawBody, header } = signedBody(event);

    const result = await billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() });

    expect(result).toMatchObject({ received: true, event_type: 'invoice.paid', duplicated: false });
    expect(entitlement.grant).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'stripe', provider_ref: 'sub_123', user_id: USER_ID, plan: 'monthly' }),
      expect.anything(),
    );
    // expires_at do item/linha do período (epoch s → Date)
    expect(entitlement.grant.mock.calls[0][0].expires_at instanceof Date).toBe(true);
  });

  test('precedência de expires_at: item da subscription → raiz → linha da fatura → fallback', async () => {
    user.findOneById.mockResolvedValue({ id: USER_ID });
    entitlement.grant.mockResolvedValue({ entitlement: {}, duplicated: false });

    // (a) sem metadata → retrieveSubscription devolve item com current_period_end
    stripe.retrieveSubscription.mockResolvedValueOnce({
      status: 'active',
      metadata: { user_id: USER_ID, plan: 'monthly' },
      items: { data: [{ current_period_end: 1_800_259_200 }] },
    });
    const eventA = stripeEvent('invoice.paid', { subscription: 'sub_1' });
    await billing.processStripeWebhook(signedBody(eventA).rawBody, signedBody(eventA).header, { fetchImpl: vi.fn() });
    expect(stripe.retrieveSubscription).toHaveBeenCalledTimes(1);

    // (b) sem período em lugar nenhum → fallback event.created + 30d
    stripe.retrieveSubscription.mockResolvedValueOnce({
      status: 'active',
      metadata: { user_id: USER_ID, plan: 'annual' },
    });
    const eventB = stripeEvent('invoice.paid', { subscription: 'sub_2' });
    await billing.processStripeWebhook(signedBody(eventB).rawBody, signedBody(eventB).header, { fetchImpl: vi.fn() });
    const granted = entitlement.grant.mock.calls.at(-1)[0];
    expect(new Date(granted.expires_at).getTime()).toBe(new Date((1_800_000_000 + 365 * 86_400) * 1000).getTime());
  });

  test('subscription 404 / canceled / incomplete_expired / metadata ausente → 200 ignorado', async () => {
    user.findOneById.mockResolvedValue({ id: USER_ID });

    for (const [mock, reason] of [
      [null, 'subscription-not-found'],
      [{ status: 'canceled' }, 'subscription-not-active'],
      [{ status: 'incomplete_expired' }, 'subscription-not-active'],
      [{ status: 'active' }, 'metadata-missing'],
    ]) {
      stripe.retrieveSubscription.mockResolvedValueOnce(mock);
      const event = stripeEvent('invoice.paid', { subscription: 'sub_x' });
      const { rawBody, header } = signedBody(event);

      const result = await billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() });

      expect(result).toMatchObject({ received: true, ignored: true, reason });
      expect(entitlement.grant).not.toHaveBeenCalled();
    }
  });

  test('falha 5xx/rede na Stripe → 502 (para o Stripe retentar)', async () => {
    stripe.retrieveSubscription.mockRejectedValueOnce(Object.assign(new Error('boom'), { statusCode: 502 }));
    const event = stripeEvent('invoice.paid', { subscription: 'sub_x' });
    const { rawBody, header } = signedBody(event);

    await expect(billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() })).rejects.toMatchObject({
      statusCode: 502,
    });
  });

  test('fatura avulsa (sem subscription) → 200 ignorado', async () => {
    const event = stripeEvent('invoice.paid', { parent: { subscription_details: {} } });
    const { rawBody, header } = signedBody(event);

    const result = await billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() });

    expect(result.reason).toBe('not-a-subscription-invoice');
    expect(entitlement.grant).not.toHaveBeenCalled();
  });

  test('customer.subscription.deleted com metadata → tombstone; sem metadata → só UPDATE', async () => {
    entitlement.revokeWithTombstone.mockResolvedValue({ id: 'ent_t', revoked_at: new Date() });
    const eventA = stripeEvent('customer.subscription.deleted', {
      id: 'sub_del_1',
      metadata: { user_id: USER_ID, plan: 'monthly' },
    });
    const resultA = await billing.processStripeWebhook(signedBody(eventA).rawBody, signedBody(eventA).header, {});

    expect(resultA.duplicated).toBe(false);
    expect(entitlement.revokeWithTombstone).toHaveBeenCalledWith(
      { provider: 'stripe', provider_ref: 'sub_del_1', user_id: USER_ID, plan: 'monthly' },
      expect.anything(),
    );

    entitlement.revokeByProviderRef.mockResolvedValueOnce(null);
    const eventB = stripeEvent('customer.subscription.deleted', { id: 'sub_del_2' });
    const resultB = await billing.processStripeWebhook(signedBody(eventB).rawBody, signedBody(eventB).header, {});

    expect(resultB.duplicated).toBe(true);
    expect(entitlement.revokeByProviderRef).toHaveBeenCalledWith('stripe', 'sub_del_2', expect.anything());
  });

  test('charge.refunded: parcial ignorado; total com invoice+metadata revoga com tombstone', async () => {
    entitlement.revokeWithTombstone.mockResolvedValue({ id: 'ent_t' });

    const partial = stripeEvent('charge.refunded', {
      amount: 1000,
      amount_refunded: 200,
      refunded: false,
      invoice: 'in_1',
    });
    expect(
      (await billing.processStripeWebhook(signedBody(partial).rawBody, signedBody(partial).header, {})).reason,
    ).toBe('partial-refund');

    stripe.retrieveInvoice.mockResolvedValueOnce({
      subscription: 'sub_9',
      parent: { subscription_details: {} },
    });
    stripe.retrieveSubscription.mockResolvedValueOnce({
      status: 'active',
      metadata: { user_id: USER_ID, plan: 'monthly' },
    });
    const full = stripeEvent('charge.refunded', {
      amount: 1000,
      amount_refunded: 1000,
      refunded: true,
      invoice: 'in_2',
    });
    const result = await billing.processStripeWebhook(signedBody(full).rawBody, signedBody(full).header, {});

    expect(result.duplicated).toBe(false);
    expect(entitlement.revokeWithTombstone).toHaveBeenCalled();

    const noInvoice = stripeEvent('charge.refunded', { amount: 1000, amount_refunded: 1000, refunded: true });
    expect(
      (await billing.processStripeWebhook(signedBody(noInvoice).rawBody, signedBody(noInvoice).header, {})).reason,
    ).toBe('charge-without-invoice');
  });

  test('evento desconhecido → 200 ignorado sem tocar no banco; JSON inválido → 422; usuário inexistente → 422', async () => {
    const unknown = stripeEvent('payout.created', {});
    const resultUnknown = await billing.processStripeWebhook(
      signedBody(unknown).rawBody,
      signedBody(unknown).header,
      {},
    );

    expect(resultUnknown.ignored).toBe(true);
    expect(entitlement.grant).not.toHaveBeenCalled();

    const rawBody = 'não é json';
    const header = stripe.signWebhookPayload(rawBody, 'whsec_test');

    await expect(billing.processStripeWebhook(rawBody, header, {})).rejects.toMatchObject({ statusCode: 422 });

    user.findOneById.mockResolvedValueOnce(null);
    const ghost = stripeEvent('invoice.paid', {
      subscription: 'sub_g',
      parent: { subscription_details: { metadata: { user_id: USER_ID, plan: 'monthly' } } },
    });

    await expect(
      billing.processStripeWebhook(signedBody(ghost).rawBody, signedBody(ghost).header, {}),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  test('assinatura inválida → 401 antes de qualquer processamento', async () => {
    const event = stripeEvent('invoice.paid', { subscription: 'sub_1' });
    const { rawBody } = signedBody(event);

    await expect(billing.processStripeWebhook(rawBody, 't=1,v1=deadbeef', {})).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});
```

(`USER_ID` = constante UUID válida no arquivo.)

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project unit tests/unit/models/billing.test.js` → FAIL (`processStripeWebhook is not a function`).

- [ ] **Step 3: Implementar**

Acrescentar em `models/billing.js` (após `processWebhook`):

```js
const STRIPE_WEBHOOK_HEADER = 'stripe-signature';

function pickFirst(...values) {
  return values.find((value) => value !== undefined && value !== null);
}

function extractSubscriptionIdFromInvoice(event) {
  const object = event.data?.object ?? {};

  return pickFirst(object.subscription, object.parent?.subscription_details?.subscription) ?? null;
}

function extractInvoiceMetadata(event) {
  const object = event.data?.object ?? {};

  return (
    pickFirst(
      object.parent?.subscription_details?.metadata,
      object.subscription_details?.metadata,
      object.lines?.data?.[0]?.metadata,
      object.metadata,
    ) ?? null
  );
}

function stripeRetrieveOptions(options = {}) {
  return {
    secretKey: process.env.STRIPE_SECRET_KEY,
    apiBaseUrl: stripe.resolveApiBaseUrl(),
    apiVersion: process.env.STRIPE_API_VERSION,
    fetchImpl: options.fetchImpl,
  };
}

// Fim de período presente nos dados (item → raiz → linha da fatura); na
// ausência, fallback determinístico por evento (replay não muda nada).
function resolveExpiresAt({ event, subscription, plan }) {
  const object = event.data?.object ?? {};
  const periodEnd = pickFirst(
    subscription?.items?.data?.[0]?.current_period_end,
    subscription?.current_period_end,
    object.lines?.data?.[0]?.period?.end,
  );

  if (periodEnd) {
    return new Date(Number(periodEnd) * 1000);
  }

  const createdAtSeconds = Number(event.created ?? Math.floor(Date.now() / 1000));

  return new Date(createdAtSeconds * 1000 + entitlement.PLAN_DURATION_DAYS[plan] * 86_400_000);
}

function logIgnored(eventType, reason) {
  logger.warn({
    message: 'Webhook Stripe ignorado.',
    payload: { event_type: eventType, reason },
  });
}

async function processStripeWebhook(rawBody, signatureHeader, options = {}) {
  stripe.verifyWebhookSignature(rawBody, signatureHeader, options);

  let event;

  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new ValidationError({
      message: 'O corpo do webhook do Stripe não é um JSON válido.',
      action: 'Verifique o payload enviado pelo gateway.',
      errorLocationCode: 'MODEL:BILLING:PROCESS_STRIPE_WEBHOOK:INVALID_JSON',
      key: 'body',
    });
  }

  if (event.type === 'invoice.paid') {
    return handleStripeInvoicePaid(event, options);
  }

  if (event.type === 'customer.subscription.deleted') {
    return handleStripeSubscriptionDeleted(event, options);
  }

  if (event.type === 'charge.refunded') {
    return handleStripeChargeRefunded(event, options);
  }

  logIgnored(event.type, 'unknown-event');
  return { received: true, ignored: true, event_type: 'ignored' };
}

async function handleStripeInvoicePaid(event, options) {
  const subscriptionId = extractSubscriptionIdFromInvoice(event);

  if (!subscriptionId) {
    logIgnored(event.type, 'not-a-subscription-invoice');
    return { received: true, ignored: true, event_type: event.type, reason: 'not-a-subscription-invoice' };
  }

  let metadata = extractInvoiceMetadata(event);
  let subscription = null;

  if (!metadata?.user_id || !metadata?.plan) {
    subscription = await stripe.retrieveSubscription(subscriptionId, stripeRetrieveOptions(options));

    if (!subscription) {
      logIgnored(event.type, 'subscription-not-found');
      return { received: true, ignored: true, event_type: event.type, reason: 'subscription-not-found' };
    }

    if (['canceled', 'incomplete_expired'].includes(subscription.status)) {
      logIgnored(event.type, 'subscription-not-active');
      return { received: true, ignored: true, event_type: event.type, reason: 'subscription-not-active' };
    }

    metadata = pickFirst(subscription.metadata, subscription.items?.data?.[0]?.metadata) ?? null;

    if (!metadata?.user_id || !metadata?.plan) {
      // Assinatura de outro produto/conta: 200 ignorado evita retry storm.
      logIgnored(event.type, 'metadata-missing');
      return { received: true, ignored: true, event_type: event.type, reason: 'metadata-missing' };
    }
  }

  const cleanValues = validator(
    {
      user_id: metadata.user_id,
      plan: metadata.plan,
      provider: 'stripe',
      provider_ref: subscriptionId,
    },
    { user_id: 'required', plan: 'required', provider: 'required', provider_ref: 'required' },
  );

  await throwIfUserDoesNotExist(cleanValues.user_id);

  const { entitlement: entitlementFound, duplicated } = await entitlement.grant(
    {
      ...cleanValues,
      expires_at: resolveExpiresAt({ event, subscription, plan: cleanValues.plan }),
    },
    options,
  );

  return { received: true, event_type: event.type, duplicated, entitlement: entitlementFound };
}

// Tombstone só quando user_id é UUID válido, usuário existe no banco e plan é
// válido (evita violação de FK); fora disso cai no UPDATE por provider_ref.
async function revokeStripeEntitlement({ providerRef, metadata, options }) {
  const userId = metadata?.user_id;
  const plan = metadata?.plan;

  if (userId && ['monthly', 'annual'].includes(plan)) {
    const userFound = await user.findOneById(userId);

    if (userFound) {
      return entitlement.revokeWithTombstone(
        { provider: 'stripe', provider_ref: providerRef, user_id: userId, plan },
        options,
      );
    }
  }

  return entitlement.revokeByProviderRef('stripe', providerRef, options);
}

async function handleStripeSubscriptionDeleted(event, options) {
  const object = event.data?.object ?? {};
  const revoked = await revokeStripeEntitlement({
    providerRef: object.id,
    metadata: object.metadata,
    options,
  });

  return { received: true, event_type: event.type, duplicated: !revoked, entitlement: revoked };
}

async function handleStripeChargeRefunded(event, options) {
  const object = event.data?.object ?? {};
  const amount = object.amount ?? 0;
  const amountRefunded = object.amount_refunded ?? 0;
  const isFullRefund = object.refunded === true || amountRefunded >= amount;

  if (!isFullRefund) {
    logIgnored(event.type, 'partial-refund');
    return { received: true, ignored: true, event_type: event.type, reason: 'partial-refund' };
  }

  if (!object.invoice) {
    logIgnored(event.type, 'charge-without-invoice');
    return { received: true, ignored: true, event_type: event.type, reason: 'charge-without-invoice' };
  }

  const invoice = await stripe.retrieveInvoice(object.invoice, stripeRetrieveOptions(options));

  if (!invoice) {
    logIgnored(event.type, 'invoice-not-found');
    return { received: true, ignored: true, event_type: event.type, reason: 'invoice-not-found' };
  }

  const subscriptionId = pickFirst(invoice.subscription, invoice.parent?.subscription_details?.subscription);

  if (!subscriptionId) {
    logIgnored(event.type, 'not-a-subscription-refund');
    return { received: true, ignored: true, event_type: event.type, reason: 'not-a-subscription-refund' };
  }

  const subscription = await stripe.retrieveSubscription(subscriptionId, stripeRetrieveOptions(options));

  if (!subscription) {
    // 404: revoga apenas por provider_ref (UPDATE).
    const revoked = await entitlement.revokeByProviderRef('stripe', subscriptionId, options);

    return { received: true, event_type: event.type, duplicated: !revoked, entitlement: revoked };
  }

  const revoked = await revokeStripeEntitlement({
    providerRef: subscriptionId,
    metadata: pickFirst(subscription.metadata, subscription.items?.data?.[0]?.metadata),
    options,
  });

  return { received: true, event_type: event.type, duplicated: !revoked, entitlement: revoked };
}
```

Adicionar `processStripeWebhook` e `STRIPE_WEBHOOK_HEADER` ao export congelado. Importar `logger` de `infra/logger.js`.

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add models/billing.js tests/unit/models/billing.test.js
git commit -m "feat(billing): webhook Stripe com tombstone e resolução tolerante de metadata"
```

---

### Task 6: rota do webhook com despacho por header + simulador local + integração

**Files:**

- Modify: `pages/api/v1/billing/webhook/index.public.js`
- Create: `infra/scripts/stripe-webhook-simulate.mjs`
- Test: `tests/integration/api/v1/billing/webhook/post.test.js` (novo)

**Interfaces:**

- Produces: rota despacha por header — `stripe-signature` presente → `billing.processStripeWebhook(request.rawBody, header)`; ausente → legado (HMAC `x-tabnews-signature` + `processWebhook`), 503 em produção para `dev`.
- Produces: simulador `invoice.paid` e `customer.subscription.deleted` assinados no formato real; exit code não-zero em não-2xx; nunca imprime o segredo.

- [ ] **Step 1: Escrever o teste de integração**

```js
// tests/integration/api/v1/billing/webhook/post.test.js
import database from 'infra/database.js';
import stripe from 'infra/stripe.js';
import orchestrator from 'tests/orchestrator.js';

const SECRET = 'whsec_test_local'; // mesmo valor do processo do servidor (gate)

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

function sign(rawBody) {
  return stripe.signWebhookPayload(rawBody, SECRET);
}

async function postStripeWebhook(event) {
  const rawBody = JSON.stringify(event);

  return fetch(`${orchestrator.webserverUrl}/api/v1/billing/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': sign(rawBody) },
    body: rawBody,
  });
}

async function countEntitlements(providerRef) {
  const result = await database.query({
    text: 'SELECT * FROM entitlements WHERE provider = $1 AND provider_ref = $2;',
    values: ['stripe', providerRef],
  });

  return result.rows;
}

describe('POST /api/v1/billing/webhook (stripe)', () => {
  test('invoice.paid cria entitlement; replay não duplica; novo período estende', async () => {
    const user = await orchestrator.createUser();
    const subscriptionId = 'sub_it_1';
    const event = {
      id: 'evt_1',
      type: 'invoice.paid',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          subscription: subscriptionId,
          parent: { subscription_details: { metadata: { user_id: user.id, plan: 'monthly' } } },
        },
      },
    };

    const first = await postStripeWebhook(event);
    const firstBody = await first.json();

    expect(first.status).toBe(200);
    expect(firstBody.received).toBe(true);
    expect(firstBody.duplicated).toBe(false);
    expect(await countEntitlements(subscriptionId)).toHaveLength(1);

    const replay = await postStripeWebhook(event);
    expect((await replay.json()).duplicated).toBe(true);

    const extended = await postStripeWebhook({
      ...event,
      id: 'evt_2',
      data: {
        object: {
          subscription: subscriptionId,
          parent: { subscription_details: { metadata: { user_id: user.id, plan: 'monthly' } } },
          lines: { data: [{ period: { end: Math.floor(Date.now() / 1000) + 60 * 86_400 } }] },
        },
      },
    });

    expect((await extended.json()).duplicated).toBe(false);
  });

  test('deleted antes de qualquer paid cria tombstone e paid posterior não concede', async () => {
    const user = await orchestrator.createUser();
    const subscriptionId = 'sub_it_2';

    const deleted = await postStripeWebhook({
      id: 'evt_3',
      type: 'customer.subscription.deleted',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: { id: subscriptionId, metadata: { user_id: user.id, plan: 'monthly' } },
      },
    });

    expect(deleted.status).toBe(200);

    const rows = await countEntitlements(subscriptionId);

    expect(rows).toHaveLength(1);
    expect(rows[0].revoked_at).not.toBeNull();

    const laterPaid = await postStripeWebhook({
      id: 'evt_4',
      type: 'invoice.paid',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          subscription: subscriptionId,
          parent: { subscription_details: { metadata: { user_id: user.id, plan: 'monthly' } } },
        },
      },
    });
    const laterPaidBody = await laterPaid.json();

    expect(laterPaidBody.duplicated).toBe(true);
    expect(laterPaidBody.entitlement.revoked_at).not.toBeNull();
  });

  test('deleted após paid revoga e retry de paid não desfaz a revogação', async () => {
    const user = await orchestrator.createUser();
    const subscriptionId = 'sub_it_3';
    const paid = {
      id: 'evt_5',
      type: 'invoice.paid',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          subscription: subscriptionId,
          parent: { subscription_details: { metadata: { user_id: user.id, plan: 'annual' } } },
        },
      },
    };

    await postStripeWebhook(paid);

    await postStripeWebhook({
      id: 'evt_6',
      type: 'customer.subscription.deleted',
      created: Math.floor(Date.now() / 1000),
      data: { object: { id: subscriptionId, metadata: { user_id: user.id, plan: 'annual' } } },
    });

    const retry = await postStripeWebhook(paid);
    const retryBody = await retry.json();

    expect(retryBody.duplicated).toBe(true);
    expect(retryBody.entitlement.revoked_at).not.toBeNull();
  });

  test('assinatura inválida → 401; caminho legado dev segue funcionando em teste', async () => {
    const tampered = await fetch(`${orchestrator.webserverUrl}/api/v1/billing/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': 't=1,v1=deadbeef' },
      body: JSON.stringify({ id: 'evt_x', type: 'invoice.paid', data: { object: {} } }),
    });

    expect(tampered.status).toBe(401);

    const legacyBody = JSON.stringify({
      event_type: 'subscription.paid',
      provider: 'dev',
      provider_ref: `dev_${crypto.randomUUID()}`,
      user_id: (await orchestrator.createUser()).id,
      plan: 'monthly',
    });

    const legacy = await fetch(`${orchestrator.webserverUrl}/api/v1/billing/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tabnews-signature': billing.signWebhookPayload(legacyBody, 'whsec_test_local'),
      },
      body: legacyBody,
    });

    expect(legacy.status).toBe(200);
  });
});
```

(importar `billing from 'models/billing.js'` e `crypto` do `node:crypto` no topo.)

- [ ] **Step 2: Rodar e ver falhar**

Mesmo comando com servidor no ar → FAIL (rota ainda não despacha `stripe-signature`; o caminho legado pode passar — os casos Stripe falham com 401/ignorado).

- [ ] **Step 3: Implementar a rota**

```js
// pages/api/v1/billing/webhook/index.public.js — postHandler
const STRIPE_SIGNATURE_HEADER = 'stripe-signature';

async function postHandler(request, response) {
  const stripeSignature = request.headers[STRIPE_SIGNATURE_HEADER];

  if (stripeSignature) {
    const result = await billing.processStripeWebhook(request.rawBody, stripeSignature);

    return response.status(200).json(result);
  }

  billing.verifyWebhookSignature(request.rawBody, request.headers[billing.WEBHOOK_SIGNATURE_HEADER]);

  let payload;

  try {
    payload = JSON.parse(request.rawBody);
  } catch {
    throw new ValidationError({
      message: 'O corpo do webhook não é um JSON válido.',
      action: 'Envie um JSON com os campos do evento de cobrança.',
      errorLocationCode: 'CONTROLLER:BILLING:WEBHOOK:INVALID_JSON',
      key: 'body',
    });
  }

  const result = await billing.processWebhook(payload);

  return response.status(200).json({
    received: true,
    event_type: result.event_type,
    duplicated: result.duplicated,
    entitlement: result.entitlement,
  });
}
```

- [ ] **Step 4: Implementar o simulador (autossuficiente, sem aliases do jsconfig)**

```js
// infra/scripts/stripe-webhook-simulate.mjs
#!/usr/bin/env node
import crypto from 'node:crypto';

// Uso (com envs do .env carregadas):
//   node -r dotenv-expand/config infra/scripts/stripe-webhook-simulate.mjs invoice.paid \
//     --subscription sub_local_1 --user-id <uuid> --plan monthly [--expires-at 2027-01-14T00:00:00Z] [--url http://localhost:3000]
//   node -r dotenv-expand/config infra/scripts/stripe-webhook-simulate.mjs customer.subscription.deleted \
//     --subscription sub_local_1 [--user-id <uuid> --plan monthly] [--url http://localhost:3000]

const args = process.argv.slice(2);
const mode = args[0];
const flags = {};

for (let index = 1; index < args.length; index += 2) {
  flags[args[index].replace(/^--/, '').replaceAll('-', '_')] = args[index + 1];
}

const USAGE = [
  'Uso: node -r dotenv-expand/config infra/scripts/stripe-webhook-simulate.mjs <modo> [flags]',
  'Modos: invoice.paid | customer.subscription.deleted',
  'Flags: --subscription <id> --user-id <uuid> --plan monthly|annual --expires-at <ISO> --url <base> --help',
].join('\n');

if (!mode || flags.help !== undefined) {
  console.log(USAGE);
  process.exit(mode ? 0 : 1);
}

const secret = process.env.STRIPE_WEBHOOK_SECRET;

if (!secret) {
  console.error('STRIPE_WEBHOOK_SECRET não definido no ambiente.');
  process.exit(1);
}

const baseUrl = flags.url ?? 'http://localhost:3000';
const now = Math.floor(Date.now() / 1000);
let event;

if (mode === 'invoice.paid') {
  const periodEnd = flags.expires_at ? Math.floor(new Date(flags.expires_at).getTime() / 1000) : now + 30 * 86_400;

  event = {
    id: `evt_sim_${crypto.randomUUID()}`,
    type: mode,
    created: now,
    data: {
      object: {
        subscription: flags.subscription,
        parent: { subscription_details: { metadata: { user_id: flags.user_id, plan: flags.plan ?? 'monthly' } } },
        lines: { data: [{ period: { end: periodEnd } }] },
      },
    },
  };
} else if (mode === 'customer.subscription.deleted') {
  const metadata = flags.user_id ? { user_id: flags.user_id, plan: flags.plan ?? 'monthly' } : undefined;

  event = {
    id: `evt_sim_${crypto.randomUUID()}`,
    type: mode,
    created: now,
    data: { object: { id: flags.subscription, ...(metadata ? { metadata } : {}) } },
  };
} else {
  console.error(`Modo desconhecido: ${mode}\n${USAGE}`);
  process.exit(1);
}

const rawBody = JSON.stringify(event);
const signature = crypto.createHmac('sha256', secret).update(`${now}.${rawBody}`).digest('hex');

const response = await fetch(`${baseUrl}/api/v1/billing/webhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'stripe-signature': `t=${now},v1=${signature}` },
  body: rawBody,
});

const responseBody = await response.text();

console.log(`status: ${response.status}`);
console.log(responseBody);

process.exit(response.ok ? 0 : 1);
```

- [ ] **Step 5: Rodar integração e ver passar**

Servidor no ar com `$env:NODE_ENV='test'`, envs limpas e `$env:STRIPE_WEBHOOK_SECRET='whsec_test_local'; $env:BILLING_WEBHOOK_SECRET='whsec_test_local'`:

```powershell
npx vitest run --project integration --maxWorkers=2 tests/integration/api/v1/billing/webhook/post.test.js > "$env:TEMP\vitest-webhook.log" 2>&1
```

→ PASS.

- [ ] **Step 6: Lint + commit**

```bash
git add pages/api/v1/billing/webhook/index.public.js infra/scripts/stripe-webhook-simulate.mjs tests/integration/api/v1/billing/webhook/post.test.js
git commit -m "feat(billing): rota webhook com despacho stripe-signature e simulador local"
```

---

### Task 7: UI `/assinatura` + `configuration.billing_provider` + `.env.example`

**Files:**

- Modify: `pages/api/v1/configuration/index.public.js`, `pages/assinatura/index.public.js`, `.env.example`
- Test: `tests/unit/interface/pages/assinatura.test.js` (novo)

**Interfaces:**

- Produces: `GET /api/v1/configuration` retorna `billing_provider` (valor efetivo de `BILLING_PROVIDER`/`dev`, sem segredo).
- Produces: página `/assinatura` com 409 → flash + `mutate()`; `checkout_url` absoluta `http(s)` → `window.location.assign` sem flash; relativa → flash sucesso + `mutate()`; `?checkout=sucesso` → flash informativo + SWR `refreshInterval` curto até a entitlement existir; `?checkout=cancelado` → flash; copy do card muda quando `billing_provider === 'stripe'`.
- Modifies: `.env.example` com bloco Stripe (sem valores reais).

- [ ] **Step 1: Escrever o teste da página**

```js
// tests/unit/interface/pages/assinatura.test.js
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import AssinaturaPage from 'pages/assinatura/index.public.js';

const mocks = vi.hoisted(() => ({
  state: { user: null, isLoading: false },
  assign: vi.fn(),
  mutate: vi.fn(),
  fetchMock: vi.fn(),
  swrCalls: [],
  configuration: { body: { billing_provider: 'dev' } },
  entitlement: null,
}));

vi.mock('next/router', () => ({
  useRouter: () => ({ query: mocks.query ?? {}, replace: vi.fn() }),
}));

vi.mock('pages/interface', () => ({
  useUser: () => ({ user: mocks.state.user, isLoading: mocks.state.isLoading }),
  createErrorMessage: (body) => body?.message ?? 'erro',
}));

vi.mock('swr', () => ({
  default: (key, options) => {
    mocks.swrCalls.push({ key, options });
    mocks.lastOptions = options;

    if (key === '/api/v1/configuration') {
      return { data: mocks.configuration };
    }

    return { data: mocks.entitlement ? { body: { entitlement: mocks.entitlement } } : undefined, mutate: mocks.mutate };
  },
}));

vi.stubGlobal('fetch', mocks.fetchMock);
vi.stubGlobal('location', { assign: mocks.assign });

function resposta(status, body) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) };
}

function renderPage() {
  mocks.state.user = { id: 'u1', username: 'user' };
  mocks.state.isLoading = false;

  return render(<AssinaturaPage />);
}

describe('Página /assinatura (provider stripe)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.entitlement = null;
  });

  test('409 mostra flash de assinatura ativa e revalida, sem redirecionar', async () => {
    mocks.fetchMock.mockResolvedValueOnce(resposta(409, { message: 'Você já possui uma assinatura ativa.' }));

    renderPage();
    fireEvent.click(screen.getByText('Assinar'));

    await waitFor(() => expect(screen.getByText(/já possui uma assinatura ativa/i)).toBeTruthy());
    expect(mocks.mutate).toHaveBeenCalled();
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  test('checkout_url absoluta redireciona sem flash de sucesso', async () => {
    mocks.configuration.body.billing_provider = 'stripe';
    mocks.fetchMock.mockResolvedValueOnce(
      resposta(201, { provider: 'stripe', checkout_url: 'https://checkout.stripe.com/c/pay/x' }),
    );

    renderPage();
    fireEvent.click(screen.getByText('Assinar'));

    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/x'));
    expect(screen.queryByText(/ativada/i)).toBeNull();
  });

  test('checkout_url relativa (dev) mantém flash e mutate', async () => {
    mocks.fetchMock.mockResolvedValueOnce(resposta(201, { provider: 'dev', checkout_url: '/assinatura?status=ativa' }));

    renderPage();
    fireEvent.click(screen.getByText('Assinar'));

    await waitFor(() => expect(screen.getByText(/Assinatura ativada/i)).toBeTruthy());
    expect(mocks.mutate).toHaveBeenCalled();
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  test('?checkout=sucesso mostra flash informativo e liga refreshInterval até a entitlement', async () => {
    mocks.query = { checkout: 'sucesso' };

    renderPage();

    expect(screen.getByText(/será ativada assim que o pagamento for confirmado/i)).toBeTruthy();

    const entitlementCall = mocks.swrCalls.find((call) => call.key === '/api/v1/billing/entitlements');

    expect(entitlementCall.options.refreshInterval).toBe(5_000);
  });

  test('?checkout=cancelado mostra flash sem erro', () => {
    mocks.query = { checkout: 'cancelado' };

    renderPage();

    expect(screen.getByText(/Checkout cancelado/i)).toBeTruthy();
  });

  test('copy do card muda quando billing_provider=stripe', () => {
    mocks.configuration.body.billing_provider = 'stripe';

    renderPage();

    expect(screen.getByText(/ambiente seguro de pagamento do Stripe/i)).toBeTruthy();
  });
});
```

(`mocks.query` lido pelo mock do router; ajustar o hoisted para incluir `query: {}`.)

- [ ] **Step 2: Rodar e ver falhar**

`npx vitest run --project ui tests/unit/interface/pages/assinatura.test.js` → FAIL (sem 409 handler, sem redirect, sem copy stripe).

- [ ] **Step 3: Implementar**

`pages/api/v1/configuration/index.public.js`:

```js
function getHandler(request, response) {
  const billingProvider = ['dev', 'stripe'].includes(process.env.BILLING_PROVIDER)
    ? process.env.BILLING_PROVIDER
    : 'dev';

  return response.status(200).json({
    ab_title_percent: titleVariant.getPercent(),
    billing_provider: billingProvider,
  });
}
```

`pages/assinatura/index.public.js` (delta):

```js
import { useRouter } from 'next/router';
// ...
const router = useRouter();
const { data: configuration } = useSWR('/api/v1/configuration', { revalidateOnFocus: false });
const billingProvider = configuration?.body?.billing_provider ?? 'dev';

// Derivado do router (sem useState): reaparece quando o router hidratar a query.
const checkoutFlash =
  router.query.checkout === 'sucesso'
    ? {
        variant: 'default',
        text: 'Pagamento recebido. A assinatura será ativada assim que o pagamento for confirmado pelo gateway.',
      }
    : router.query.checkout === 'cancelado'
      ? { variant: 'warning', text: 'Checkout cancelado. Nenhuma cobrança foi feita.' }
      : null;

const { data, mutate } = useSWR(user ? '/api/v1/billing/entitlements' : null, {
  revalidateOnFocus: true,
  // Revalidação curta só enquanto aguarda o webhook confirmar o pagamento.
  refreshInterval: entitlement || router.query.checkout !== 'sucesso' ? 0 : 5_000,
});

async function handleSubscribe() {
  setMessage(null);
  setIsSubmitting(true);

  try {
    const response = await fetch('/api/v1/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan }),
    });

    const responseBody = await response.json();

    if (!response.ok) {
      if (response.status === 409) {
        setMessage({ variant: 'warning', text: 'Você já possui uma assinatura ativa.' });
        mutate();
        return;
      }

      setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
      return;
    }

    if (/^https?:\/\//i.test(responseBody.checkout_url ?? '')) {
      window.location.assign(responseBody.checkout_url);
      return;
    }

    setMessage({ variant: 'success', text: 'Assinatura ativada. Obrigado por apoiar o jornalismo independente!' });
    mutate();
  } catch {
    setMessage({ variant: 'danger', text: 'Não foi possível iniciar a assinatura. Tente novamente.' });
  } finally {
    setIsSubmitting(false);
  }
}
```

Renderizar `checkoutFlash` quando não houver `message`; copy do card:

```jsx
<Text as="p" sx={{ mt: 3, fontSize: 0, color: 'fg.muted' }}>
  {billingProvider === 'stripe'
    ? 'Você será redirecionado ao ambiente seguro de pagamento do Stripe. O acesso é liberado após a confirmação do pagamento.'
    : 'O gateway de pagamento está em integração. Nesta instalação a assinatura é ativada imediatamente, sem cobrança, para testes.'}
</Text>
```

`.env.example` — acrescentar bloco (sem valores reais):

```bash
# Billing — gateway de pagamento (P3: Stripe). `dev` concede a assinatura na
# hora e SÓ serve para desenvolvimento/testes (bloqueado em produção).
BILLING_PROVIDER="dev"
# Segredo HMAC do webhook legado `dev` (não usar em produção).
BILLING_WEBHOOK_SECRET=""
# Stripe: credenciais entram quando a conta existir; NUNCA versionar chaves.
STRIPE_SECRET_KEY=""
STRIPE_WEBHOOK_SECRET=""
STRIPE_PRICE_MONTHLY=""
STRIPE_PRICE_ANNUAL=""
# Opcional: fixa o header Stripe-Version.
STRIPE_API_VERSION=""
# Opcional, SÓ para simulação local (ignorado em produção).
STRIPE_API_BASE_URL=""
```

- [ ] **Step 4: Rodar e ver passar**

Mesmo comando do Step 2 → PASS.

- [ ] **Step 5: Lint + commit**

```bash
git add pages/api/v1/configuration/index.public.js pages/assinatura/index.public.js .env.example tests/unit/interface/pages/assinatura.test.js
git commit -m "feat(billing): UI de assinatura para stripe com 409, redirecionamento e revalidação"
```

---

### Task 8: Gate do Bloco 1

**Files:** nenhum (validação).

- [ ] **Step 1: Suíte completa em blocos (envs locais limpas)**

```powershell
$env:DATABASE_URL=''; $env:UPSTASH_REDIS_REST_URL=''; $env:UPSTASH_REDIS_REST_TOKEN=''
npx vitest run --project unit --maxWorkers=2 > "$env:TEMP\vitest-unit.log" 2>&1
npx vitest run --project ui --maxWorkers=2 > "$env:TEMP\vitest-ui.log" 2>&1
npx vitest run --project integration --maxWorkers=2 > "$env:TEMP\vitest-integration.log" 2>&1
```

Todos PASS (baseline T20: 66 arquivos/715 passed + 2 skipped, mais os novos).

- [ ] **Step 2: Build + servidor de validação manual**

```powershell
$env:DATABASE_URL=''; $env:UPSTASH_REDIS_REST_URL=''; $env:UPSTASH_REDIS_REST_TOKEN=''
$env:NEXT_BUILD_CPUS='1'
npm run build
$env:NODE_ENV='test'; $env:STRIPE_WEBHOOK_SECRET='whsec_test_local'; $env:BILLING_WEBHOOK_SECRET='whsec_test_local'
npm run start
```

- [ ] **Step 3: Validação manual com o simulador (banco local)**

Criar usuário de teste (UI ou seed local), pegar o UUID no banco (`docker exec postgres-dev psql -U postgres -d postgres_dev -c "select id, username from users limit 5;"`) e rodar:

```powershell
node -r dotenv-expand/config infra/scripts/stripe-webhook-simulate.mjs invoice.paid --subscription sub_manual_1 --user-id <uuid> --plan monthly
# → 200, entitlement criada
# replay do mesmo comando → 200 duplicated: true
# invoice.paid com --expires-at futuro → 200 (extensão)
node -r dotenv-expand/config infra/scripts/stripe-webhook-simulate.mjs customer.subscription.deleted --subscription sub_manual_1 --user-id <uuid> --plan monthly
# → 200; conferir revoked_at preenchido
# invoice.paid novamente → 200 duplicated: true (não ressuscita)
```

Conferir `GET /api/v1/billing/entitlements` (com sessão do usuário) e a UI `/assinatura` (flash, copy stripe via `BILLING_PROVIDER=stripe` no processo do servidor sem chaves → checkout responde 503 com nomes de variáveis; card mostra copy Stripe).

- [ ] **Step 4: Seed local e limpeza**

```powershell
$env:DATABASE_URL=''
npm run services:seed
```

Confirmar: nenhum comando tocou Neon; nenhuma migration criada; nenhum segredo em diff/log; nada pushado.

- [ ] **Step 5: Registro**

Atualizar o work state (claude-mem) com o resultado do bloco e, se houver lição/desvio de design, registrar em `memory/` conforme seção 7 do AGENTS.
