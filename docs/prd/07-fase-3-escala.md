# Fase 3 — Escala e confiança

> **Papel:** sustentar crescimento — jobs confiáveis, entrega rápida, fontes, acessibilidade auditada, observabilidade.
> **Fonte:** `../relatorio-final-portal-noticias.md` §7 Fase 3 (6 bullets)
> **Janela:** 180 dias em diante · **Esforço:** não estimado no relatório `[Baixa]` — ordem de grandeza apenas

---

## Contexto

Esta fase **não cria produto novo**, mantém o que já existe rodando sob carga. Todas as 6 frentes pressupõem as fases anteriores: fila assume newsletter/push da Fase 1, ingestão assume `sections` da 0B, rate limit assume o conserto da 0A. Ordem dada por dependência, não por valor.

| #   | Item                                | Por quê                                    | Esforço                |
| --- | ----------------------------------- | ------------------------------------------ | ---------------------- |
| 1   | Fila de jobs (`pg-boss`)            | newsletter/push/ingestão sem processo vivo | não estimado `[Baixa]` |
| 2   | CDN e cache (ISR)                   | picos de notícia quente                    | não estimado `[Baixa]` |
| 3   | Ingestão de fontes                  | volume com direitos claros                 | não estimado `[Baixa]` |
| 4   | Auditoria de acessibilidade         | WCAG 2.2 AA                                | não estimado `[Baixa]` |
| 5   | Observabilidade + rate limit da API | saber antes do leitor                      | não estimado `[Baixa]` |
| 6   | App/PWA                             | retorno sem instalar                       | não estimado `[Baixa]` |

---

## TRD

### Item 1 — Fila de jobs

- **Decisão (ADR-4 em `01-arquitetura.md`):** `pg-boss` — usa o PostgreSQL já presente. **BullMQ rejeitado:** exigiria Redis, infra nova para problema que o Postgres resolve.
- **Dependências novas:** `pg-boss`.
- **Arquivos:** `infra/queue.js` (novo — create/ensure queue no boot); migrar os jobs de Fase 1 que dependem de cron (`pages/api/v1/jobs/newsletter-daily/index.public.js`, `pages/api/v1/jobs/publish-scheduled/index.public.js`) para jobs `pg-boss`; `pages/api/v1/push/send/index.public.js` **continua rota HTTP acionada por editor** (não é cron — ver `05-fase-1-redacao.md` item 7); config do worker em processo separado.
- **Critérios de aceite:** jobs sobrevivem a restart do processo (fila persistida no Postgres); retry com backoff documentado; falha de 1 job não derruba os demais; log por job com `jobId` e status.

### Item 2 — CDN e cache (ISR)

- **Arquivos:** `next.config.js` — `revalidate` nas páginas de listagem (60–300s) e na matéria (300s + revalidação por webhook ao publicar); headers `Cache-Control`/`stale-while-revalidate` em `pages/api/v1/` leitura; purge por `revalidatePath` no hook de publicação (`models/content.js`).
- **Critérios de aceite:** segunda visita a matéria publicada sai do cache (<50ms TTFB no edge); publicação nova aparece em ≤5min sem intervenção manual; `429` do rate limit **não** é cacheado.

### Item 3 — Ingestão de fontes

- **DDL:**

```sql
CREATE TABLE source_feeds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url TEXT UNIQUE NOT NULL,
  license TEXT NOT NULL,          -- obrigatório: só o que a licença permitir
  enabled BOOLEAN NOT NULL DEFAULT true,
  last_fetched_at TIMESTAMPTZ
);
CREATE TABLE ingested_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_feed_id UUID NOT NULL REFERENCES source_feeds(id) ON DELETE CASCADE,
  external_id TEXT,
  hash TEXT NOT NULL,             -- dedupe: sha256(canonical_url)
  title TEXT,
  url TEXT NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_feed_id, hash)
);
```

- **Arquivos:** `models/source-feed.js`, `models/ingested-item.js`; job `jobs/ingest-feeds.js` (fila item 1); **só `title` + `url` + resumo com crédito/link** — nunca texto integral sem licença (relatório §7: direitos autorais, confiança alta).
- **Critérios de aceite:** item já ingerido é ignorado (dedupe por `hash`); feed com `enabled=false` não é buscado; item sem `license` não é inserido; link de origem sempre presente (atribuição).

### Item 4 — Auditoria de acessibilidade (WCAG 2.2 AA)

- **Arquivos:** sem código novo no roadmap — é **auditoria**. Ferramentas: axe-core em CI (job nos testes de página), varredura manual com leitor de tela em home, matéria, editor e painel. Correções pontuais nos componentes apontados.
- **Contexto:** elogio antigo de 2022 existe no relatório — reavaliar, não assumir.
- **Critérios de aceite:** axe-core sem violações `critical`/`serious` nas 4 telas; foco visível preservado (`--outline-focus-*` do tema); contraste ≥4.5:1 (tokens semânticos garantem); teste manual de teclado completo no editor.

### Item 5 — Observabilidade + rate limit da API

- **Arquivos:** logs estruturados (JSON com `requestId`, rota, status, latência) — se `pages/api/` ainda loga `console.*`, padronizar em `infra/logger.js`; alertas (e-mail/Uptime) para `5xx > 1%` e fila parada; rate limit da API pública — **ativo desde a Fase 0A** (Upstash + `RATE_LIMITS`, ver `03-fase-0A-divida.md` item 1 e `infra/rate-limit.js:64`), aqui é só revisar os limites por rota sob carga real.
- **Critérios de aceite:** todo `5xx` é correlacionável por `requestId`; alerta dispara em falha simulada; limites por rota conferidos contra a tabela de `01-arquitetura.md` §2; nenhum log contém token/senha (checklist de segurança).

### Item 6 — App/PWA

- **Arquivos:** `manifest.json` **já existe** (sem service worker); `public/sw.js` — **compartilhado com o push da Fase 1** (mesmo worker: `push` event + `fetch` offline); `pages/interface/components/Head/index.js` — ligar `manifest` e ícones; cache offline só de shell + matéria já visitada.
- **Critérios de aceite:** "Adicionar à tela inicial" funciona em Android (Chrome) e iOS (Safari); push continua funcionando com o SW unificado; navegação offline mostra shell de erro, nunca branco; sem duplicidade de worker (1 `sw.js`).

---

## Plano

Ordem por dependência: 1 (fila) primeiro — items 3 e jobs migrados dependem dela; 2 paralelo; 3 após 1; 4 independente; 5 após 2 (medir o cache); 6 por último (fecha com o push da Fase 1).

| #   | Tarefa                      | Esforço |
| --- | --------------------------- | ------- |
| 1   | Fila de jobs                | n/d     |
| 2   | CDN e cache                 | n/d     |
| 3   | Ingestão de fontes          | n/d     |
| 4   | Auditoria de acessibilidade | n/d     |
| 5   | Observabilidade             | n/d     |
| 6   | App/PWA                     | n/d     |

_Relatório não estimou esta fase (coluna de confiança das fases anteriores é `[Baixa]` = ordem de grandeza, não esforço) — não inventar número. Reestimar ao entrar na Fase 2._

---

## Auditoria

| Item                                                    | Evidência                                                                                                                                                                                                                                                                                                                                                                                         | Status |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1. `pg-boss` com retry e persistência                   | `infra/queue.js` (singleton + `JOB_RETRY` 3 tentativas, backoff 30s→600s), `infra/worker.js` (schedule/work + log `job_id`/status/duração), `jobs/index.js` (newsletter, publish-scheduled, ingest-feeds, health-check). Testes: `tests/integration/infra/queue.test.js` (job sobrevive a restart), `tests/unit/jobs.test.js`.                                                                    | ✅     |
| 2. ISR revalidando publicação nova                      | `revalidate: 300` na matéria e `60` nas listagens; `infra/revalidation.js` chamado no PATCH e no POST de conteúdo publicado e em correções; `stale-while-revalidate=60` em `models/cache-control.js`; 429 com `no-store` (`_responses/rate-limit-reached*`). Teste: `fase-3.test.js` (429 não cacheado).                                                                                          | ✅     |
| 3. Ingestão deduplicada com `license`                   | Migration `1766000000011_create-source-feeds.js`, `models/source-feed.js`, `models/ingested-item.js` (sha256 da URL canônica), `models/feed-parser.js`, `jobs/ingest-feeds.js`. Teste: `fase-3.test.js` (dedupe, `enabled=false`, license obrigatória, atribuição link+license).                                                                                                                  | ✅     |
| 4. axe-core sem critical/serious                        | `tests/integration/pages/accessibility.test.js` sobre SSR de home, matéria, `/publicar` e `/painel` — 4/4 verdes; corrigido botão de compartilhar sem nome acessível (`Content/index.js`). Limitação: jsdom não audita contraste real; varredura com browser/leitor de tela segue manual.                                                                                                         | ✅     |
| 5. `requestId` + alerta de `5xx`                        | `injectRequestMetadata` devolve `X-Request-Id`; `logRequest` loga `request_id`, rota, `status_code`, `duration_ms` no `finish`; `infra/error-rate-monitor.js` (5xx > 1% em 60s, cooldown), `infra/alerts.js` (webhook), `jobs/health-check.js` (banco, fila travada, jobs falhos). Testes: `tests/unit/observability.test.js`, `tests/unit/models/controller.test.js`, `fase-3.test.js` (header). | ✅     |
| 6. PWA instalável com push unificado                    | `public/sw.js` único (push + `fetch` network-first com shell `/offline` e runtime cache), `pages/offline.public.js`, `public/manifest.json` (id/scope/standalone, ícones 192+512 gerados), registro global em `_app.public.js`, `Head` com manifest/theme-color/apple-touch-icon, headers de cache de `sw.js`. Teste: `fase-3.test.js` (manifest, ícones, sw, /offline).                          | ✅     |
| Global: job de newsletter roda sem intervenção manual   | Cron no worker pg-boss (`jobs/index.js`); rotas HTTP permanecem como gatilho manual protegido por `CRON_SECRET`. Validação de ponta (envio real) depende de SMTP de produção.                                                                                                                                                                                                                     | ⬜     |
| Global: Lighthouse ≥ 90 em perf/a11y/best-practices/SEO | Não medido nesta fase — depende de deploy/preview com CDN.                                                                                                                                                                                                                                                                                                                                        | ⬜     |
