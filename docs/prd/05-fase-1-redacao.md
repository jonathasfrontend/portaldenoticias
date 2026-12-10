# Fase 1 — Operação de redação

> **Papel:** transformar o fork em redação que publica — papéis, workflow, curadoria de capa, plantão, audiência direta.
> **Fonte:** `../relatorio-final-portal-noticias.md` §7 Fase 1 (8 itens) + §7.3 + §7.4
> **Janela:** 30–90 dias · **Esforço total:** 19

---

## Contexto

A Fase 0B deu o vocabulário (seções, tipo, capa); esta fase dá a **operação**: quem pode publicar, em que ordem, quem decide a capa e como a audiência volta. Dois riscos estruturais guiam o desenho:

- **§7.4 — TabCoins × manchete:** o sistema atual assume que tudo publicado é disputa de reputação. 40 matérias/dia de redação fariam o feed dos autores sumirem. Mitigação: `type='news'` (Fase 0B) segue fluxo editorial **sem** crédito inicial de TabCoin; fluxo comunitário intacto.
- **§7.3 — ranking × pauta fixa:** `queries/rankingQueries.js:49-55` continua dono de "em alta"; a capa é curada (`home_slots`). **Não substituir um pelo outro** (ADR-1 em `01-arquitetura.md`).

| #   | Item                                            | Por quê               | Esforço |
| --- | ----------------------------------------------- | --------------------- | ------- |
| 1   | Painel editorial com papéis                     | equipe real           | 3       |
| 2   | Fluxo rascunho → revisão → agendado → publicado | controle de qualidade | 3       |
| 3   | Home builder (slots)                            | curadoria editorial   | 3       |
| 4   | Plantão (breaking) e faixa                      | agilidade             | 1       |
| 5   | Cobertura ao vivo (live blog)                   | eventos/esportes      | 3       |
| 6   | Newsletter diária                               | audiência recorrente  | 2       |
| 7   | Web push                                        | retorno de leitores   | 2       |
| 8   | Busca própria (`tsvector` + `pg_trgm`)          | descoberta            | 2       |

---

## TRD

### Item 1 — Painel editorial com papéis (RBAC)

- **DDL:**

```sql
CREATE TABLE roles (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('reporter','editor','chief_editor','admin')),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role)
);
```

- **Arquivos:** migration; `models/user-features.js` — estender o array plano existente com `create:content:news`, `review:content`, `publish:content`, `manage:sections` (padrão atual de features: `ban:user`, `update:user:others` — dá pra estender sem reescrever); `pages/api/v1/users/[username]/roles/index.public.js` (PATCH, admin only); `pages/painel/index.public.js` (rota nova); `pages/interface/components/EditorialPanel/`.
- **Critérios de aceite:** repórter sem `review:content` recebe `403` em `POST .../moderations/review_firewall` e em aprovar revisão; admin concede/revoke papel e reflete no próximo request; usuário sem nenhum papel não acessa `/painel` (`redirect`).

### Item 2 — Fluxo rascunho → revisão → agendado → publicado

- **DDL:**

```sql
ALTER TABLE contents ADD COLUMN scheduled_at TIMESTAMPTZ;
-- CHECK de status passa a incluir os novos valores:
-- draft | in_review | scheduled | published | corrected | deleted | firewall
CREATE TABLE revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
  body_snapshot TEXT NOT NULL,
  editor_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

- **Arquivos:** migration — alterar CHECK é padrão conhecido (`infra/migrations/1654104499933`, `infra/migrations/1713103898124`); `revisions` grava snapshot do `body` antes de cada update (histórico do relatório §7 Fase 1); `models/content.js` — transições validadas por papel (`draft→in_review` = autor; `in_review→published|scheduled` = editor; `scheduled→published` = relógio); publicação agendada: `SELECT ... WHERE status='scheduled' AND scheduled_at <= now()` roda no boot + rota `pages/api/v1/jobs/publish-scheduled/index.public.js` (sem fila — ADR-4); `models/user_tabcoin_operations` **não** credita em `type='news'` (§7.4).
- **Critérios de aceite:** agendada publica sozinha no horário; repórter não consegue pular `in_review`; conteúdo comunitário (`type='content'`) continua creditando TabCoin normalmente; transição inválida retorna `422`; editar conteúdo publicado cria linha em `revisions` com o snapshot anterior.

### Item 3 — Home builder (slots de capa)

- **DDL:**

```sql
CREATE TABLE home_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_key TEXT NOT NULL,            -- 'hero' | 'highlight_1' ... 'highlight_5'
  content_id UUID NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (slot_key)
);
ALTER TABLE contents ADD COLUMN editorial_priority INTEGER DEFAULT 0;
```

- **Arquivos:** migration; `models/home-slot.js`; `pages/api/v1/home-slots/index.public.js` (GET público, PUT com `publish:content`); `pages/interface/components/HeroCard/` + grid de destaques já desenhados em `02-ux-ui.md` §3.1.
- **Contrato:** `GET /api/v1/home-slots` → `[{ slot_key, content: {...}, position }]` — só conteúdos `status='published'` e não expirados.
- **Critérios de aceite:** **`queries/rankingQueries.js` intocado** — aba "em alta" continua por TabCoins; editor fixa manchete e ela aparece no topo da home; slot apontando para conteúdo deletado é ignorado (não 500).

### Item 4 — Plantão (breaking)

- **DDL:** `ALTER TABLE contents ADD COLUMN is_breaking BOOLEAN DEFAULT false;`
- **Arquivos:** migration; `pages/interface/components/BreakingBar/` (novo, `role="status"` + `aria-live="polite"` — `02-ux-ui.md` §5); filtro em `GET /api/v1/home-slots` e na home.
- **Critérios de aceite:** `is_breaking=true` publicado exibe faixa no topo de todas as páginas; desligar some em <1 cache; não-`news` com flag é rejeitado.

### Item 5 — Live blog

- **DDL:**

```sql
CREATE TABLE live_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

- **Arquivos:** migration; `pages/api/v1/contents/[username]/[slug]/live/index.public.js` (POST com `review:content`, GET público); `pages/interface/components/LiveBlogFeed/` — atualização via SWR polling (60s) — SSE fica para escala (Fase 3).
- **Critérios de aceite:** entrada nova aparece sem reload em ≤60s; GET anônimo só vê entradas de conteúdo publicado; corpo passa pelo mesmo Viewer sanitizado.

### Item 6 — Newsletter diária

- **DDL:**

```sql
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  opt_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  frequency TEXT NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily','weekly')),
  unsubscribed_at TIMESTAMPTZ
);
```

- **Arquivos:** migration; `pages/api/v1/subscriptions/index.public.js` (POST público com Turnstile, DELETE com token); `pages/interface/components/NewsletterForm/`; template em `emails/daily-digest.jsx` com `@react-email/components`; job diário via rota `pages/api/v1/jobs/newsletter-daily/index.public.js` (cron externo chama — sem fila, ADR-4). **Resend + `@react-email/components` já são dependências.**
- **Critérios de aceite:** opt-in duplo (confirmação por e-mail); `unsubscribe` em 1 clique; envio só para `opt_in_at NOT NULL AND unsubscribed_at IS NULL`; log sem corpo de e-mail.

### Item 7 — Web push

- **DDL:**

```sql
CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

- **Arquivos:** migration; `public/sw.js` (service worker); `pages/api/v1/push/subscriptions/index.public.js` (POST/PATCH/DELETE autenticado); `pages/api/v1/push/send/index.public.js` (POST acionada por editor — **não é cron**); VAPID keys em `.env.local`.
- **Dependências novas:** `web-push`.
- **Critérios de aceite:** opt-in pede permissão do navegador; push chega em desktop e mobile com a chave VAPID válida; desinscrição limpa a linha; `endpoint` duplicado não cria registro novo.

### Item 8 — Busca própria

- **DDL:**

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX contents_title_trgm_idx ON contents USING gin (title gin_trgm_ops);
-- coluna gerada/tsvector:
ALTER TABLE contents ADD COLUMN search_tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('portuguese', coalesce(title,'') || ' ' || coalesce(body,''))) STORED;
CREATE INDEX contents_search_idx ON contents USING gin (search_tsv);
```

- **Arquivos:** migration; `queries/searchQueries.js` (novo); `pages/api/v1/search/index.public.js` (GET `?q=&section=&page=`) — **substitui o Google CSE** (variáveis `NEXT_PUBLIC_SEARCH_ID`/`NEXT_PUBLIC_SEARCH_URL` em `.env:9-10`, `pages/interface/components/SearchBox/index.js:6`); `pages/busca/index.public.js`; `pages/interface/components/SearchResults/`.
- **Critérios de aceite:** busca devolve resultado **local**, não do `tabnews.com.br`; `?q=juros&section=economia` filtra; termo com acento encontra variação sem acento (`pg_trgm`); resposta paginada e <300ms em 10k linhas.

---

## Plano

| #   | Tarefa                      | Esforço |
| --- | --------------------------- | ------- |
| 1   | Painel editorial com papéis | 3       |
| 2   | Fluxo de publicação         | 3       |
| 3   | Home builder                | 3       |
| 4   | Plantão                     | 1       |
| 5   | Live blog                   | 3       |
| 6   | Newsletter                  | 2       |
| 7   | Web push                    | 2       |
| 8   | Busca própria               | 2       |
|     | **Total**                   | **19**  |

Ordem: 1 → 2 → 3 (papel → workflow → capa; cada uma depende da anterior); 4 depende de 2; 5, 6, 7 independentes entre si e de 3; 8 qualquer ponto após 0A.

---

## Auditoria

| Item                                                             | Evidência                                                                                                               | Status |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------ |
| 1. RBAC + `/painel`                                              | `models/role.js:1`, `pages/interface/components/EditorialPanel/index.js`                                                | ✅     |
| 2. Workflow completo com transições validadas                    | `models/content.js:validateStatusTransition`, `findBreaking:1371`                                                       | ✅     |
| 3. Slots de capa funcionando                                     | `models/home-slot.js`, `pages/api/v1/home-slots/index.public.js`, `pages/index.public.js`                               | ✅     |
| 4. Breaking bar acessível                                        | `pages/interface/components/BreakingBar/index.js`, `pages/index.public.js:20`                                           | ✅     |
| 5. Live blog com polling                                         | `pages/interface/components/LiveBlogFeed/index.js`, `pages/api/v1/contents/[username]/[slug]/live/index.public.js`      | ✅     |
| 6. Newsletter opt-in/out                                         | `pages/newsletter/confirmar/index.public.js`, `pages/newsletter/descadastrar/index.public.js`, `models/subscription.js` | ✅     |
| 7. Push recebido                                                 | `public/sw.js`, `pages/interface/components/PushSubscribe/index.js`, `pages/api/v1/push/subscriptions/index.public.js`  | ✅     |
| 8. Busca local com acento                                        | `pages/api/v1/search/index.public.js`, `pages/busca/index.public.js`                                                    | ✅     |
| Global: notícia da redação não entra em "Relevantes" por TabCoin | `models/content.js` (gate type='news'), `queries/rankingQueries.js:intocado`                                            | ✅     |
| Global: agendada publica sozinha no horário                      | `models/content.js:publishScheduled`, `pages/api/v1/jobs/publish-scheduled/index.public.js`                             | ✅     |
| Global: busca devolve resultado local, não do `tabnews.com.br`   | `pages/api/v1/search/index.public.js` (consulta local tsvector/pg_trgm)                                                 | ✅     |
