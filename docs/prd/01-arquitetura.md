# 01 — Arquitetura

> **Papel:** documento transversal — vale para as 5 fases. Define o mapa do sistema, o schema vigente, as decisões técnicas (ADRs) e as dependências por fase.
> **Fonte:** `../relatorio-final-portal-noticias.md` §3.5, §3.6, §4, §7.3, §7.4, §8
> **Data:** 2026-12-05 · §3/§5 reconciliados com o schema real e ADRs 6–10 adicionados em 2026-12-18 (P3, Bloco 3)

---

## 1. Visão atual

```
Navegador ──► Next.js 15.3.2 (React 18.3.1 + SWR)
                 │  pages/interface/  (telas)     pages/api/v1/*  (API pública)
                 ▼
           models/  (regras de negócio) ──► queries/ ──► PostgreSQL 18
                 │                                     (migrations: node-pg-migrate)
                 ├─► e-mail transacional (react-email + Resend / Nodemailer)
                 ├─► imagens OG dinâmicas (satori + resvg)
                 ├─► RSS (feed)
                 └─► analytics (Umami)
```

| Camada                | Tecnologia                                                                                                                                                        | Onde                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Front e API           | Next.js **15.3.2**, React **18.3.1**, SWR                                                                                                                         | `pages/`                                     |
| Banco                 | PostgreSQL 18 (Neon em dev), migrations com `node-pg-migrate`                                                                                                     | `infra/migrations/`                          |
| Regras de negócio     | —                                                                                                                                                                 | `models/`                                    |
| Queries               | SQL declarativo (ranking)                                                                                                                                         | `queries/rankingQueries.js`                  |
| Validação e segurança | Joi, bcryptjs, next-connect, `@upstash/ratelimit`                                                                                                                 | `models/validator.js`, `infra/rate-limit.js` |
| E-mail                | react-email, Resend, Nodemailer                                                                                                                                   | `infra/email.js`                             |
| Imagens sociais       | satori + resvg-js                                                                                                                                                 | `models/thumbnail.js`                        |
| Qualidade             | **Vitest 3.1.3**, ESLint, Prettier, Husky, commitlint                                                                                                             | `vitest.config.mjs`                          |
| Pacotes internos      | `@tabnews/forms`, `@tabnews/helpers`, `@tabnews/infra`, `@tabnews/config`; MarcoUI local (Tailwind v4 + shadcn/Radix), sem `@tabnews/ui`/Primer/styled-components | -                                            |
| Ambiente local        | Node **20** (`engines` + `.nvmrc: lts/iron`), Docker Compose                                                                                                      | `infra/docker-compose.development.yml`       |

**Ausências que o portal vai precisar:** fila de jobs, motor de busca dedicado, armazenamento de mídia (ver ADR-3 — deliberadamente ausente nesta rodada).

---

## 2. Superfície da API

**58 arquivos `.public.js` em `pages/api/v1`:** 56 rotas (`index.public.js`) + 2 respostas internas de rate limit (`_responses/rate-limit-reached*.public.js`). Todas sob `/api/v1`.

| Grupo           | Endpoints                                                                                                                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conteúdo        | `contents`, `contents/[username]`, `contents/[username]/[slug]`, `.../children`, `.../corrections`, `.../full`, `.../live`, `.../parent`, `.../revisions`, `.../root`, `.../tabcoins`, `.../tags`, `.../thumbnail`, `contents/rss` |
| Usuários        | `users`, `users/[username]`, `users/[username]/roles`, `user`, `users/me/totp`, `users/me/totp/setup`, `users/me/totp/enable`, `users/me/totp/verify`, `users/me/totp/disable`                                                     |
| Sessão / conta  | `sessions`, `activation`, `email-confirmation`, `recovery`                                                                                                                                                                         |
| Editorial       | `editorial/contents`, `search`, `feed`, `follows`, `home-slots`, `sections`, `sections/[id]`, `tags`, `subscriptions`, `sponsored-beta`                                                                                            |
| Moderação       | `events/firewall/[id]`, `moderations/review_firewall/[id]`                                                                                                                                                                         |
| Observabilidade | `status`, `status/votes`, `migrations`, `configuration`, `robots`, `sitemap`                                                                                                                                                       |
| Analítica       | `analytics/root-content-published`, `analytics/child-content-published`, `analytics/users-created`, `analytics/editorial`                                                                                                          |
| Billing         | `billing/checkout`, `billing/entitlements`, `billing/webhook`                                                                                                                                                                      |
| Distribuição    | `push/subscriptions`, `push/send`, `jobs/publish-scheduled`, `jobs/newsletter-daily`                                                                                                                                               |

**Endpoints novos por fase** (reconstruído dos TRDs 03–07; rotas novas seguem o padrão `.../index.public.js` — ver §6):

| Fase | Endpoint                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0A   | `POST /api/v1/users/me/totp/setup`, `GET /api/v1/users/me/totp`, `POST /api/v1/users/me/totp/enable`, `POST /api/v1/users/me/totp/verify`, `POST /api/v1/users/me/totp/disable`                                                                                                                                                                                                                                                  |
| 0B   | `GET \| POST /api/v1/contents/[username]/[slug]/corrections` · páginas `/editoria/[slug]`, `/tag/[slug]`, institucionais, `/sitemap.xml`                                                                                                                                                                                                                                                                                         |
| 1    | `GET /api/v1/search` · `PATCH /api/v1/users/[username]/roles` · `GET \| PUT \| DELETE /api/v1/home-slots` · `GET \| POST /api/v1/contents/[username]/[slug]/live` · `POST \| PATCH \| DELETE /api/v1/subscriptions` · `POST \| PATCH \| DELETE /api/v1/push/subscriptions` · `POST /api/v1/push/send` · `GET \| POST /api/v1/jobs/publish-scheduled` · `GET \| POST /api/v1/jobs/newsletter-daily` · páginas `/painel`, `/busca` |
| 2    | `GET /api/v1/feed` · `POST \| DELETE /api/v1/follows` · `POST /api/v1/billing/checkout` · `GET /api/v1/billing/entitlements` · `POST /api/v1/billing/webhook` · `GET /api/v1/analytics/editorial`                                                                                                                                                                                                                                |
| 3    | nenhum HTTP novo — rotas cron da Fase 1 migram para jobs `pg-boss`                                                                                                                                                                                                                                                                                                                                                               |

**Limites de rate limit** (`infra/rate-limit.js:117-155` em `defaultLimits`; as 7 rotas sensíveis com fail-closed estão em `SENSITIVE_ROUTES`, `infra/rate-limit.js:10-18`; ativos só com `rateLimitPaths` configurado — ver `03-fase-0A-divida.md` item 1):

| Rota                                          | Limite | Janela |
| --------------------------------------------- | ------ | ------ |
| `general` (qualquer rota em `rateLimitPaths`) | 1000   | 5 min  |
| `POST /api/v1/contents`                       | 50     | 30 min |
| `POST /api/v1/sessions`                       | 50     | 30 min |
| `DELETE /api/v1/sessions`                     | 50     | 30 min |
| `POST /api/v1/users`                          | 50     | 30 min |
| `PATCH /api/v1/activation`                    | 50     | 30 min |
| `POST /api/v1/recovery`                       | 50     | 30 min |
| `PATCH /api/v1/recovery`                      | 50     | 30 min |

---

## 3. Schema vigente

> **Reconciliado em 2026-12-18 (P3)** com o Postgres local `postgres-dev` (28 tabelas,
> 67 constraints via `information_schema`/`pg_constraint`) e com as migrations aplicadas em
> `infra/migrations/` (até `1766000000015_add_totp_recovery_codes.js`). O que antes era
> "alvo" das fases 0A–3 agora é real; o que segue futuro está marcado. A fonte de verdade
> são as migrations — conferência re-executável com `docker exec postgres-dev psql -U postgres -d postgres_dev`.
> A 28ª tabela, `pgmigrations`, é bookkeeping do `node-pg-migrate` e fica fora do schema de aplicação.

### 3.1 Tabelas legadas (pré-fases)

Base herdada do fork TabNews, sem mudança estrutural nas fases 0A–3:

| Tabela                                                   | Migração de origem                                                                       | Nota                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `users`                                                  | `1632278997051` (+ `1662663951003`, `1688768453152`, `1693859094620`)                    | `features TEXT[]` carrega permissões                   |
| `activate_account_tokens`                                | `1643395493467` (+ `1742688128056` coluna `email`)                                       |                                                        |
| `sessions`                                               | `1643506329419`                                                                          |                                                        |
| `contents` (base)                                        | `1649621949432` (+ `1654104499933` `deleted_at`, `1684412419408` `path`)                 | colunas editoriais na §3.2                             |
| `reset_password_tokens`                                  | `1653426303599`                                                                          |                                                        |
| `events`                                                 | `1654703651489`                                                                          | firewall (ADR de moderação)                            |
| `email_confirmation_tokens`                              | `1662569439391`                                                                          |                                                        |
| `content_tabcoin_operations` / `user_tabcoin_operations` | `1711833444337` (`balance_operations` de `1655868441752` foi dropada em `1712744727715`) | TabCoins de conteúdo/usuário                           |
| `user_tabcash_operations`                                | `1711833444337`                                                                          | TabCash de usuário (monetização — `models/balance.js`) |
| `ad_tabcash_operations`                                  | `1721243449839` (enums `ad_balance_type_enum`, `originator_type_enum`)                   | anúncios                                               |

### 3.2 `contents` — colunas editoriais (vigentes)

| Coluna               | Tipo                                    | Migração        | Nota                                                                                                              |
| -------------------- | --------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------- |
| `section_id`         | `UUID REFERENCES sections(id) SET NULL` | `1765000000000` | editoria                                                                                                          |
| `kind`               | `TEXT` (check)                          | `1765000000001` | gênero: `news`, `analysis`, `opinion`, `tutorial`                                                                 |
| `hero_image_url`     | `TEXT`                                  | `1765000000002` | **URL externa `http`/`https`.** Não é FK — não existe tabela de mídia (ver ADR-3)                                 |
| `hero_image_alt`     | `TEXT`                                  | `1765000000002` | obrigatório quando há capa (check `contents_hero_image_alt_required`)                                             |
| `caption`            | `TEXT`                                  | `1765000000002` | legenda da imagem                                                                                                 |
| `credit`             | `TEXT`                                  | `1765000000002` | crédito fotográfico                                                                                               |
| `subtitle`           | `TEXT`                                  | `1765000000002` | linha fina                                                                                                        |
| `summary`            | `TEXT`                                  | `1765000000002` | resumo para listagem                                                                                              |
| `scheduled_at`       | `TIMESTAMPTZ`                           | `1766000000001` | agendamento (índice parcial `contents_scheduled_at_idx`)                                                          |
| `editorial_priority` | `INTEGER DEFAULT 0`                     | `1766000000002` | ordenação manual na capa                                                                                          |
| `is_breaking`        | `BOOLEAN NOT NULL DEFAULT false`        | `1766000000003` | plantão (índice parcial em publicado)                                                                             |
| `search_tsv`         | `tsvector` gerada                       | `1766000000007` | `to_tsvector('portuguese', coalesce(title,'') \|\| ' ' \|\| coalesce(body,''))` + `pg_trgm`/`unaccent`; ver ADR-5 |
| `embed_url`          | `TEXT`                                  | `1766000000010` | vídeo/podcast externo (sem hospedagem de mídia)                                                                   |
| `variant`            | `TEXT`                                  | `1766000000010` | título alternativo do teste A/B (`AB_TITLE_PERCENT`)                                                              |
| `is_live`            | `BOOLEAN NOT NULL DEFAULT false`        | `1766000000013` | live blog (P2.2)                                                                                                  |

**`status`** — check vigente com os 7 valores, recriado em `1766000000001`:

```
draft | in_review | scheduled | published | corrected | deleted | firewall
```

Histórico do check: `1654104499933` (`draft|published|deleted`), `1713103898124` (+`firewall`), `1766000000001` (7 valores, com `in_review`/`scheduled`/`corrected`).

**`type`** — enum `content_types_enum` = `content | pitch | ad` (`1720619007506`) com `'news'` adicionado em `1765000000001` (ver ADR-2).

### 3.3 Tabelas das fases 0A–3 (vigentes)

| Tabela                     | Migração        | Campos principais / constraints                                                                                                                                                                  |
| -------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sections`                 | `1765000000000` | `slug` unique, `name`, `position`, `parent_id` (subeditorias)                                                                                                                                    |
| `tags`                     | `1765000000000` | `slug` unique, `name`                                                                                                                                                                            |
| `content_tags`             | `1765000000000` | PK `(content_id, tag_id)`, FKs `ON DELETE CASCADE`                                                                                                                                               |
| `corrections`              | `1765000000003` | `content_id` cascade, `owner_id`, `text`, `created_at`                                                                                                                                           |
| `user_totp_secrets`        | `1764892800000` | PK `user_id`, `secret`, `enabled_at`; + `failed_attempts`/`last_failed_at` em `1766000000014`                                                                                                    |
| `roles`                    | `1766000000000` | PK `(user_id, role)`; check `reporter\|editor\|chief_editor\|admin` (seed de admin por `ban:user`)                                                                                               |
| `revisions`                | `1766000000001` | `content_id` cascade, `body_snapshot`, `editor_id`, `created_at`                                                                                                                                 |
| `home_slots`               | `1766000000002` | `slot_key` unique, `content_id` cascade, `position`, `expires_at`                                                                                                                                |
| `live_posts`               | `1766000000004` | `content_id` cascade, `body`, `created_at`                                                                                                                                                       |
| `subscriptions`            | `1766000000005` | `email` unique, `opt_in_at`, `frequency` check `daily\|weekly`, opt-in duplo (`confirmation_token`, `confirmed_at`)                                                                              |
| `push_subscriptions`       | `1766000000006` | `user_id` cascade, `endpoint` unique, `p256dh`, `auth`, `user_agent`                                                                                                                             |
| `follows`                  | `1766000000008` | `target_type` check `section\|user`, `target_id` (sem FK polimórfica), unique `(user_id, target_type, target_id)`                                                                                |
| `entitlements`             | `1766000000009` | `user_id` cascade, `plan` check `monthly\|annual`, `provider`, `provider_ref`, `started_at`, `expires_at`, `revoked_at`; unique `(provider, provider_ref)` (idempotência de webhook — ver ADR-6) |
| `source_feeds`             | `1766000000011` | `url` unique, `license`, `enabled`, `last_fetched_at`                                                                                                                                            |
| `ingested_items`           | `1766000000011` | `source_feed_id` cascade, `hash` (dedupe sha256), `external_id`, `title`, `url` (atribuição), unique `(source_feed_id, hash)`                                                                    |
| `user_totp_recovery_codes` | `1766000000015` | `user_id` cascade, `code_hash` (HMAC-SHA256, nunca em claro), `used_at`                                                                                                                          |

### 3.4 Índices de leitura (PERF-001)

`1766000000012` cria `contents_published_roots_idx` (parcial: raízes publicadas por `published_at DESC` — ranking/feed/recentes/RSS) e `contents_owner_status_idx` (perfil/contagens). Índices parciais e GIN anteriores: `contents_scheduled_at_idx` (`1766000000001`), `contents_is_breaking_idx` (`1766000000003`), `contents_search_idx` + `contents_title_trgm_idx` (`1766000000007`). Follows/entitlements/live_posts/subscriptions/push_subscriptions recebem índice nas próprias migrations de criação.

### 3.5 Fora do escopo nesta rodada

**`media_assets`** — registrada como **futuro**. Não é criada. A capa usa `hero_image_url` (texto) em vez de FK. Ver ADR-3.

---

## 4. Decisões técnicas (ADRs)

### ADR-1 — Manter o ranking algorítmico E adicionar pauta fixa

**Contexto:** o ranking por TabCoins (`queries/rankingQueries.js:49-55`, `score = 3 × tabcoins + comentaristas_unicos`) é ótimo para comunidade e péssimo para manchete. Um portal precisa de pauta fixa.

**Decisão:** manter `rankingQueries.js` para a aba "em alta" **e** adicionar `editorial_priority` + `home_slots` para a capa. Não substituir um pelo outro.

**Consequência:** dois caminhos de ordenação coexistem. A home builder consome `home_slots`; a lista "em alta" continua no SQL atual.

---

### ADR-2 — Separar notícia da redação do conteúdo da comunidade

**Contexto:** o enum `content_types_enum` (`content|pitch|ad`) e o sistema TabCoins assumem que tudo publicado é disputa de reputação. 40 matérias/dia de redação fariam o feed dos autores sumirem.

**Decisão:** adicionar `'news'` ao enum e criar a coluna `kind`. Conteúdo com `type='news'` segue fluxo editorial **sem** crédito inicial de TabCoin ao autor; o fluxo comunitário permanece intacto.

**Consequência:** `models/content.js` ganha ramificação por `type`. Migration de valor no enum é de 3 linhas (`ALTER TYPE ... ADD VALUE`).

---

### ADR-3 — Imagem de capa por URL externa, sem upload

**Contexto:** o relatório original previa upload com CDN e URL assinada. **Decisão explícita do produto: não implementar upload.**

**Decisão:** a capa é um campo `hero_image_url TEXT` validado como `http`/`https`. Sem endpoint de upload, sem bucket, sem tabela de mídia.

**Justificativa técnica:** o sanitizer do viewer já exige `http`/`https` no `src` (`node_modules/hast-util-sanitize/lib/schema.js:17`) — URL externa passa sem trava nova. O editor Markdown local (wrapper `pages/interface/components/Markdown/index.js` sobre `@bytemd/react`) também não tem plugin de upload, então nada quebra por omissão.

**Consequência:** dependência de hotlink externo (imagem pode sumir ou mudar). Mitigação futura: proxy via `/_next/image` com cache. **`media_assets` fica registrado como futuro**, não como pendência.

---

### ADR-4 — Sem fila de jobs até a Fase 3; quando chegar, `pg-boss`

**Contexto:** nenhuma fila está instalada hoje. A Fase 1 precisa de publicação agendada; a Fase 3 precisa de newsletter, push e ingestão.

**Decisão:** na Fase 1, publicação agendada resolve com um `SELECT ... WHERE scheduled_at <= now()` no boot do servidor ou em rota de cron — sem fila. Na Fase 3, adotar **`pg-boss`**, que usa o próprio PostgreSQL já presente.

**Alternativa rejeitada:** BullMQ exigiria Redis — infra nova para um problema que o Postgres resolve.

**Consequência:** até a Fase 3, jobs dependem de processo vivo. Aceitável em dev e em escala inicial.

---

### ADR-5 — Busca `tsvector` + `pg_trgm` antes de Meilisearch

**Contexto:** a busca hoje é Google CSE apontando para o site errado (variáveis `NEXT_PUBLIC_SEARCH_ID`/`NEXT_PUBLIC_SEARCH_URL` em `.env:9-10`, `pages/interface/components/SearchBox/index.js:6`).

**Decisão:** Fase 1 resolve com `CREATE EXTENSION pg_trgm` + índice `tsvector` sobre `title` + `body` e endpoint `GET /api/v1/search`. Meilisearch/OpenSearch só se o volume exigir.

**Consequência:** um service a menos para operar. Reavaliar quando `contents` passar de ~100k linhas publicadas.

---

### ADR-6 — Billing via Stripe sem SDK, entitlement só no webhook

**Contexto:** o billing só aceita `provider: 'dev'` (`models/billing.js`), que concede a entitlement na hora; em produção o checkout `dev` responde 503 (`SEC-003`) e não existe gateway real (`MISS-014`). Decisão do Jonathas: **Stripe**, validado localmente com webhook assinado simulado; as credenciais de conexão entram depois. Nenhuma dependência nova é desejada em runtime.

**Decisão:**

- **Stripe via REST/fetch + `node:crypto`** — sem SDK. `infra/stripe.js` expõe `createCheckoutSession`, `retrieveSubscription`, `retrieveInvoice` e `verifyWebhookSignature`, com `fetch` injetável para teste e `STRIPE_API_BASE_URL` **ignorado em produção** (existe só para simulação local).
- **Checkout Session `mode=subscription`** com metadata em `subscription_data` (`user_id`, `plan`) e `client_reference_id`; **`Idempotency-Key` determinística** `checkout:{user_id}:{plan}:{YYYY-MM-DD em UTC}` colapsa duplo clique/duas abas (expira em 24 h na Stripe); UI desabilita o botão durante o envio.
- **Webhook** (`/api/v1/billing/webhook`, corpo cru) despacha por header `stripe-signature`: `HMAC-SHA256(secret, "{t}.{rawBody}")` comparado em tempo constante (`timingSafeEqual`), tolerância de **300 s**, múltiplos `v1` aceitos, `v0` ignorado; assinatura inválida/fora da tolerância → 401.
- **Entitlement nasce só no webhook `invoice.paid`** — nunca na rota de checkout nem em `checkout.session.completed` sem pagamento confirmado. `expires_at` é determinístico por evento (fim de período presente no payload; na ausência, `event.created + PLAN_DURATION_DAYS[plan]`) → replay não muda nada.
- **Upsert com `GREATEST`** estende `expires_at` (`ON CONFLICT (provider, provider_ref)`); **`revoked_at` é pegajoso** — retry de evento pago não ressuscita entitlement revogada. **Tombstone** (`revokeWithTombstone`) cobre ordem invertida: `customer.subscription.deleted`/reembolso total antes do 1º `invoice.paid` cria a linha já revogada, e o pagamento atrasado não a reativa.
- **Reembolso:** **total** revoga; **parcial é 200 ignorado** (não revoga). **Runbook do operador:** reembolso total → revogar entitlement (automático via webhook) → **cancelar a subscription no painel Stripe** (revogar não cancela a cobrança futura); nova subscription gera `provider_ref` novo e entitlement nova.
- **Checkout duplicado:** usuário com entitlement ativa → **409** antes de chamar o gateway (vale para `dev` e `stripe`).
- **Eventos externos/desconhecidos → 200 `{ ignored: true }`** sem tocar no banco (sem retry storm). `invoice.paid` sem subscription (fatura avulsa), subscription 404/`canceled`/`incomplete_expired` ou metadata ausente/inválida → 200 ignorado com log; falha de rede/5xx da Stripe → 502 (Stripe retenta); metadata válida com usuário inexistente → 422.
- **`dev` bloqueado em produção** no checkout **e** no webhook (503); provider resolvido por corpo → `BILLING_PROVIDER` → `dev`, e produção sem `BILLING_PROVIDER=stripe` falha fechado.

**Consequência:** zero dependência npm de runtime; divergência de payload na primeira execução com chaves reais é mitigada por `fetch` injetável/fixtures e validação com Stripe CLI quando as credenciais chegarem. Reembolso parcial exige decisão manual do operador (não revoga — consciente). A revogação pegajosa torna o reembolso total irreversível por webhook: o caminho de volta é uma nova subscription.

---

### ADR-7 — CSP com hash fixo em `script-src`; UI local (Tailwind v4 + shadcn)

**Contexto:** a CSP estática tinha `'unsafe-inline'` em `script-src` (`ARCH-009`). As páginas pré-renderizadas via `getStaticProps` não aceitam nonce por requisição. Decisão tomada por evidência do build no Bloco 2 (Task 11, commit `a2995ef`) e mantida no redesign (Task 13).

**Decisão:** remover `'unsafe-inline'` de `script-src` e substituir pelo **hash fixo `'sha256-aXItC98jPoHCrvCqbn19Y9vy5ZqnuALMBw730a2YIBw='`** do único script inline executável do HTML pré-renderizado — o script de tema `id="theme"` (331 bytes ASCII), byte a byte idêntico nas páginas geradas (varredura de `.next/server/pages/**/*.html`; o JSON-LD é data block `application/ld+json`, não executável). `style-src` mantém `'unsafe-inline'` (estilos em runtime). Sem nonce/SSR: exigiria render dinâmico para páginas estáticas.

**UI (Task 13):** a camada visual migrou de `@tabnews/ui`/Primer/styled-components para **Tailwind v4 (CSS-first) + tokens OKLCH + componentes shadcn/Radix locais** (`pages/interface/components/ui/*`), com `globals.css` em preflight pleno (`@import "tailwindcss" source(none)`). O tema permanece no único script inline de 331 bytes (`pages/interface/theme-script.js`) aplicado no `_document` com `strategy="beforeInteractive"`; o `ThemeProvider` local só sincroniza `localStorage`/`.dark`/`colorScheme` e não depende mais de provider externo.

**Consequência:** `headers()` é resolvido em build time (`routes-manifest.json`) — mudança de CSP exige re-build (e limpeza de `route-cache` entre builds) para validar. Se o script de tema mudar, o hash passa a bloqueá-lo com erro visível no console — falha rápida e rastreável, não silenciosa. `npm run verify:inline-scripts` valida 1 script inline idêntico por página e o hash CSP.

---

### ADR-8 — Contrato tipado editorial com JSDoc + `tsc --noEmit` (sem migrar para TS)

**Contexto:** o contrato frontend↔API do conteúdo editorial não era tipado; a validação de runtime é Joi + `authorization.filterOutput`. `checkJs: true` sobre o grafo transitivo do repo produz **~930 erros** fora do escopo (medido na T4: `Content/index.js`, `errors/`, `models/*`, `infra/database.js`).

**Decisão:** `models/contracts/editorial.js` com `@typedef` (`EditorialStatus`, `ContentKind`, `EditorialContent`, `EditorialContentList`), consumido pela rota `GET /api/v1/editorial/contents` e pelo `EditorialPanel`. `tsconfig.json` escopado (`include` = contrato + rota + painel): `allowJs`, `noEmit`, `strict`, `skipLibCheck`, `module: esnext` + `moduleResolution: bundler` (alinhado ao resolver do Next), `jsx: preserve`, `types: []`. Fallback registrado: **`checkJs: false` global + `// @ts-check`** nos arquivos checados (contrato e painel). Gate via `npm run typecheck`. `typescript@5.8.3`, `@types/node` e `@types/react` como **devDependencies**. Runtime continua Joi + `filterOutput` (sem schema novo).

**Consequência:** proteção de tipo localizada (contrato/rota/painel), não do repo inteiro. **Migrar o repo para TypeScript fica fora de escopo:** o custo de migração (.ts/.tsx em ~múltiplos pacotes, CI, lint, tipos de middleware) é desproporcional ao benefício localizado; JSDoc + `tsc --noEmit` dá o contrato sem tocar runtime. `next-env.d.ts` gerado pelo build é versionado e ignorado no ESLint; os únicos casts `any` são em aritmética de `Date`, sem mudança de execução.

---

### ADR-9 — Broadcast de push via job pg-boss (rota 202, at-least-once)

**Contexto:** `POST /api/v1/push/send` enviava webpush em `for` serial dentro da request (`PERF-004`): tempo de resposta cresce com a base de inscritos, timeout e perda total do lote em crash — a request não tem retry nem resiliência.

**Decisão:** a rota valida e autoriza (`publish:content`), **enfileira** o job `push-broadcast` no pg-boss (`infra/queue.js` — fila sob demanda, já instalada desde a Fase 3) e responde **202 `{ queued: true, job_id }`**. O worker (`infra/worker.js`) processa com `pushSubscription.sendToAll` em **lotes (100) com concorrência limitada (10)**; falha individual de inscrição não derruba o job (remoção de 404/410 mantida); erro fatal (banco) rejeita → retry do pg-boss. Semântica **at-least-once**: crash no meio do job pode reenviar notificação no retry — **trade-off aceito para broadcast**, documentado aqui.

**Consequência:** duplicação possível em retry (aceita — broadcast tolera notificação repetida melhor que perda); o envio depende de worker vivo em produção (`MISS-015` — checklist de deploy); sem VAPID o job responde `skipped` sem erro.

---

### ADR-10 — Rate limit Upstash por `RATE_LIMITS`; fail-closed só nas rotas sensíveis

**Contexto:** o limitador Upstash está wired mas **inerte** sem `RATE_LIMITS` (`SEC-008`) — nenhuma rota é limitada. Ligar tudo fail-closed derrubaria rotas gerais numa indisponibilidade do Upstash.

**Decisão:** `infra/rate-limit.js` resolve o limite por `getLimit(method, path, ip)` lendo `RATE_LIMITS` (JSON com `rateLimitPaths`, merge sobre os defaults; JSON inválido → `ServiceError` tratado no middleware). **Sem limite configurado, nenhuma rota toca o Upstash** (dev/test livres). Com limitador configurado: rotas **sensíveis** (`isSensitiveRoute` — `POST`/`DELETE /api/v1/sessions`, `POST /api/v1/users`, `PATCH /api/v1/activation`, `POST`/`PATCH /api/v1/recovery`, `POST /api/v1/contents`) falham **fechadas** (503, com nomes das variáveis faltantes) em erro do Upstash; rotas **gerais** falham **abertas** (fail-open com log). Clientes `Ratelimit`/`Redis` são reutilizados por processo.

**Consequência:** produção **exige** `RATE_LIMITS` configurado para ter rate limit ativo (checklist de deploy da §5) — `SEC-008` fica código-pronto + configuração. 503 em pico de indisponibilidade do Upstash afeta só as rotas sensíveis; sem `RATE_LIMITS`, nada é limitado (risco consciente em dev/test).

---

## 5. Dependências novas por fase

Escrito a partir das descrições das tarefas do plano; **status reconciliado em 2026-12-18 (P3)** com o `package.json` real.

| Fase | Pacote / recurso                                        | Para quê                                                         | Já existe?                                                                                                                                                     |
| ---- | ------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0A   | `otpauth`                                               | TOTP de 2FA                                                      | **sim** (dependência)                                                                                                                                          |
| 0A   | Upstash Redis (serviço, plano grátis) + `RATE_LIMITS`   | rate limit ativo (sem `rateLimitPaths`, nenhuma rota é limitada) | `@upstash/ratelimit`/`@upstash/redis` instalados; **ativação depende de `RATE_LIMITS` em produção** (ADR-10)                                                   |
| 0A   | Cloudflare Turnstile (conta)                            | captcha real                                                     | código pronto (script lazy, `models/turnstile.js`); **chaves de produção pendentes** (conta externa)                                                           |
| 0B   | —                                                       | nenhuma dependência npm nova                                     | —                                                                                                                                                              |
| 1    | `web-push`                                              | VAPID + push                                                     | **sim** (dependência); envio em broadcast via pg-boss (ADR-9)                                                                                                  |
| 1    | `pg_trgm` (extensão Postgres)                           | busca fuzzy                                                      | **sim** (migration `1766000000007`, + `unaccent`)                                                                                                              |
| 1    | Resend + `@react-email/components`                      | newsletter                                                       | **sim**, já em dependências; **SMTP/`NEWSLETTER_FROM` de produção pendentes** (conta externa)                                                                  |
| 2    | gateway de pagamento                                    | paywall                                                          | **Stripe** (decisão do Jonathas) — **via REST/fetch sem SDK**, nenhuma dependência nova em runtime (ADR-6); credenciais ainda não configuradas (Bloco 1 do P3) |
| 3    | `pg-boss`                                               | fila de jobs                                                     | **sim** (10.4.2, dependência; worker `npm run worker`); **hospedagem do worker pendente** (`MISS-015`)                                                         |
| 3    | `axe-core` (devDependency)                              | auditoria de a11y em CI                                          | **sim** (devDependency)                                                                                                                                        |
| P3   | `typescript` + `@types/node` + `@types/react` (devDeps) | contrato tipado editorial (`npm run typecheck`, ADR-8)           | **sim** (devDependencies exatas; `noEmit`, escopo restrito)                                                                                                    |

### Checklist de variáveis de produção

Sem valores — só nomes. Fonte: `.env.example` (que documenta defaults/dev). Nada de segredo aqui; credenciais entram no provedor de hospedagem quando o deploy existir.

| Grupo           | Variáveis                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Banco           | `DATABASE_URL` ou `POSTGRES_*`                                                                                                                         |
| Billing         | `BILLING_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL` (`STRIPE_API_VERSION` opcional) |
| Turnstile       | `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY` (de **produção**, não a de teste) e `TURNSTILE_SECRET_KEY`                                                 |
| SMTP/Newsletter | `EMAIL_*`, `NEWSLETTER_FROM`                                                                                                                           |
| Rate limit      | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMITS` (**obrigatório** com `rateLimitPaths` — ADR-10)                                    |
| Jobs            | `CRON_SECRET`, `JOBS_TZ`, crons `*_CRON`, worker em execução (`MISS-015`)                                                                              |
| Segurança       | `TOTP_ENCRYPTION_KEY`, VAPID (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`)                                                                      |
| Observabilidade | `AXIOM_*`, `ALERT_WEBHOOK_URL` (`MISS-016`)                                                                                                            |

Observações: `STRIPE_API_BASE_URL` **não vai para produção** (ignorado em `NODE_ENV=production`, ADR-6); `BILLING_WEBHOOK_SECRET` é do webhook legado `dev` e não deve existir em produção; em produção sem `BILLING_PROVIDER=stripe` o checkout falha fechado (503).

---

## 6. Padrões do repo

| Aspecto         | Padrão                                                                                                                                                                                                                                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migrations      | `node node_modules/node-pg-migrate/bin/node-pg-migrate.mjs up --envPath ./.env -m infra/migrations/`                                                                                                                                                                                                                 |
| Rotas e páginas | **tudo termina em `.public.js`** (ou `.workaround.js`) — `next.config.js:7` fixa `pageExtensions: ['public.js', 'workaround.js']`; arquivo fora do padrão **não vira rota**. Ex.: `pages/api/v1/sessions/index.public.js` → `POST /api/v1/sessions`; página com parâmetro: `pages/cadastro/ativar/[token].public.js` |
| Teste           | `vitest` — `vitest.config.mjs`; 48 arquivos em `tests/`                                                                                                                                                                                                                                                              |
| Lint            | `npm run lint` = eslint + prettier                                                                                                                                                                                                                                                                                   |
| Commits         | convencionais (`feat:`, `fix:`, `docs:`), commitlint via Husky                                                                                                                                                                                                                                                       |
| Git neste repo  | exige `git -c safe.directory=D:/portifolios/tabnews ...` (dubious ownership)                                                                                                                                                                                                                                         |
| Env             | `.env` é **rastreado**; `.env.local` é gitignored. `APP_SECRET` vive no `.env.local`                                                                                                                                                                                                                                 |
| Variáveis novas | sempre documentar em `.env.local`, nunca em `.env`                                                                                                                                                                                                                                                                   |
| Banco           | `DATABASE_URL` (Neon) tem precedência **exceto em `NODE_ENV==='test'`** — `tests/orchestrator.js` roda `drop schema public cascade` e apagaria o Neon                                                                                                                                                                |
