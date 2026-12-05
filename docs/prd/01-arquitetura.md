# 01 — Arquitetura

> **Papel:** documento transversal — vale para as 5 fases. Define o mapa do sistema, o schema alvo, as decisões técnicas (ADRs) e as dependências por fase.
> **Fonte:** `../relatorio-final-portal-noticias.md` §3.5, §3.6, §4, §7.3, §7.4, §8
> **Data:** 2026-12-05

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

| Camada                | Tecnologia                                                             | Onde                                         |
| --------------------- | ---------------------------------------------------------------------- | -------------------------------------------- |
| Front e API           | Next.js **15.3.2**, React **18.3.1**, SWR                              | `pages/`                                     |
| Banco                 | PostgreSQL 18 (Neon em dev), migrations com `node-pg-migrate`          | `infra/migrations/`                          |
| Regras de negócio     | —                                                                      | `models/`                                    |
| Queries               | SQL declarativo (ranking)                                              | `queries/rankingQueries.js`                  |
| Validação e segurança | Joi, bcryptjs, next-connect, `@upstash/ratelimit`                      | `models/validator.js`, `infra/rate-limit.js` |
| E-mail                | react-email, Resend, Nodemailer                                        | `infra/email.js`                             |
| Imagens sociais       | satori + resvg-js                                                      | `models/thumbnail.js`                        |
| Qualidade             | **Vitest 3.1.3**, ESLint, Prettier, Husky, commitlint                  | `vitest.config.mjs`                          |
| Pacotes internos      | monorepo `@tabnews/ui`, `forms`, `helpers`, `hooks`, `infra`, `config` | —                                            |
| Ambiente local        | Node **20** (`engines` + `.nvmrc: lts/iron`), Docker Compose           | `infra/docker-compose.development.yml`       |

**Ausências que o portal vai precisar:** fila de jobs, motor de busca dedicado, armazenamento de mídia (ver ADR-3 — deliberadamente ausente nesta rodada).

---

## 2. Superfície da API

28 rotas em `pages/api/v1`. Todas sob `/api/v1`.

| Grupo           | Endpoints                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Conteúdo        | `contents`, `contents/[username]`, `contents/[username]/[slug]`, `.../children`, `.../parent`, `.../root`, `.../tabcoins`, `.../thumbnail` |
| Usuários        | `users`, `users/[username]`, `user`                                                                                                        |
| Sessão / conta  | `sessions`, `activation`, `email-confirmation`, `recovery`                                                                                 |
| Moderação       | `events/firewall/[id]`, `moderations/review_firewall/[id]`                                                                                 |
| Observabilidade | `status`, `status/votes`, `migrations`                                                                                                     |
| Analítica       | `analytics/root-content-published`, `analytics/child-content-published`, `analytics/users-created`                                         |
| Monetização     | `sponsored-beta`                                                                                                                           |
| Distribuição    | `contents/rss`                                                                                                                             |

**Endpoints novos por fase** (reconstruído dos TRDs 03–07; rotas novas seguem o padrão `.../index.public.js` — ver §6):

| Fase | Endpoint                                                                                                       |
| ---- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0A   | `POST /api/v1/users/me/totp/enable`, `POST /api/v1/users/me/totp/verify`, `POST /api/v1/users/me/totp/disable` |
| 0B   | `POST                                                                                                          | GET /api/v1/contents/[username]/[slug]/corrections`· páginas`/editoria/[slug]`, `/tag/[slug]`, institucionais, `/sitemap.xml` |
| 1    | `GET /api/v1/search` · `PATCH /api/v1/users/[username]/roles` · `GET                                           | PUT /api/v1/home-slots`·`POST                                                                                                 | GET /api/v1/contents/[username]/[slug]/live`·`POST | DELETE /api/v1/subscriptions`·`POST | PATCH | DELETE /api/v1/push/subscriptions`·`POST /api/v1/push/send`·`GET /api/v1/jobs/publish-scheduled`·`GET /api/v1/jobs/newsletter-daily`· páginas`/painel`, `/busca` |
| 2    | `GET /api/v1/feed` · `POST                                                                                     | DELETE /api/v1/follows`·`POST /api/v1/billing/checkout`·`POST /api/v1/billing/webhook`·`GET /api/v1/analytics/editorial`      |
| 3    | nenhum HTTP novo — rotas cron da Fase 1 migram para jobs `pg-boss`                                             |

**Limites de rate limit** (`infra/rate-limit.js:64-99`, ativos só com `rateLimitPaths` configurado — ver `03-fase-0A-divida.md` item 1):

| Rota                                          | Limite                  | Janela |
| --------------------------------------------- | ----------------------- | ------ | ------ |
| `general` (qualquer rota em `rateLimitPaths`) | 1000                    | 5 min  |
| `POST /api/v1/contents`                       | 50                      | 30 min |
| `POST /api/v1/sessions`                       | 50                      | 30 min |
| `DELETE /api/v1/sessions`                     | 50                      | 30 min |
| `POST /api/v1/users`                          | 50                      | 30 min |
| `POST                                         | PATCH /api/v1/recovery` | 50     | 30 min |
| `PATCH /api/v1/activation`                    | 50                      | 30 min |

---

## 3. Schema alvo

Derivado do relatório §8, **corrigido** pela decisão de usar URL externa para imagem (ver ADR-3).

### 3.1 `contents` — colunas novas

| Coluna               | Tipo                           | Fase | Nota                                                                               |
| -------------------- | ------------------------------ | ---- | ---------------------------------------------------------------------------------- | --- | ----------------- |
| `section_id`         | `UUID REFERENCES sections(id)` | 0B   | editoria                                                                           |
| `kind`               | `TEXT` (check)                 | 0B   | gênero editorial: `news`, `analysis`, `opinion`, `tutorial`                        |
| `hero_image_url`     | `TEXT`                         | 0B   | **URL externa `http`/`https`.** Não é FK — não existe tabela de mídia nesta rodada |
| `hero_image_alt`     | `TEXT`                         | 0B   | obrigatório para a11y                                                              |
| `caption`            | `TEXT`                         | 0B   | legenda da imagem                                                                  |
| `credit`             | `TEXT`                         | 0B   | crédito fotográfico                                                                |
| `subtitle`           | `TEXT`                         | 0B   | linha fina                                                                         |
| `summary`            | `TEXT`                         | 0B   | resumo para listagem                                                               |
| `is_breaking`        | `BOOLEAN DEFAULT false`        | 1    | plantão                                                                            |
| `editorial_priority` | `INTEGER DEFAULT 0`            | 1    | ordenação manual na capa                                                           |
| `scheduled_at`       | `TIMESTAMPTZ`                  | 1    | agendamento                                                                        |
| `search_tsv`         | `tsvector` (gerada)            | 1    | busca — `to_tsvector('portuguese', title                                           |     | body)`; ver ADR-5 |
| `variant`            | `TEXT`                         | 2    | teste A/B de título                                                                |

**`status` ganha valores** (Fase 1). Padrão já mudou duas vezes — referência: `infra/migrations/1654104499933`, `infra/migrations/1713103898124`.

```
draft | in_review | scheduled | published | corrected | deleted | firewall
```

**`type` ganha `'news'`** (Fase 0B). Enum atual em `infra/migrations/1720619007506_alter-table-contents-add-type.js:2` = `content | pitch | ad`.

### 3.2 Tabelas novas

| Tabela               | Fase | Campos principais                                                 |
| -------------------- | ---- | ----------------------------------------------------------------- |
| `sections`           | 0B   | `slug`, `name`, `position`, `parent_id` (subeditorias)            |
| `tags`               | 0B   | `slug`, `name`                                                    |
| `content_tags`       | 0B   | `content_id`, `tag_id`                                            |
| `corrections`        | 0B   | `content_id`, `text`, `owner_id`, `created_at`                    |
| `user_totp_secrets`  | 0A   | `user_id`, `secret`, `enabled_at`                                 |
| `roles`              | 1    | `user_id`, `role` (`reporter`\|`editor`\|`chief_editor`\|`admin`) |
| `home_slots`         | 1    | `slot_key`, `content_id`, `position`, `expires_at`                |
| `live_posts`         | 1    | `content_id`, `body`, `created_at`                                |
| `subscriptions`      | 1    | `email`, `opt_in_at`, `frequency`                                 |
| `push_subscriptions` | 1    | `user_id`, `endpoint`, `p256dh`, `auth`, `user_agent`             |
| `revisions`          | 1    | `content_id`, `body_snapshot`, `editor_id`, `created_at`          |
| `follows`            | 2    | `user_id`, `target_type` (`section`\|`user`), `target_id`         |
| `entitlements`       | 2    | `user_id`, `plan`, `expires_at`                                   |
| `source_feeds`       | 3    | `url`, `license`, `enabled`                                       |
| `ingested_items`     | 3    | `source_feed_id`, `hash` (dedupe), `external_id`, `ingested_at`   |

### 3.3 Fora do escopo nesta rodada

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

**Justificativa técnica:** o sanitizer do viewer já exige `http`/`https` no `src` (`node_modules/hast-util-sanitize/lib/schema.js:17`) — URL externa passa sem trava nova. O editor ByteMD (`node_modules/@tabnews/ui/dist/Markdown/Markdown.js:23-33`) também não tem plugin de upload, então nada quebra por omissão.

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

## 5. Dependências novas por fase

Escrito a partir das descrições das tarefas do plano. A Task 10 reconcilia com o que os TRDs realmente declaram.

| Fase | Pacote / recurso                                      | Para quê                                                         | Já existe?                                                                      |
| ---- | ----------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 0A   | `otpauth`                                             | TOTP de 2FA                                                      | não                                                                             |
| 0A   | Upstash Redis (serviço, plano grátis) + `RATE_LIMITS` | rate limit ativo (sem `rateLimitPaths`, nenhuma rota é limitada) | `@upstash/ratelimit` está em `infra/rate-limit.js:17`, falta a chave e a config |
| 0A   | Cloudflare Turnstile (conta)                          | captcha real                                                     | chave de teste em `.env:11` (`NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY`)       |
| 0B   | —                                                     | nenhuma dependência npm nova                                     | —                                                                               |
| 1    | `web-push`                                            | VAPID + push                                                     | não                                                                             |
| 1    | `pg_trgm` (extensão Postgres)                         | busca fuzzy                                                      | não                                                                             |
| 1    | Resend + `@react-email/components`                    | newsletter                                                       | **sim**, já em dependências                                                     |
| 2    | gateway de pagamento (Pix/cartão)                     | paywall                                                          | **não especificado no relatório** — a definir na Fase 2                         |
| 3    | `pg-boss`                                             | fila de jobs                                                     | não                                                                             |
| 3    | `axe-core` (devDependency)                            | auditoria de a11y em CI                                          | não                                                                             |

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
