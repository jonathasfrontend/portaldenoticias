# Fase 2 — Audiência e receita

> **Papel:** reter leitor (follow, relacionados, formatos) e monetizar (anúncios, assinatura) com dados para decidir.
> **Fonte:** `../relatorio-final-portal-noticias.md` §7 Fase 2 (7 itens)
> **Janela:** 90–180 dias · **Esforço total:** 17–19

---

## Contexto

Com a redação operando (Fase 1), o portal precisa de **retorno do leitor** e de **receita**. Pressuposto estrutural: `section_id` da Fase 0B existe — follows e relacionados se apoiam nele. Pagamento é a primeira decisão que **sai do código para o negócio**: gateway precisa ser escolhido antes de escrever linha (ver item 5).

| #   | Item                            | Por quê            | Esforço |
| --- | ------------------------------- | ------------------ | ------- |
| 1   | Seguir editorias/autores + feed | retenção           | 3       |
| 2   | "Leia também"                   | páginas por visita | 2       |
| 3   | Vídeo e podcast                 | formato            | 2–4     |
| 4   | Anúncios (ad manager)           | receita            | 2       |
| 5   | Assinatura/paywall opcional     | receita recorrente | 4       |
| 6   | Painel de métricas editoriais   | decisão            | 2       |
| 7   | Teste A/B de títulos            | cliques            | 2       |

---

## TRD

### Item 1 — Seguir editorias/autores e feed

- **DDL:**

```sql
CREATE TABLE follows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('section','user')),
  target_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, target_type, target_id)
);
```

- **Arquivos:** migration; `models/follow.js`; `pages/api/v1/follows/index.public.js` (POST/DELETE autenticado, GET listagem); `pages/api/v1/feed/index.public.js` — `GET /api/v1/feed?page=&sort=` devolve conteúdo publicado de `sections`/`users` seguidos, ordenado por `published_at` desc; `pages/interface/components/FollowButton/`.
- **Critérios de aceite:** `GET /api/v1/feed` exibe item de editoria seguida e **não** exibe de não-seguida; follow duplicado retorna `409`; unfollow limpa; anônimo recebe `401`.

### Item 2 — "Leia também"

- **Arquivos:** `queries/relatedQueries.js` (novo) — mesma `section_id` primeiro, depois sobreposição de tags, desempate pelo score de `queries/rankingQueries.js` (**reaproveitar, não duplicar a fórmula**); `pages/interface/components/RelatedContent/`.
- **Critérios de aceite:** 3–6 itens sempre; nenhum item é a própria matéria; sem relação suficiente, fallback para "mais lidos" (silencioso, sem bloco vazio).

### Item 3 — Vídeo e podcast

- **Arquivos:** `pages/interface/components/VideoEmbed/` — aceita só `src` com `uri({ scheme: ['http','https'] })` (mesmo constraint do sanitizer, `node_modules/hast-util-sanitize/lib/schema.js:17`); provedores: YouTube, Vimeo via iframe; podcast via `<audio>` com URL externa; `models/validator.js` — extensão do parser de embed do ByteMD.
- **Critérios de aceite:** URL `javascript:` rejeitada; embed renderiza responsivo (`max-width: 100%`); sem armazenamento próprio — **hospedagem própria fica para depois** (relatório §7 Fase 2).

### Item 4 — Anúncios (ad manager)

- **Arquivos:** base já existe — `type='ad'` (enum, `infra/migrations/1720619007506_alter-table-contents-add-type.js:2`) + `ad_tabcash_operations` + componente `pages/interface/components/AdBanner/`. Novo: `pages/painel/anuncios/index.public.js` (CRUD de slots para admin), `home_slots` com `slot_key` prefixado `ad_`, política de slots visível em `pages/sobre/index.public.js`.
- **Critérios de aceite:** slot de anúncio marcado como `type='ad'` nunca entra no ranking orgânico (`rankingQueries` filtra); admin cria/edita/desativa; frequência respeitada (1 a cada N itens); rótulo "Publicidade" sempre presente (transparência).

### Item 5 — Assinatura/paywall opcional

- **DDL:**

```sql
CREATE TABLE entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('monthly','annual')),
  provider TEXT NOT NULL,           -- 'pix' | 'card'
  provider_ref TEXT,                -- id no gateway
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
```

- **Arquivos:** escolha de gateway **antes do código** (Pix: Mercado Pago, Pagar.me, Stripe BR — decisão de negócio, fora deste PRD); `models/entitlement.js`; `pages/api/v1/billing/checkout/index.public.js` e `pages/api/v1/billing/webhook/index.public.js` — webhook assinado, idempotente; `pages/interface/components/PaywallGate/` — corte após N parágrafos.
- **Critérios de aceite:** Googlebot (`robots.txt` + user-agent) vê a matéria **inteira**; sem sessão, paywall mostra teaser + CTA; webhook duplicado não cobra duas vezes; `revoked_at` derruba acesso em ≤5min.

### Item 6 — Painel de métricas editoriais

- **Arquivos:** `pages/painel/metricas/index.public.js`; dados do Umami existente (`pages/interface/components/Analytics/`, `Charts/`) — endpoint proxy `pages/api/v1/analytics/editorial/index.public.js` (`?section=&author=&range=`) agregando views; sem novo serviço de analytics.
- **Critérios de aceite:** filtro por editoria e por autor; série temporal de 7/30 dias; sem vazar identidade de leitor individual (agregado só).

### Item 7 — Teste A/B de títulos

- **DDL:** `ALTER TABLE contents ADD COLUMN variant TEXT;` (controlado — coluna `editorial_priority` já existe de `01-arquitetura.md` §3.1; aqui é o par A/B)
- **Arquivos:** `models/content.js` — ao servir `og:title`/`<title>`, sorteia variante com hash determinístico (`md5(user_agent + content_id) % 100 < 50`); flag de corte em `.env.local` (`AB_TITLE_PERCENT=0`); métrica de clique no Umami por variante.
- **Critérios de aceite:** com `AB_TITLE_PERCENT=0`, comportamento idêntico ao atual (zero regressão); com 50, split observável; desligar não exige migration.

---

## Plano

| #   | Tarefa          | Esforço   |
| --- | --------------- | --------- |
| 1   | Follows + feed  | 3         |
| 2   | "Leia também"   | 2         |
| 3   | Vídeo e podcast | 2–4       |
| 4   | Anúncios        | 2         |
| 5   | Paywall         | 4         |
| 6   | Métricas        | 2         |
| 7   | A/B de títulos  | 2         |
|     | **Total**       | **17–19** |

Ordem: 1 → 2 (relacionados leva follow como sinal); 3–4 independentes; 5 depois de 1 (precisa de conta + entitlement por usuário); 6–7 em qualquer ponto após 0B.

---

## Auditoria

| Item                                        | Evidência                                                                                                                                                                                                         | Status |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1. Follow + feed personalizado              | `infra/migrations/1766000000008_create-follows.js`, `models/follow.js`, `models/feed.js`, `pages/api/v1/follows/index.public.js`, `pages/api/v1/feed/index.public.js`, `pages/feed/index.public.js`, FollowButton | ✅     |
| 2. "Leia também" com fallback               | `queries/relatedQueries.js` (mesma seção > tags > score, fallback "mais lidos"), `pages/[username]/[slug]/index.public.js`, `pages/interface/components/RelatedContent/index.js`                                  | ✅     |
| 3. Embed de vídeo seguro                    | `models/embed.js:parseEmbed`, `models/validator.js` (`embed_url`), `pages/interface/components/VideoEmbed/index.js` (iframe responsivo + `<audio>`)                                                               | ✅     |
| 4. Slots de anúncio com rótulo              | `models/advertisement.js` (SQL parametrizado, `type='ad'` fora do ranking), `ContentList` frequência 1:5 + rótulo "Publicidade", `pages/painel/anuncios/index.public.js` (reusa home-slots com `ad_`)             | ✅     |
| 5. Paywall com webhook idempotente          | `infra/migrations/1766000000009_create-entitlements.js` (`UNIQUE (provider, provider_ref)`), `models/entitlement.js:grant`, `models/billing.js:processWebhook`, `pages/api/v1/billing/*`, `PaywallGate`           | ✅     |
| 6. Métricas por editoria/autor              | `models/editorial-analytics.js` (degrada `available:false` sem Umami), `pages/api/v1/analytics/editorial/index.public.js` (gate papel editorial), `pages/painel/metricas/index.public.js`                         | ✅     |
| 7. A/B desligável por flag                  | `models/title-variant.js` (MD5 determinístico), `pages/api/v1/configuration/index.public.js` (`AB_TITLE_PERCENT`), `ContentList:ContentTitleLink` (troca pós-mount, clique rastreado)                             | ✅     |
| Global: usuário segue editoria e vê no feed | E2E local: follow editoria/autor → `GET /api/v1/feed` retorna matéria publicada na editoria seguida; duplicado 409; anônimo 401                                                                                   | ✅     |
| Global: paywall não bloqueia Googlebot      | E2E local: SSR da matéria contém o corpo completo (PaywallGate trunca só client-side após 3 parágrafos); `metadata`/`og:title` permanecem no título controle                                                      | ✅     |

### Decisões e observações da implementação

- **Gateway de pagamento real** é decisão de negócio (Mercado Pago/Pagar.me/Stripe), fora do PRD: implementado com provider `dev` simulado atrás da abstração `models/billing.js` (`BILLING_PROVIDER`); trocar provider = preencher os métodos de checkout/webhook. O webhook exige `BILLING_WEBHOOK_SECRET` e HMAC `sha256` no header `x-tabnews-signature`.
- **Paywall é client-side de propósito**: o HTML SSR mantém a matéria inteira para Googlebot/SEO (`PaywallGate` corta por parágrafos após o mount). Quem paga é `kind === 'analysis'` publicado na raiz — sem coluna nova de paywall.
- **Gate do painel de métricas**: features de papel editorial (`review:content`, `publish:content`, `manage:sections`). `create:content:news` NÃO dá acesso — é feature de qualquer usuário que submete notícia (reporter recebe 403).
- **Correção estrutural no webhook (`bodyParser: false`)**: o compose do next-connect (`Router.exec`) só awaita o primeiro handler da cadeia; chamar `next()` dentro do listener `'end'` rodava o handler fora da chain — erro de assinatura virava `unhandledRejection` e a requisição nunca respondia. O corpo agora é lido com promise async (`pages/api/v1/billing/webhook/index.public.js:readRawBody`), devolvendo 401/422 normal pelo `onError`.
- **Limpeza de lint herdada**: `ContentList` (componentes aninhados em render), `EditorialPanel` (`handleAction` usava `content` indefinido), `SearchBox` (`TextButton`/`TextInput` inexistentes no barrel), `SearchResults` (aspas não escapadas) — todos corrigidos, `next lint` sem erros.
- **Validação executada**: `next build` 47/47 páginas (com `NEXT_BUILD_CPUS=1` para máquinas de 8 GB), `next lint` 0 erros, E2E local 34/34 (`RESULT 34/34 passed`) cobrindo os 7 itens + globais, `node docs/prd/verify.mjs` ALL PASS.
- **Pendências externas**: migrations do Neon precisam de confirmação explícita antes de rodar em produção; chaves Turnstile/SMTP reais seguem herdadas da Fase 0B.
