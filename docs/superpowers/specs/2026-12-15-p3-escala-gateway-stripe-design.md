# P3 — Escala, Stripe e dívida — Design

**Data:** 2026-12-15
**Status:** aguardando aprovação do Jonathas (hard gate do brainstorming)
**Fases anteriores:** P0, P1, P2.1, P2.2 e P2.3 concluídas e no remoto (`fase-2` em `7b94fb6`)

---

## 1. Intenção e por quê

A P3 do plano de correção (`docs/audit/09_PLANO_DE_CORRECAO.md`) é a última fase aberta e junta três frentes que o portal precisa para sair do modo "operando em dev":

1. **Monetização real.** O billing só aceita `provider: 'dev'` (`models/billing.js:11`), que concede a entitlement na hora. Em produção o checkout `dev` responde 503 (`SEC-003`), mas o webhook `dev` continua aceitável e não existe gateway real (MISS-014). O Jonathas escolheu **Stripe**, validado com webhook assinado simulado local; as credenciais de conexão entram depois.
2. **Escala e performance.** Push em broadcast ainda é `for` com `await` por inscrição dentro da request (`PERF-004`); o rate limit Upstash está wired mas inerte sem `RATE_LIMITS` (`SEC-008`); o Lighthouse baseline (T20) deu home mobile **58** / desktop 95 e matéria mobile **78** / desktop 95, com LCP mobile de 6,0 s, TBT 830 ms e 242 KiB de JS não usado. Há também CSP com `'unsafe-inline'` em `script-src` (`ARCH-009`).
3. **Dívida estrutural.** `models/content.js` (~1,5 mil linhas) concentra ranking, fila editorial, transições e validações; status é validado em mais de um lugar (`ARCH-001`/`ARCH-014`); o contrato frontend↔API editorial não é tipado; schema vigente e ADRs das fases 2/3 não estão documentados em `docs/prd/01-arquitetura.md`.

As chaves de produção de Turnstile e SMTP só fazem sentido quando o site for hospedado. Nesta fase o código fica **env-gated e documentado** (Turnstile já pula a verificação sem `TURNSTILE_SECRET_KEY`; SMTP lê `EMAIL_*`/`NEWSLETTER_FROM`), sem comprar/colar credenciais. O Upstash já está no `.env` local (URL + token); o que falta é o caminho de código/configuração ativo.

## 2. Objetivos

- Provider `stripe` real em `models/billing.js` — checkout via Checkout Session (assinatura) e webhook com verificação `stripe-signature` — validado localmente com webhook simulado e testes, sem credenciais reais.
- Entitlement de assinatura **só nasce no webhook**; renovação estende `expires_at`; cancelamento e reembolso **total** revogam (parcial é ignorado); revogação é pegajosa e cobre inversão de ordem de eventos (tombstone); replay de evento é idempotente. Checkout duplicado com assinatura ativa → 409. `dev` continua para testes locais e é bloqueado em produção (checkout **e** webhook).
- Push broadcast sai da request: rota enfileira job pg-boss, worker processa em lotes com concorrência limitada.
- Rate limit Upstash deixa de ser inerte quando `RATE_LIMITS` é configurado; rotas sensíveis falham fechadas (503) se o limitador falhar; caminho normal sem config continua livre em dev/test.
- Performance mobile: atacar as causas medidas do LCP/TBT/bundle (Turnstile global, banner de consentimento montando pós-hidratação, JS compartilhado pesado), reservar dimensão do hero (PERF-005) e eliminar o swap em dois passos do título A/B (PERF-006). Meta: **≥ 90 mobile e desktop** em home e matéria; desktop não pode regredir. Re-medir com `npm run lighthouse` e registrar antes/depois.
- CSP revisada com decisão baseada em evidência do build: remover `'unsafe-inline'` de `script-src` (hashes) se o HTML pré-renderizado permitir; senão manter e documentar em ADR por que nonce/SSR não compensa.
- Extrair `editorial`/`ranking` de `models/content.js` e centralizar status/transições em módulo único, preservando comportamento.
- Contrato tipado do conteúdo editorial (API ↔ painel) via JSDoc + `checkJs` verificado por `tsc --noEmit`, sem migrar o repo para TypeScript.
- Documentar schema vigente, variáveis de produção e ADRs das fases 2/3 em `docs/prd/01-arquitetura.md`; atualizar `.env.example`, baseline Lighthouse e status em `09_PLANO_DE_CORRECAO.md`.

## 3. Não-objetivos

- Credenciais reais Stripe, Turnstile ou SMTP; conta de gateway; deploy/hospedagem; worker em produção (MISS-015) e alertas ativos (MISS-016).
- Migrar o projeto para TypeScript (.ts/.tsx) ou trocar validação runtime por Zod/TS.
- Nonce por requisição / `getServerSideProps` em páginas estáticas; migrar styled-components para outra solução de estilo.
- Trocar ISR/CDN, mexer em banco/Neon, criar migrations (P3 não precisa de nenhuma) ou push para o remoto sem confirmação.
- Checkout de outros meios (Pix/boleto), portal do cliente Stripe, nota fiscal ou conciliação contábil.
- Reescrever o editor, o Markdown ou componentes visuais além do necessário para performance/CLS.

## 4. Anti-objetivos (falha mesmo se funcionar)

- Paywall liberado sem pagamento em produção: `dev` acessível por checkout ou webhook em produção.
- Webhook Stripe aceitar corpo alterado, assinatura antiga (replay) ou evento sem vínculo com usuário/assinatura sem registro; nunca conceder entitlement por `checkout.session.completed` sem pagamento confirmado.
- Renovação perder acesso porque `ON CONFLICT DO NOTHING` ignorou extensão de `expires_at`; revogação ser “desfeita” por retry antigo de evento pago; ou `customer.subscription.deleted`/reembolso chegar antes do primeiro `invoice.paid` e o pagamento atrasado conceder acesso.
- Push duplicar envio em massa no retry além do trade-off at-least-once documentado; job que falha 1 inscrição derrubar todas.
- Limitar rotas em dev/test por causa de Upstash do `.env`, ou quebrar disponibilidade global por Upstash fora do ar (só rotas sensíveis falham fechadas, e só quando o rate limit está configurado).
- Regressão visual/funcional em home, matéria, `/assinatura`, painel editorial; CSP nova quebrando hidratação/console; remoção de JS quebrando Markdown/editor/gráficos.
- Qualquer segredo vazando em código, log, resposta, spec ou commit.

## 5. Restrições

- Host de desenvolvimento tem 8 GB: validar com `$env:NEXT_BUILD_CPUS='1'` + `npm run build` + `npm run start`; **nunca** `next dev` durante a implementação.
- `.env` local aponta para Neon e Upstash reais: subir servidor/build/serviços **sempre** com `DATABASE_URL` e `UPSTASH_*` limpos/vazios no processo quando o alvo for o Postgres local; nunca rodar `migration:run` (P3 não cria migration; Neon fica intocado) nem `services:seed` sem `DATABASE_URL` local sobrescrito (guard SEC-006).
- Suíte de integração zera o banco local; rodar seed local ao final quando necessário. Rodar em blocos com `--maxWorkers=2` e saída em arquivo.
- Segredos nunca saem do `.env*`; `BILLING_WEBHOOK_SECRET`, `STRIPE_*`, `TOTP_ENCRYPTION_KEY`, VAPID, Upstash e `CRON_SECRET` nunca aparecem em logs, respostas, diffs ou specs. Env do Stripe nunca ecoa chave nem header `Authorization`.
- Não commitar `.superpowers/**`; commits semânticos locais; push e ações em Neon só com OK explícito do Jonathas.
- `core.autocrlf=true`: eslint/prettier antes de commitar.

## 6. Abordagens consideradas (P3 + gateway)

| Opção                                                   | O que é                                                                                                                                                                                                                                                     | Trade-off                                                                                                                                  |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **A — fatias verticais, cobrança primeiro (escolhida)** | 3 blocos independentes com gate próprio: (1) Stripe real env-gated + simulação local; (2) confiabilidade/perf (push em fila, rate limit ativo, LCP/TBT/bundle/CLS, CSP); (3) dívida (extração editorial/ranking, status único, contrato tipado, docs/ADRs). | Entrega valor primeiro (cobrança), mantém cada bloco testável e reversível; leva mais rodadas que só o essencial, mas fecha P3 de verdade. |
| B — só o essencial agora                                | Stripe + rate limit Upstash + docs de env/chaves.                                                                                                                                                                                                           | Rápido, mas P3 continua aberta (push, perf, CSP, refactor, contrato).                                                                      |

**Decisão do Jonathas:** A, com gateway **Stripe**, validação por **webhook simulado local** e credenciais adicionadas depois.

## 7. Decisões do Jonathas

- Gateway: **Stripe**.
- Validação local via webhook assinado simulado; credenciais de conexão depois.
- Abordagem **A** (três blocos acima).
- Chaves de produção Turnstile/SMTP entram apenas se o site for publicado/hospedado; Upstash usa o que já está no `.env`.

## 8. Meus calls (o Jonathas pode corrigir)

- **Stripe sem SDK**: chamadas REST via `fetch` + `node:crypto`; nenhuma dependência nova em runtime.
- **Assinatura recorrente** (`mode=subscription`), com `provider_ref = id da subscription`; `entitlement.grant` vira upsert que estende `expires_at`; `revoked_at` é pegajoso (retry de evento pago não ressuscita entitlement revogado).
- **Eventos que importam**: `invoice.paid` concede/estende; `customer.subscription.deleted` revoga; `charge.refunded` só revoga em **reembolso total** (`refunded === true` ou `amount_refunded >= amount`) — parcial/crédito é 200 ignorado; revogar não cancela a subscription no Stripe (operador cancela no painel; documentado em ADR/runbook). Demais eventos → 200 ignorado.
- **Expiração**: usa fim de período presente no evento/subscription quando existir (item da subscription → raiz → linha da fatura); senão `event.created + PLAN_DURATION_DAYS[plan]`. Determinística por evento → replay não muda nada.
- **Resolução no `invoice.paid`**: metadata (`user_id`/`plan`) vem do evento (locais conhecidos do payload); se ausente, `retrieveSubscription`. Sem subscription (fatura avulsa), 404, status `canceled`/`incomplete_expired` ou metadata inválida (produto/conta externa) → 200 `{ ignored: true, reason }` com log, nunca 422/502 — evita retry storm. Falha de rede/5xx da Stripe → 502 para retry. Metadata válida com usuário inexistente → 422 (contrato do dev).
- **Revogação sem linha (inversão de ordem)**: `customer.subscription.deleted` e `charge.refunded` total fazem tombstone via `entitlement.revokeWithTombstone` (`INSERT ... ON CONFLICT DO UPDATE SET revoked_at = COALESCE(...)`) com `user_id`/`plan` do metadata da subscription; metadata ausente/inválida cai no `UPDATE` por `provider_ref`. `invoice.paid` posterior encontra linha revogada e não ressuscita.
- **Checkout duplicado**: usuário com entitlement ativa → `ConflictError` 409 antes de chamar o gateway (dev e stripe). Na Stripe, `Idempotency-Key` determinístico `checkout:{user_id}:{plan}:{UTC YYYY-MM-DD}` colapsa duplo clique/duas abas no mesmo dia; UI desabilita o botão enquanto envia.
- **Webhook `dev` bloqueado em produção**, como o checkout `dev`.
- **Seleção de provider**: corpo da request (se enviado) → senão `BILLING_PROVIDER` → senão `dev`. Em produção sem `BILLING_PROVIDER=stripe`, o checkout falha fechado (dev bloqueado). `stripe` sem chaves responde 503 com nomes das variáveis faltantes.
- **Push**: rota responde **202** `{ queued: true, job_id }`; processamento at-least-once no worker; falha individual de inscrição não derruba o job.
- **Rate limit**: `rateLimitPaths` default continua vazio no código (dev/test sem Upstash real); produção exige `RATE_LIMITS` (já documentado no `.env.example`). Com limitador configurado, erro/timeout no Upstash em rota sensível → **503**; rotas gerais continuam fail-open com log. Ativação em produção entra no checklist de deploy (SEC-008 fica código-pronto + config).
- **Performance**: Turnstile carrega script só sob desafio; `ConsentBanner` renderiza no HTML estático (visível por padrão) e some após hidratação se houver consentimento salvo; title A/B vira valor derivado (sem `useState+useEffect`); alvo ≥ 90 mobile, com número medido após cada mudança.
- **CSP**: decisão por evidência do build. Se não houver script inline executável (ou houver conjunto fixo e pequeno), remover `'unsafe-inline'` de `script-src`/usar hashes; se o inline variar por página, manter `'unsafe-inline'` em `script-src` e registrar ADR com a evidência. `style-src` mantém `'unsafe-inline'` (styles injetados por styled-components). Não introduzir nonce/SSR.
- **Contrato tipado**: JSDoc + `tsconfig.json` com `allowJs`/`checkJs`/`noEmit` escopado ao contrato editorial, rota da API e componente consumidor; devDependencies `typescript` (e tipos necessários); script `npm run typecheck`. Migração total para TS fica fora.
- **Chaves de produção**: nenhuma chave real nesta fase; `.env.example` e doc de arquitetura ganham checklist de produção; limpar do `.env` local a variável legada `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SECRET_KEY` (não lida pelo código; nome com prefixo público é risco de exposição).
- **Sem migration em P3**; Neon não é tocado.

---

## 9. Desenho — Bloco 1: Stripe (MISS-014, SEC-003/SEC-015)

### 9.1 Variáveis de ambiente

Novas/documented em `.env.example` (sem valores reais):

- `BILLING_PROVIDER` — `dev` | `stripe`; default `dev`.
- `BILLING_WEBHOOK_SECRET` — segredo HMAC do webhook legado `dev` (não usar em produção).
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`.
- `STRIPE_API_VERSION` — opcional; quando presente, vai no header `Stripe-Version`.
- `STRIPE_API_BASE_URL` — opcional, default `https://api.stripe.com`; **ignorado em produção** (sempre stripe.com). Existe para testes/simulação local.

### 9.2 `infra/stripe.js` (novo) — REST mínimo + assinatura

Sem SDK `stripe`. Funções puras/I/O pequenas, com `fetch` injetável para teste:

- `verifyWebhookSignature(rawBody, signatureHeader, { secret, toleranceSeconds = 300, now = Date.now() })`
  - Header `stripe-signature` é lista `k=v` separada por vírgula (`t`, `v1` pode repetir, `v0` ignorado, chaves desconhecidas ignoradas).
  - Esperado: `HMAC-SHA256(secret, `${t}.${rawBody}`)` em hex; aceitar se **algum** `v1` bate em tempo constante (`crypto.timingSafeEqual`).
  - Rejeitar: header ausente/malformado, `t` fora da tolerância (300 s), assinatura inválida → `UnauthorizedError` (401) com `errorLocationCode` próprio.
  - Sem `STRIPE_WEBHOOK_SECRET` → `ServiceError` 503 (nome da variável, não valor).
  - Exportar `signWebhookPayload(rawBody, secret, timestamp)` (mesmo esquema) para testes/simulador.
- `createCheckoutSession({ secretKey, priceId, userId, plan, successUrl, cancelUrl, apiBaseUrl, apiVersion, idempotencyKey, fetchImpl })`
  - `POST {apiBaseUrl}/v1/checkout/sessions`, `Authorization: Basic base64(secretKey + ':')`, `Content-Type: application/x-www-form-urlencoded`, `Idempotency-Key` (quando recebido), timeout (`AbortSignal.timeout(10_000)`).
  - Campos: `mode=subscription`, `line_items[0][price]={priceId}`, `line_items[0][quantity]=1`, `success_url`, `cancel_url`, `client_reference_id={userId}`, `metadata[user_id]`, `metadata[plan]`, `subscription_data[metadata][user_id]`, `subscription_data[metadata][plan]`.
  - Retorna `{ id, url }`; resposta não-ok/inválida → `ServiceError` 502 com mensagem sanitizada (nunca ecoar chave nem corpo inteiro; pode logar status/code/request-id do Stripe).
- `retrieveSubscription(subscriptionId, opts)` e `retrieveInvoice(invoiceId, opts)` — `GET` com mesma autenticação/base; usados como fallback de resolução no webhook.
- `resolveApiBaseUrl()` — em `NODE_ENV=production` ignora `STRIPE_API_BASE_URL`.

### 9.3 `models/billing.js`

- `SUPPORTED_PROVIDERS = new Set(['dev', 'stripe'])`; `models/validator.js`: schema `provider` vira `valid('dev', 'stripe')` **sem `.default('dev')`** (o default passa a ser resolvido no billing; o default Joi atropelaria `BILLING_PROVIDER`). `billing_webhook` legado continua `dev`-only.
- Resolução de provider em `createCheckout`: `postedCheckout?.provider ?? process.env.BILLING_PROVIDER ?? 'dev'`; inválido → 422 (`PROVIDER_NOT_SUPPORTED`); `dev` + `NODE_ENV=production` → 503 existente.
- Guarda de assinatura ativa em `createCheckout`, antes de qualquer ramo: `entitlement.findActiveByUserId(currentUser.id)` retorna linha → `ConflictError` 409 (`já possui assinatura ativa`), sem chamar Stripe nem criar entitlement. Vale para `dev` e `stripe`; cobre recompra acidental e duplo clique após o webhook.
- `createCheckout` — ramo `stripe`:
  - Exige `STRIPE_SECRET_KEY` e o price id do plano (`STRIPE_PRICE_MONTHLY`/`STRIPE_PRICE_ANNUAL`); faltando → `ServiceError` 503 com `action` listando apenas os nomes das variáveis.
  - `successUrl = `${webserver.host}/assinatura?checkout=sucesso``; `cancelUrl = `${webserver.host}/assinatura?checkout=cancelado``.
  - `Idempotency-Key = checkout:${currentUser.id}:${plan}:${YYYY-MM-DD em UTC}` passado ao helper (colapsa duplo clique/duas abas antes do webhook; chave expira em 24 h na Stripe).
  - **Não** concede entitlement; retorna `{ provider: 'stripe', plan, provider_ref: session.id, checkout_url: session.url }` (sem `entitlement`).
  - Ramo `dev` permanece igual (entitlement imediata, `provider_ref = dev_<uuid>`, `checkout_url: '/assinatura?status=ativa'`).
- `processWebhook(payload, options)` (legado dev): adiciona guard `provider === 'dev' && NODE_ENV === 'production' → 503`; resto igual.
- `processStripeWebhook(rawBody, signatureHeader, options = {})`:
  1. `verifyWebhookSignature(rawBody, signatureHeader)`; parse JSON (erro → 422).
  2. Despacho por `event.type` (todos os eventos passam pela assinatura; desconhecidos → `{ received: true, ignored: true, event_type: 'ignored' }` 200 sem tocar no banco).
  3. `invoice.paid` → concessão/renovação:
     - Extrai `subscriptionId` do payload (`data.object.subscription` ou `data.object.parent.subscription_details.subscription`). Sem subscription (fatura avulsa/fora do produto) → 200 `{ received: true, ignored: true, reason: 'not-a-subscription-invoice' }` com log.
     - Extrai `metadata` (`data.object.parent?.subscription_details?.metadata`, `data.object.subscription_details?.metadata`, `data.object.lines?.data?.[0]?.metadata`, `data.object.metadata`). Se faltar `user_id`/`plan`, faz `retrieveSubscription(subscriptionId)`: 404 → 200 ignorado (`subscription-not-found`); erro de rede/5xx/timeout → 502 (Stripe retenta); status `canceled`/`incomplete_expired` → 200 ignorado (`subscription-not-active`); metadata ainda ausente/inválida → 200 ignorado com log warn (`metadata-missing` — subscription de outro produto/conta, sem retry storm).
     - `plan` ∈ `monthly|annual`; `user_id` UUID (validação existente); usuário inexistente → 422 (mesmo contrato do dev).
     - `expires_at`: fim de período presente nos dados (`subscription.items.data[0].current_period_end` → `current_period_end` raiz → `invoice.lines.data[0].period.end`, epoch s → Date) ou, na ausência, `new Date(event.created * 1000 + PLAN_DURATION_DAYS[plan] * 86400000)`.
     - Chama a operação interna de concessão com `{ event_type: 'subscription.paid', provider: 'stripe', provider_ref: subscriptionId, user_id, plan, expires_at }`.
  4. `customer.subscription.deleted` → revoga por `provider_ref = data.object.id` usando `revokeWithTombstone` quando `data.object.metadata` tiver `user_id`/`plan` válidos (ordem invertida: cria linha já revogada); metadata ausente/inválida → `revokeByProviderRef` (UPDATE) apenas.
  5. `charge.refunded` → reembolso parcial (`refunded !== true && (amount_refunded ?? 0) < amount`) → 200 ignorado (`partial-refund`). Reembolso total: sem `data.object.invoice` → 200 ignorado (`charge-without-invoice`); senão `retrieveInvoice(invoice)` → extrai subscription id (`subscription` ou `parent.subscription_details.subscription`); sem subscription → 200 ignorado; depois `retrieveSubscription` (404 → revoga só por `provider_ref`; 5xx/rede → 502) para ler metadata e revoga com tombstone (`revokeWithTombstone`).
  6. Resposta 200 `{ received: true, event_type, duplicated, entitlement }` (mesma forma do legado) / `{ received: true, ignored: true, reason? }`.
- Operação interna compartilhada de grant/revoke entre dev (payload normalizado) e stripe, para não duplicar validação de usuário/plano.

### 9.4 `models/entitlement.js`

- `grant` passa de `ON CONFLICT DO NOTHING` para upsert:
  - `INSERT ... ON CONFLICT (provider, provider_ref) DO UPDATE SET expires_at = GREATEST(entitlements.expires_at, EXCLUDED.expires_at) WHERE entitlements.revoked_at IS NULL AND (EXCLUDED.expires_at > entitlements.expires_at) RETURNING ...`.
  - Linha inexistente → insere, `duplicated: false`.
  - Linha existente, ativa e com `expires_at` maior → estende, `duplicated: false`.
  - Linha existente sem mudança (mesmo/ menor `expires_at`) ou já revogada → não altera; busca a existente e devolve `duplicated: true`. **Revogado nunca volta** por retry.
  - `expires_at` continua sendo calculado com `PLAN_DURATION_DAYS` quando o chamador não envia.
- `revokeByProviderRef` inalterado (idempotente por `COALESCE(revoked_at, now)`).
- `revokeWithTombstone({ provider, provider_ref, user_id, plan }, options)` (novo): `INSERT INTO entitlements (user_id, plan, provider, provider_ref, expires_at, revoked_at) VALUES ($1, $2, $3, $4, now, now) ON CONFLICT (provider, provider_ref) DO UPDATE SET revoked_at = COALESCE(entitlements.revoked_at, (now() at time zone 'utc')) RETURNING ...`. Cria a linha já revogada quando cancelamento/reembolso chega antes de qualquer `invoice.paid`; sem migration (`expires_at`/`revoked_at` são nullable, `started_at` tem default). Se a linha já existir, só preenche `revoked_at` se ainda nulo. O billing só chama o tombstone quando `user_id` (UUID) existe no banco e `plan` é válido — evita violação de FK; fora disso cai em `revokeByProviderRef` (UPDATE por `provider_ref`) e eventos de revogação continuam respondendo 200.

### 9.5 Rota `pages/api/v1/billing/webhook/index.public.js`

- Mantém leitura de corpo cru (`bodyParser: false`) e `noCache`.
- Despacho por header: se existir `stripe-signature` → `billing.processStripeWebhook(request.rawBody, header)`; senão caminho legado (`verifyWebhookSignature` HMAC + parse + `processWebhook`), agora bloqueado em produção para `dev` (503).
- Erros continuam tratados pelo `controller.handlerOptions` (401 assinatura, 422 payload, 503 config, 502 erro Stripe).

### 9.6 UI (`pages/assinatura`, configuração pública)

- `GET /api/v1/configuration` ganha `billing_provider` (valor efetivo de `BILLING_PROVIDER`/`dev`, sem segredo).
- `/assinatura`:
  - Ao clicar Assinar, continua POST `{ plan }` (sem provider), com botão desabilitado durante o envio; resposta 409 (já assinante) mostra flash de assinatura ativa e revalida o entitlement, sem redirecionar.
  - Se a resposta trouxer `checkout_url` absoluta `http(s)` → redireciona (`window.location.assign`), sem flash de sucesso.
  - Se `checkout_url` relativa (dev) → comportamento atual (flash + `mutate()`).
  - Query `?checkout=sucesso`: flash informativo "Pagamento recebido; a assinatura será ativada assim que o pagamento for confirmado pelo gateway" e revalidação do entitlement (SWR `refreshInterval` curto enquanto não houver entitlement ativo, limitado/encerrado quando aparece). `?checkout=cancelado`: flash de cancelamento, sem erro.
  - Texto do card de assinatura deixa de dizer "ativada imediatamente, sem cobrança" quando `billing_provider === 'stripe'` (usa copy de redirecionamento seguro); mantém o aviso de testes quando `dev`.

### 9.7 Simulador local

- `infra/scripts/stripe-webhook-simulate.mjs`:
  - Assina com `STRIPE_WEBHOOK_SECRET` (lido do ambiente/`.env` pelo padrão dos scripts) no formato real (`t=`, `v1=` HMAC de `${t}.${rawBody}`) e faz POST para `LH/WEBSERVER` (default `http://localhost:3000`) em `/api/v1/billing/webhook`.
  - Modos: `invoice.paid` (`--subscription sub_local_x --user-id <uuid> --plan monthly [--expires-at ISO]`), `customer.subscription.deleted` (`--subscription sub_local_x [--user-id <uuid> --plan monthly]`; com `--user-id`/`--plan` inclui `metadata` em `data.object` para exercitar o tombstone). Monta o `invoice.paid` com metadata em `data.object.parent.subscription_details.metadata` (o caminho feliz não chama a API Stripe; o fallback `retrieveSubscription` é coberto por unit com `fetch` injetado).
  - Imprime status e corpo da resposta; exit code não-zero se não-2xx. `--help` documenta uso.
  - `charge.refunded` não precisa de modo no simulador (resolução exige API Stripe); fica coberto por unit com `fetch` injetado e será validado com Stripe CLI/credenciais reais quando existirem.
- Token de assinatura nunca logado; script não imprime segredo.

### 9.8 Testes do bloco

- Unit (`tests/unit/infra/stripe.test.js`, `tests/unit/models/billing.test.js`):
  - Assinatura: válida passa; corpo alterado falha 401; segredo errado falha; `t` com >300 s falha; múltiplos `v1` (um válido) passa; `v0` ignorado; header malformado falha; segredo ausente → 503.
  - `createCheckout` stripe: monta request corretamente (URL, auth básica, corpo form, metadata/client_reference/subscription_data, `Idempotency-Key` estável por usuário/plano/dia UTC), sem Fetch real (fetch injetado); sem chave/price → 503 com nome da variável; provider `dev` em produção → 503 (existente); provider inválido → 422; `BILLING_PROVIDER=stripe` sem body usa stripe; usuário com entitlement ativa → 409 sem chamar gateway (`dev` e `stripe`).
  - Webhook stripe (fetch injetado): `invoice.paid` com metadata no evento concede com `provider_ref` da subscription e `expires_at` esperado (item da subscription → raiz → linha da fatura → fallback); sem metadata no evento busca subscription; subscription 404/`canceled`/`incomplete_expired`/metadata ausente → 200 ignorado; falha 5xx/rede na Stripe → 502; fatura sem subscription → 200 ignorado; `customer.subscription.deleted` com metadata cria tombstone (linha revogada mesmo sem `invoice.paid` prévio) e sem metadata só atualiza; `charge.refunded` total resolve invoice → revoga com tombstone, parcial → 200 ignorado, sem invoice → 200 ignorado; evento desconhecido → ignorado; JSON inválido com assinatura válida → 422; usuário inexistente → 422; produção + webhook dev → 503.
- Integração (rota real + banco local): POST com assinatura simulada `invoice.paid` cria entitlement; replay idêntico não duplica (`duplicated: true`); novo `invoice.paid` com `expires_at` maior estende; `customer.subscription.deleted` revoga e retry posterior de `invoice.paid` não desfaz a revogação; `customer.subscription.deleted` antes de qualquer `invoice.paid` cria tombstone e o `invoice.paid` posterior não concede; checkout duplicado com entitlement ativa → 409; checkout `stripe` sem chaves → 503; rota legada dev com segredo configurado continua funcionando em `NODE_ENV=test`.
- Validação manual local (servidor buildado + Postgres local, envs Neon/Upstash limpas): rodar simulador para paid → replay → extensão → cancel e conferir respostas; conferir entitlement no banco/`/api/v1/billing/entitlements`.

---

## 10. Desenho — Bloco 2: confiabilidade, performance e CSP

### 10.1 Push em lote via fila (PERF-004)

- `infra/queue.js`: novo helper `enqueue(queueName, data, options = {})` — `startQueue()`, `boss.createQueue(queueName)` (idempotente), `boss.send(queueName, data, { ...JOB_RETRY, ...options })`; retorna `jobId`.
- `jobs/index.js`: separar `jobDefinitions` (agendados com cron, como hoje) de `queueDefinitions` (sob demanda), com `push-broadcast` → handler que chama `pushSubscription.sendToAll(payload)` e devolve o resumo. `infra/worker.js` registra os dois: agendados recebem `schedule` + `work`; sob demanda só `createQueue` + `work` (mesmo log/registro de sucesso/falha por job).
- `models/push-subscription.js`: `sendToAll(payload, options)` deixa de ser loop serial e processa em lotes com concorrência limitada (ex.: lote 100, concorrência 10, sem dependência nova — pool simples com `Promise.allSettled` ou equivalente). Mantém contagem `sent`/`failed`, remoção de inscrição expirada (404/410) e retorno `skipped: 'vapid-not-configured'` quando VAPID ausente. Falha individual nunca rejeita o lote/job; erro fatal (ex.: `findAll`/banco) rejeita → retry do pg-boss. Opcionalmente exportar helper de lote para teste.
- Rota `POST /api/v1/push/send`: mesmos validadores e autorização (`publish:content`); valida o corpo, enfileira `push-broadcast` e responde **202** `{ queued: true, job_id }`. Não envia webpush dentro da request. (Nenhum chamador de UI usa a rota hoje; contrato documentado.)
- Semântica: at-least-once; um crash no meio do job pode reenviar notificação a quem já recebeu no retry — trade-off aceito para broadcast (registrado em ADR junto da fila).
- Testes: unit — lotes/concorrência máxima, isolamento de falha, remoção de 404/410, `skipped` sem VAPID, payload encaminhado correto (sender injetável/mock de `web-push`); integração — rota enfileira job (registro na fila/handler consumido via worker/queue helper) e job chama o envio; teste existente de fila continua verde.

### 10.2 Rate limit Upstash ativo e fail-closed (SEC-008)

- `infra/rate-limit.js`:
  - Reordenar `check`: primeiro resolve o limite via `getLimit(method, path, ip)`; se não há limite → `{ success: true }` (dev/test com `rateLimitPaths: []` nunca toca Upstash). Se há limite e faltam credenciais → `ServiceError` 503 (não apenas em serverless) com nomes das variáveis e `action`.
  - Reutilizar instâncias `Ratelimit`/`Redis` por processo (cache por limite) em vez de criar por request.
  - Exportar `isSensitiveRoute(method, path)` — verdadeiro para as chaves explícitas do mapa de limites (`POST /api/v1/sessions`, `DELETE /api/v1/sessions`, `POST /api/v1/users`, `PATCH /api/v1/activation`, `POST /api/v1/recovery`, `PATCH /api/v1/recovery`, `POST /api/v1/contents`).
  - `getLimit` continua lendo `RATE_LIMITS` JSON com merge sobre defaults; JSON inválido → `ServiceError` (tratado no middleware; rota sensível cai no fail-closed).
- `middleware.public.js`: no `catch` do rate limit, se a rota é sensível **e** o rate limit está configurado/esperado (config presente ou erro de config) → responder 503 JSON `{ message, action }` com status 503 (sem rewrite para 429); rotas gerais mantêm log + `NextResponse.next()` (fail-open). Limite estourado continua com os rewrites atuais (`rate-limit-reached` / `-sessions`).
- Config: `RATE_LIMITS` já aparece no `.env.example` com `{"rateLimitPaths":["/api/v1"]}`; comentar explicitamente que é obrigatório em produção e que sem ele nada é limitado. Ativação real em produção entra no checklist de deploy (hospedagem ainda não definida).
- Testes: unit — `getLimit` (existente + merge env), `isSensitiveRoute`, credenciais ausentes com config → erro, cache de instância (se aplicável); helper de decisão fail-closed testado isoladamente. Sem chamadas reais ao Upstash em teste automatizado. Verificação manual opcional (uma requisição `GET /api/v1/contents` com `RATE_LIMITS` ligado e credenciais do `.env` local, sem estourar limite).

### 10.3 Performance web — LCP/TBT/bundle (metas ≥ 90)

Ponto de partida (T20): home mobile **58** (LCP 6,0 s, TBT 830 ms, JS não usado 242 KiB, CSS não usado 28 KiB, CSS bloqueante 240 ms), matéria mobile **78**; desktop 95 nas duas. O elemento LCP mobile da home é o texto do `ConsentBanner` (montado depois da hidratação via `useEffect`); `_app` monta `<Turnstile />` em toda página e o componente injeta `<Script src="https://challenges.cloudflare.com/...">`; o repo carrega libs pesadas (mermaid/recharts/vis-network) que aparecem em chunks compartilhados — confirmar culpados no build/Lighthouse de cada rodada.

Intervenções:

1. **Turnstile sob demanda.** Remover o `<Script>` ansioso do render; carregar o script da Cloudflare apenas quando houver desafio (detectado no `replaceOriginalFetch` quando a resposta vem com `cf-mitigated: challenge`) ou quando `turnstile.check` for acionado; a fila existente espera o script carregar. Sem sitekey ou sem desafio, zero request/JS de terceiro no load inicial. Preservar comportamento de bloqueio/confirm (`BLOCKED_RESPONSE_MESSAGE`, modal, `ignore`).
2. **Banner de consentimento no HTML estático.** `_app` inicia `analyticsConsent` como `null` (banner visível no SSR/primeiro paint) e no `useEffect` lê o `localStorage`: se houver decisão salva, atualiza o estado (esconde o banner); se não houver, continua visível. O banner é overlay fixo (não desloca o conteúdo); usuário recorrente vê um flash curto até a hidratação — trade-off aceito para o LCP do primeiro visitante/Lighthouse. `Analytics` continua só com consentimento aceito.
3. **JS compartilhado por rota.** Medir `First Load JS` por rota no build e os URLs de `unused-javascript` no Lighthouse; tirar dos chunks globais/página inicial o que só pertence a outras rotas (ex.: carregar via `next/dynamic`/import direto os componentes pesados de Markdown/editor/gráficos/confetti; corrigir imports de barril que impeçam tree-shaking; `optimizePackageImports`/`transpilePackages` se aplicável). Meta: reduzir de forma mensurável o JS não usado e o TBT da home e da matéria sem quebrar editor/Markdown/gráficos (validar páginas `/publicar`, matéria, painel/anúncios/métricas e console sem erros).
4. **Hero com dimensão reservada (PERF-005).** `HeroCard` passa a reservar proporção via CSS (`aspect-ratio: 16/9`, `width: 100%`, `objectFit: cover`, mantendo o teto visual atual ou ajustado com verificação visual) — sem CLS ao carregar imagem externa; alt/loading/referrerPolicy preservados.
5. **Título A/B sem troca em dois passos (PERF-006).** `ContentTitleLink` deriva o título com `useMemo`/cálculo direto a partir de `abTitlePercent`/config e `contentObject`, removendo `useState + useEffect` que causava render extra. Com `AB_TITLE_PERCENT=0` (default), comportamento idêntico ao atual e zero troca; com flag > 0, o swap pós-hidratação continua inerente a página estática e fica documentado no ADR (não introduzir SSR/nonce para isso).
6. **Medição e registro.** Rodar `npm run lighthouse` após o build final (mesmo script/rotas do T20, com conteúdo local publicado), registrar antes/depois em `docs/audit/10_LIGHTHOUSE_BASELINE.md`. Critério de aceite: ≥ 90 mobile e desktop em home e matéria; se uma rota não atingir, registrar o número real e as causas remanescentes medidas (sem maquiar), com desktop ≥ 90 garantido. CLS permanece ~0; FCP/TBT não pioram.

Resíduos aceitáveis se medidos: CSS não usado/bloqueante do pacote `@tabnews/ui` (28 KiB / 240 ms) e bibliotecas de terceiros de páginas específicas fora da home/matéria.

### 10.4 CSP (ARCH-009) — decisão por evidência

1. Após `npm run build`, inspecionar o HTML pré-renderizado das páginas estáticas e listar `<script>` inline executáveis (ignorar data blocks `type="application/json"` como `__NEXT_DATA__`).
2. Se **não houver** script inline executável — ou houver um conjunto fixo/pequeno e idêntico entre páginas — remover `'unsafe-inline'` de `script-src` (ou trocar por hashes `'sha256-...'` se necessário) em `next.config.js`.
3. Se o inline executável variar por página/build de forma que o header estático não cubra — manter `'unsafe-inline'` em `script-src` e registrar em ADR-6/7 a evidência e o motivo (nonce exigiria render dinâmico/SSR em páginas estáticas, custo maior que o ganho de segurança dado o resto do CSP).
4. `style-src` mantém `'unsafe-inline'` (styled-components injeta `<style>` em runtime) — documentar.
5. Validar com navegador real (Playwright): console sem violação de CSP, hidratação/rotas principais funcionando, especialmente se `unsafe-inline` for removido. Registrar decisão final no ADR e atualizar o comentário do topo de `next.config.js` com o número real de páginas/prerender.

---

## 11. Desenho — Bloco 3: dívida estrutural, contrato e docs

### 11.1 Extração de `editorial`/`ranking` e validação única de status

- Novo `constants/content-status.js` (fonte única):
  - `CONTENT_STATUSES` (lista exata do enum/validador atual, conferir migration `1766000000001` + `validator.js`), `PUBLIC_CONTENT_STATUSES = ['published', 'corrected']`, `EDITORIAL_PANEL_STATUSES = ['draft', 'in_review', 'scheduled', 'published']` (whitelist do filtro `?status=` da rota editorial, inclui a aba Publicadas/BUG-006), `EDITORIAL_QUEUE_STATUSES = ['draft', 'in_review', 'scheduled']` (default quando não há `?status`), `DELETED_STATUS`, `FIREWALL_STATUS` (conforme uso real), `EDITORIAL_STATUS_TRANSITIONS` (mapa hoje em `models/content.js:1322`).
  - Consumido por `models/validator.js` (enum Joi de `status`), rota `pages/api/v1/editorial/contents/index.public.js` (whitelist = `EDITORIAL_PANEL_STATUSES`; default = `EDITORIAL_QUEUE_STATUSES`; `?status=published` continua aceito), `models/authorization.js` onde houver lista de status, `models/content.js` e novo `models/editorial.js`. SQL pode manter literais; o objetivo é uma definição só no JS e nos validadores.
- Novo `models/ranking.js`: mover `rankContentListByRelevance` e `getContentScore` de `models/content.js`; `models/content.js` importa (usos em `findAll`/`findTree`). `queries/rankingQueries.js` fica como está.
- Novo `models/editorial.js`: mover `validateStatusTransition`, `findEditorialQueue`, `publishScheduled` (e `findBreaking` se tiver chamador; se não tiver nenhum chamador além do export, avaliar remoção como código morto, seguindo o critério da P2.3). `content.update` importa `editorial.validateStatusTransition`; atualizar chamadores: rota editorial, rota/job `publish-scheduled`, rota PATCH de conteúdo, `jobs/index.js`, testes. Sem ciclo de imports (`editorial` não importa `content`).
- `models/content.js` perde os blocos movidos e não reexporta (atualizar todos os chamadores e testes); comportamento preservado.
- Testes: unit para constantes/transições (paridade de transições válidas/inválidas e permissões, `EDITORIAL_PANEL_STATUSES` com `published` e default de fila com os três) e para `ranking` (`getContentScore`: publicado, não publicado, boost inicial, gravidade, ordenação); suíte existente de editorial/integração como rede de regressão.

### 11.2 Contrato tipado frontend↔API (conteúdo editorial)

- `typescript` em devDependencies (+ `@types/node`, `@types/react` se o `tsc` precisar para os arquivos incluídos); `tsconfig.json` novo: `allowJs: true`, `checkJs: true`, `noEmit: true`, `strict: true`, `skipLibCheck: true`, `moduleResolution`/`paths` compatíveis com `jsconfig.json` (`@/*` e `baseUrl`), `include` restrito aos arquivos do contrato/rota/consumidor + tipos.
- Novo `models/contracts/editorial.js` com `@typedef` JSDoc:
  - `EditorialStatus` (`'draft'|'in_review'|'scheduled'|'published'`), `ContentKind` (valores reais do validator), `EditorialContent` (campos retornados pela fila: id, owner_id, owner_username, section_id, slug, title, body, status, type, kind, campos editoriais como hero/breaking/scheduled/editorial_priority/embed/variant, timestamps), `EditorialContentList = EditorialContent[]`.
  - A rota `GET /api/v1/editorial/contents` anota a saída como `EditorialContentList`; o componente `EditorialPanel` anota os dados consumidos (`useSWR`/estado/abas) com o mesmo tipo importado via JSDoc.
- Script `"typecheck": "tsc --noEmit"` em `package.json`; entra no gate de validação (não substitui lint/unit/integração).
- Não-objetivo: runtime schema novo; Joi/`authorization.filterOutput` continuam sendo a validação de execução.

### 11.3 Documentação, `.env.example` e checklist de produção

- `docs/prd/01-arquitetura.md`:
  - §3 Schema vigente: reconciliar tabelas/colunas com as migrations aplicadas (0A até 3), incluindo `entitlements` completo (`plan`, `provider`, `provider_ref`, `started_at`, `expires_at`, `revoked_at`, unique `(provider, provider_ref)`), `user_totp_recovery_codes`, `follows`, `roles`, `home_slots`, `live_posts`, `subscriptions`, `push_subscriptions`, `revisions`, `source_feeds`, `ingested_items`, `sections`/`tags`/`content_tags`/`corrections`; remover do "alvo" o que virou vigente.
  - §4 ADRs novos (numeração continua após ADR-5):
    - ADR-6: Stripe via REST/fetch sem SDK; Checkout Session recorrente com metadata e `Idempotency-Key`; webhook `stripe-signature`; entitlement nasce no webhook; upsert/revogação com tombstone; reembolso total revoga e parcial ignora (operador cancela a subscription no painel); 409 para checkout com assinatura ativa; eventos externos/desconhecidos → 200 ignorado; `dev` bloqueado em produção; `STRIPE_API_BASE_URL` só local.
    - ADR-7: CSP — decisão tomada no Bloco 2 com evidência (hashes/remoção ou manutenção justificada; `style-src` inline por styled-components; sem nonce/SSR).
    - ADR-8: contrato tipado JSDoc+`tsc` escopado; por que não migrar para TS.
    - ADR-9: broadcast de push via job sob demanda pg-boss, lotes/concorrência, at-least-once; motivo de não fazer na request.
    - ADR-10: rate limit Upstash por `RATE_LIMITS`; fail-closed só em rotas sensíveis configuradas (SEC-008 depende de configuração de produção).
  - §5 Dependências: atualizar (Stripe sem SDK; pg-boss já existente; `typescript`/tipos como devDependency; Upstash; Turnstile/SMTP).
  - Nova seção "Checklist de variáveis de produção": tabela por grupo — DB (`DATABASE_URL`/POSTGRES), billing (`BILLING_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`), Turnstile (`NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY` de produção — não a chave de teste — e `TURNSTILE_SECRET_KEY`), SMTP/newsletter (`EMAIL_*`, `NEWSLETTER_FROM`), rate limit (`UPSTASH_REDIS_REST_URL/TOKEN`, `RATE_LIMITS` com `rateLimitPaths`), jobs (`CRON_SECRET`, worker), segurança (`TOTP_ENCRYPTION_KEY`, VAPID), observabilidade (`AXIOM_*`, `ALERT_WEBHOOK_URL`). Sem valores.
- `.env.example`: adicionar variáveis Stripe/`BILLING_PROVIDER`/`BILLING_WEBHOOK_SECRET`, comentários de produção (Turnstile chave de produção, SMTP/NEWSLETTER_FROM, `RATE_LIMITS` obrigatório em produção, Stripe) e manter o resto. Remover do `.env` local a chave legada `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SECRET_KEY` (script/edição sem imprimir o valor; `.env` não é rastreado). Conferir que o código lê apenas `TURNSTILE_SECRET_KEY`.
- `docs/audit/10_LIGHTHOUSE_BASELINE.md`: seção pós-P3 com números reais (via `npm run lighthouse`).
- `docs/audit/09_PLANO_DE_CORRECAO.md`: registrar P3 executada (itens entregues, pendências externas: credenciais Stripe, hospedagem/worker, chaves de produção Turnstile/SMTP, ativação `RATE_LIMITS` em produção). Não alterar auditorias históricas além de status quando couber.

---

## 12. Ordem de execução e validação

1. **Bloco 1 — Stripe**: infra/stripe + billing + entitlement upsert + rota + UI + simulador + testes. Gate: lint, unit, ui, integração do billing (local), build, validação manual com simulador.
2. **Bloco 2 — confiabilidade/perf/CSP**: push fila (queue/jobs/worker/route/model), rate limit Upstash fail-closed, Turnstile lazy, ConsentBanner SSR, bundle/JS, HeroCard, A/B derivado, CSP por evidência, Lighthouse pós e doc. Gate do bloco: lint, unit, ui, integração afetada (fila/push/rate limit), build, Playwright/console nas rotas principais, Lighthouse registrado.
3. **Bloco 3 — dívida/docs**: extração editorial/ranking + status único, contrato JSDoc/tsc (`npm run typecheck`), `.env.example`/`.env` Turnstile cleanup, docs (schema/ADRs/checklist/plano/baseline). Gate: lint, typecheck, unit, ui, integração, build.

Gate final: `npm run lint`, `npm run typecheck`, unit, ui, integração completa nos 3 blocos (local, `--maxWorkers=2`; baseline T20: 66 arquivos/715 passed + 2 skipped, mais testes novos), `npm run build` com `NEXT_BUILD_CPUS=1`, smoke das jornadas (home, busca, matéria, paywall, `/assinatura` dev e mensagens stripe sem chave, painel editorial, `/conta/seguranca`, `/status`) e Lighthouse re-rodado. Sem migration; Neon e push intocados.

Ambiente de validação: servidor/build sempre com `DATABASE_URL` e `UPSTASH_*` limpos quando o alvo for o Postgres local (`$env:X=''` bloqueia `.env`; `Remove-Item`/`$null` carrega `.env`). Integração só com Postgres local (`postgres-dev`, porta 5433); ao final rodar seed local se necessário. Para o simulador Stripe, subir servidor local com banco local e `STRIPE_WEBHOOK_SECRET` de teste definido no processo (não gravar em arquivo rastreado).

## 13. Riscos e mitigação

| Risco                                                                                                             | Mitigação                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stripe sem credenciais reais: detalhe de API/payload pode divergir na primeira execução real                      | Contrato mapeado pela documentação oficial (header `stripe-signature`, Checkout Session `mode=subscription`, metadata em `subscription_data`), `fetch` injetável e fixtures nos testes; resolução do webhook tolera variações de local de metadata/período com fallback via `GET /v1/subscriptions`; checklist documenta validação com Stripe CLI/sandbox quando as chaves chegarem. |
| Renovação/expiração errada, revogação desfeita ou ordem de eventos (cancelamento/reembolso antes do 1º pagamento) | Upsert com `GREATEST`, `revoked_at` pegajoso, tombstone no revoke (`revokeWithTombstone`), `expires_at` determinístico por evento, reembolso parcial ignorado e total revoga; testes de replay/extensão/cancelamento/revogação/ordem invertida.                                                                                                                                      |
| Assinante ativo gerar cobrança duplicada (duplo clique/duas abas)                                                 | 409 para quem já tem entitlement ativa + `Idempotency-Key` determinístico por usuário/plano/dia UTC na Stripe + botão desabilitado no envio; corrida residual documentada.                                                                                                                                                                                                           |
| Reembolso total revoga acesso mas subscription segue ativa na Stripe (cobrança futura sem acesso)                 | Revogar é pegajoso de propósito; operador cancela a subscription no painel Stripe no mesmo fluxo de reembolso (runbook no ADR-6); subscription nova gera `provider_ref` novo e entitlement nova.                                                                                                                                                                                     |
| Push duplicado em retry (at-least-once)                                                                           | Trade-off documentado em ADR; falha por inscrição não derruba o job; lotes/concorrência limitados; remoção de 404/410 mantida.                                                                                                                                                                                                                                                       |
| Rate limit fail-closed causar 503 em pico de indisponibilidade do Upstash                                         | Falha fechada só em rotas sensíveis e somente com limitador configurado; rotas gerais seguem fail-open com log; timeout curto existente (4 s) e cache de cliente.                                                                                                                                                                                                                    |
| Remoção de JS/CSP quebrar editor, Markdown, gráficos ou hidratação                                                | Medição por build/Lighthouse antes/depois; Playwright/console nas rotas afetadas; mudanças isoladas e reversíveis; fallback documentado para CSP.                                                                                                                                                                                                                                    |
| Meta ≥90 mobile não atingida                                                                                      | Intervenções nas causas medidas (LCP do banner, Turnstile, bundle) e re-medição; se restar gap, registrar número e causas medidas sem inflar, mantendo desktop ≥90.                                                                                                                                                                                                                  |
| Refactor de `content.js` regredir fluxo editorial                                                                 | Refactor preservando comportamento, sem mudar SQL/regras; suíte unit/integração editorial existente como rede; testes novos de constantes/ranking.                                                                                                                                                                                                                                   |
| `.env` local com segredo legado Turnstile em variável pública                                                     | Remover a linha `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SECRET_KEY` do `.env` local sem exibir valor; código só lê `TURNSTILE_SECRET_KEY`; `.env` fora do git.                                                                                                                                                                                                                             |
| Suíte de integração zera o banco local / risco de Neon                                                            | Rodar apenas com envs locais e `DATABASE_URL` limpa; nunca `migration:run`; seed local ao final; nenhum comando remoto.                                                                                                                                                                                                                                                              |
| `typescript` adicionado como devDependency                                                                        | Escopo restrito (`include` pequeno, `noEmit`); não afeta build de produção nem runtime; script próprio.                                                                                                                                                                                                                                                                              |

## 14. Deixado para o builder

- Nomes exatos de funções/arquivos auxiliares, divisão interna dos testes e textos de mensagem (seguir o padrão do projeto/`errors`).
- Formato final do payload simulado do Stripe (respeitando os locais de metadata suportados) e detalhes do `--help` do simulador.
- Estratégia concreta do pool de concorrência do push (sem dependência nova) e tamanho de lote/concorrência padrão.
- Identificação exata dos chunks/imports pesados no build para o corte de JS, e escolha entre `next/dynamic`, import direto ou `optimizePackageImports` conforme o culpado real.
- Detalhes do `tsconfig.json` (`include`, libs, tipos) necessários para `tsc --noEmit` passar escopado ao contrato/rota/painel.
- Ajuste do script `lighthouse`/markdown para registrar os números pós-P3 sem perder o baseline anterior.
- Organização dos comentários de `.env.example` e da seção de checklist de produção.
- Se algum item medido se mostrar inalcançável sem mudança estrutural maior (ex.: CSP hash ou meta mobile), trazer a evidência antes de expandir escopo.
