# Auditoria de Performance

Escopo: consultas e índices, estratégia de cache/ISR, render e CLS, limites de processamento. **Limitação importante:** não houve medição de campo (Lighthouse, WebPageTest, bundle analyzer) nesta auditoria — sem deploy/preview com CDN, as conclusões são estruturais. Medição real é item do plano (`PERF-009`).

---

## 1. Achados

### PERF-001 — Índices ausentes para as consultas centrais — ALTA

- **Evidência:** as únicas estruturas de índice sobre `contents` são GIN de busca/trigram (`infra/migrations/1766000000007_add-search.js:12-13`), índice parcial de agendamento (`1766000000001:50-53`), índice de árvore (`1669088607994`) e `contents.section_id` (`1765000000000:90`).
- **Faltam** índices compostos para: listagens por `status/published_at` (ranking, feed, recentes), `contents(owner_id, status)` (perfil), `follows(user_id)` e `follows(target_type, target_id)` (follow/feed), `entitlements(user_id)` e `push_subscriptions(user_id/endpoint)` (já parcialmente cobertos por UNIQUE em alguns casos), `subscriptions(confirmed_at, unsubscribed_at)` (digest).
- **Impacto:** consultas principais usam seq-scan/LATERAL por linha; com dados reais, home e feed degradam linearmente.
- **Correção sugerida:** migrations de índice com `CREATE INDEX CONCURRENTLY` em produção.

### PERF-002 — Métricas editoriais: uma chamada Umami por conteúdo — ALTA

- **Evidência:** `models/editorial-analytics.js:55-56` (até 100 conteúdos) e `:121-124` (loop de chamadas por conteúdo para montar a série).
- **Impacto:** 100 chamadas HTTP externas por request do painel; latência e rate limit do Umami; sem cache além do `s-maxage=60` (que é problemático, `SEC-005`).
- **Correção sugerida:** API de série agregada do Umami (uma consulta por range) ou job pré-agregando em tabela local.

### PERF-003 — `publishScheduled` com N+1 e sem transação — MÉDIA

- **Evidência:** `models/content.js:1447-1486` — consulta até 50 itens e, para cada, `findOne` + `update`.
- **Impacto:** até 100 queries por minuto de cron; sem transação, falha no meio deixa estado inconsistente; também não revalida páginas (`ARCH-002`/`BUG` de ISR).
- **Correção sugerida:** um `UPDATE ... WHERE status='scheduled' AND scheduled_at <= now() RETURNING` + revalidação em lote.

### PERF-004 — Push em loop síncrono — MÉDIA

- **Evidência:** `models/push-subscription.js:110-144` — `for` com `await webpushSendNotification` para todas as inscrições.
- **Impacto:** envio para milhares de inscrições ultrapassa timeout de função serverless; sem concorrência nem lotes; falha no meio não retoma.
- **Correção sugerida:** mover para a fila pg-boss (já existente) com lotes e retry.

### PERF-005 — Hero sem dimensões explícitas (CLS) — MÉDIA

- **Evidência:** `pages/interface/components/HeroCard/index.js:16-32` — `<img>` sem `width/height`; `objectFit: cover` com `maxHeight`.
- **Impacto:** layout salta ao carregar a imagem; afeta LCP/CLS da home e da matéria.
- **Correção sugerida:** aspect-ratio via CSS (`aspect-ratio: 16/9`) ou `next/image` para imagens externas com domínios allowlist.

### PERF-006 — Título A/B trocado após o mount — BAIXA

- **Evidência:** `ContentList/index.js:200-219` — `useState` + `useEffect` + `setTitle` pós-hidratação.
- **Impacto:** flicker/CLS quando `AB_TITLE_PERCENT > 0`; hoje a flag está 0, então inativo.
- **Correção sugerida:** sortear bucket no SSR (prop) e hidratar com o mesmo valor.

### PERF-007 — `sw` trim O(n) e limite de 60 entradas — BAIXA

- **Evidência:** `public/sw.js:36-44` — `cache.keys()` e remoção a cada put.
- **Impacto:** custo por navegação pequeno; aceitável. Sem problema real com o limite atual.

### PERF-008 — Middleware com Upstash em toda requisição — INFORMATIVA

- **Evidência:** `middleware.public.js:52` chama `rateLimit.check` para todas as rotas; timeout de 4s (`infra/rate-limit.js:40-46`).
- **Impacto:** quando o rate limit estiver ativo, adiciona uma viagem de rede por request; em outage do Upstash, o fail-open evita derrubar o site, mas latência de 4s por request pode ocorrer. Hoje está inerte (`SEC-008`).

### PERF-009 — Sem medições de campo — INFORMATIVA

- Build passou com 48 páginas; `NEXT_BUILD_CPUS=1` foi necessário em host de 8 GB (`next.config.js:80-83`) — o pico de RAM do build é um risco operacional documentado.
- Lighthouse não medido (o próprio documento da fase marca ⬜). Estabelecer baseline após o deploy: LCP/CLS/INP da home e da matéria, bundle por rota (`@next/bundle-analyzer`).

### PERF-010 — Home com múltiplas consultas serializadas — BAIXA

- **Evidência:** `pages/index.public.js:67-96` — `findBreaking` + `homeSlot.findAll` + ranking + serialização de slots; cada listagem usa `get_content_balance_credit_debit` LATERAL por linha.
- **Impacto:** em ISR com revalidate 300/60, custo é amortizado; em cold-start ou revalidate burst, 4+ consultas por rebuild. Com `PERF-001` resolvido, é aceitável.

---

## 2. Cache e ISR — estado atual

| Camada            | Configuração                            | Observação                                                         |
| ----------------- | --------------------------------------- | ------------------------------------------------------------------ |
| Home              | `getStaticPropsRevalidate` + revalidate | ok; depende de revalidação por API (`ARCH-002` nos jobs)           |
| Matéria           | revalidate + revalidação no PATCH/POST  | ok; `publishScheduled` não revalida (`PERF-003`)                   |
| APIs de leitura   | `swrMaxAge(10-60)`                      | `home-slots`, `sections`, `search`, `swr` — ok para dados públicos |
| APIs autenticadas | `swrMaxAge(60)` em métricas             | **incorreto** (`SEC-005`)                                          |
| 429               | `no-store`                              | ok                                                                 |
| Service worker    | network-first + runtime cache 60        | cacheia HTML autenticado (`ARCH-014`)                              |

---

## 3. Consultas sem paginação/limite

- `follow.findAllByUserId` sem paginação (`models/follow.js:71-100`) — com `FollowButton` consultando a lista completa por botão (`FollowButton/index.js:29-35`), uma página com N botões baixa a lista N vezes.
- Fila editorial `LIMIT 100` sem paginação (`content.js:1433-1438`).
- `pushSubscription.sendToAll` sem limite (`PERF-004`).
- `search` usa GIN trigram/TSV (índices presentes) — adequado; `defaultPerPage` exportado sem uso (`search.js:61`).

---

## 4. Prioridade

1. `PERF-001` (índices) e `PERF-003` (publishScheduled) — impacto direto na escala e na correção.
2. `PERF-002` (métricas) — pior latência hoje entre os painéis.
3. `PERF-004` (push em lote) — antes de qualquer campanha de push real.
4. `PERF-005/006` (CLS) — junto com o trabalho de UX P1.
5. `PERF-009` (medições) — logo após o deploy, para direcionar o resto com dados.
