# Plano de Correção

**Status:** plano aprovado; **P0, P1, P2.1, P2.2, P2.3 e P3 (Blocos 1–3) executados**. P3 entregue em 2026-12-18 e pushado em `origin/fase-2`.

### Resultado da execução do P3 — Blocos 1 a 3 (2026-12-18)

| Grupo                              | Entregue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Billing Stripe (`MISS-014`)        | Provider `stripe` sem SDK (`infra/stripe.js`: HMAC SHA-256 em tempo constante, tolerância 300 s, fetch REST injetável), checkout com 409 e idempotência, webhook tolerante com tombstone e idempotência, entitlement upsert/revoke, provider resolvido por corpo → `BILLING_PROVIDER` → `dev` (produção falha fechado sem `stripe`), UI `/assinatura`; validado localmente com webhook assinado simulado (`gate T8`: unit 373 · ui 97 · integração 729 + 3 skipped; validade real de credenciais Stripe fica para a conta). |
| Push em fila (`PERF-004`)          | Broadcast saiu da request: rota `POST /api/v1/push/send` enfileira job pg-boss e responde 202 `{ queued, job_id }`; `sendToAll` em lotes (100) com concorrência limitada (10), falha individual isolada, 404/410 removem inscrição; at-least-once documentado (ADR-9).                                                                                                                                                                                                                                                      |
| Rate limit (`SEC-008`)             | Ativo quando `RATE_LIMITS` está configurado; rotas sensíveis fail-closed (503) em erro do Upstash, gerais fail-open com log; clientes Ratelimit/Redis reutilizados por processo; sem config nada é limitado (dev/test livres). Ativação em produção é config de deploy (ADR-10).                                                                                                                                                                                                                                            |
| Performance (`PERF-005/006`)       | Turnstile lazy (script só sob desafio), `ConsentBanner` no HTML estático, `react-confetti`/`recharts`/`vis-network` fora do chunk compartilhado, `HeroCard` com `aspect-ratio 16/9`, título A/B derivado. Lighthouse pós-Bloco 2: home mobile 81 / desktop 99, matéria 78 / 98 — mobile < 90 com causas medidas registradas (ver `10_LIGHTHOUSE_BASELINE.md`).                                                                                                                                                              |
| CSP (`ARCH-009`)                   | `'unsafe-inline'` removido de `script-src` com hash fixo do script de tema (`id="theme"`, idêntico em 53/53 páginas pré-renderizadas); `style-src` mantém `'unsafe-inline'` (styled-components); sem nonce/SSR (ADR-7, evidência na Task 11 do Bloco 2).                                                                                                                                                                                                                                                                    |
| Dívida estrutural (`ARCH-001/014`) | Fonte única de status `constants/content-status.js` (painel inclui `published` — BUG-006; transições do TRD); `models/ranking.js` e `models/editorial.js` extraídos de `models/content.js` (sem ciclo de imports; `findBreaking` removido como código morto); suíte editorial/regressão verde.                                                                                                                                                                                                                              |
| Contrato tipado                    | `models/contracts/editorial.js` (JSDoc: `EditorialContent`/`EditorialContentList`) anotando rota editorial e `EditorialPanel`; `tsconfig.json` escopado com fallback `checkJs: false` + `@ts-check`; `npm run typecheck` no gate (ADR-8).                                                                                                                                                                                                                                                                                   |
| Documentação                       | `01-arquitetura.md`: schema vigente reconciliado (28 tabelas ↔ migrations), ADRs 6–10, dependências atualizadas e checklist de variáveis de produção (só nomes); `.env.example` coerente com produção; chave legada `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SECRET_KEY` removida do `.env` local (código lê apenas `TURNSTILE_SECRET_KEY`).                                                                                                                                                                                      |
| Validação                          | Bloco 2 (gate T12): unit 386 · ui 105 · integração 733 passed; build e smoke verdes; Lighthouse registrado. Bloco 3 (T1–T5): unit/integração editorial e ranking verdes, `npm run lint` e `npm run typecheck` exit 0, build exit 0 (2×, 120 s). **Gate final do P3:** lint 0 · typecheck 0 · unit 400 · ui 105 · integração 709 passed + 3 skipped (70/70 arquivos) · build verde · smoke/Lighthouse registrados; final-review `PRONTO-PARA-PUSH` e push em `origin/fase-2`.                                                |

**Pendências externas (não são código):** credenciais/conta Stripe para validação real (checklist do plano do Bloco 1), hospedagem/worker em produção (`MISS-015`), chaves de produção Turnstile/SMTP (contas externas), alertas com webhook configurado (`MISS-016`), ativação de `RATE_LIMITS` em produção.

### Resultado da execução do P2.3 — Paywall server-side, 2FA e arquitetura (15/12/2026)

| Grupo                 | Entregue                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paywall server-side   | `models/paywall.js` (preview de 3 parágrafos); `filterOutput` com `is_premium`; leitura pública com sessão tolerante e cache por usuário; rota autenticada `GET /api/v1/contents/[username]/[slug]/full` (401 anônimo · 403 sem assinatura · 200 com entitlement ativo, `no-store`); JSON-LD `isAccessibleForFree: false` + `hasPart`; `PaywallGate` com CTA de assinatura; ISR/CDN preservados.                                                                                   |
| 2FA endurecido        | Segredo TOTP em AES-256-GCM com recifragem lazy do legado; 8 códigos de recuperação `XXXX-XXXX` (Crockford, HMAC-SHA256, consumo atômico) em `user_totp_recovery_codes`; limitador de falhas (401 → 429); rotas `/api/v1/users/me/totp` (status, setup, enable, disable com senha); tela `/conta/seguranca`; login com campo único "Código de verificação" aceitando TOTP ou recuperação; migrations `1766000000014_add_totp_hardening` e `1766000000015_add_totp_recovery_codes`. |
| SEC-010..015          | Cookie de sessão com `sameSite=Lax` explícito (SEC-013); push não reatribuível entre usuários (SEC-010); extração de IP fail-closed em self-host (SEC-012); `provider` de billing com enum fechado (SEC-015); service worker sem cache de rotas de conta e logout limpando SWR/SW (SEC-014); SEC-011 registrado no catálogo.                                                                                                                                                       |
| Arquitetura e medição | ARCH-005: `queries/recentQueries.js` com `getRecentStaticProps` compartilhado pelas 5 páginas de recentes/paginação (refactor behavior-neutral); ARCH-006: exports mortos `follow.isFollowing` e `search.defaultPerPage` removidos; baseline Lighthouse medido (`infra/scripts/lighthouse-baseline.mjs` + `docs/audit/10_LIGHTHOUSE_BASELINE.md`): home mobile 58 / desktop 95, matéria mobile 78 / desktop 95 em performance (a11y e SEO 100, best practices 92).                 |
| Validação             | lint 0 · unit **337/337** · ui **91/91** · build PASS · integração **715 passed** + 2 skipped em 3 blocos (373 + 210 + 132) · smoke 10/10: `/`, `/busca`, `/painel`, `/painel/editorias`, `/conta/seguranca`, `/status` = 200; matéria `analysis` com preview sem o último parágrafo; `/full` 401/200/403; SW verificado em browser (Playwright). Migrations `1766000000014` e `1766000000015` aplicadas no Neon; dry-run "No migrations to run!".                                 |

### Resultado da execução do P2.2 — Recursos editoriais sem UI (12/12/2026)

| Grupo      | Entregue                                                                                                                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------------------------------------- |
| Live blog  | `is_live` (migration aditiva) + checkbox no editor; `LiveBlogFeed` montado na matéria quando ativa; POST de entrada restrito a `news` publicada/corrigida e ao dono ou `review:content` (case novo no `can()`); GET público inalterado. |
| Newsletter | `NewsletterForm` no rodapé de todas as páginas públicas; digest respeita `frequency` (weekly = segunda com janela de 7 dias e assunto próprio); falhas de envio logadas com e-mail mascarado; remetente via `NEWSLETTER_FROM`.          |
| Correções  | `CorrectionForm` na página da matéria para autor ou `update:content:others`; alimenta o `CorrectionBlock` existente.                                                                                                                    |
| Editorias  | `POST /api/v1/sections` e `PATCH /api/v1/sections/[id]` gated `manage:sections`; slug imutável; página `/painel/editorias` (criar, renomear, reordenar).                                                                                |
| Tags       | `GET/POST /api/v1/tags` + `GET/PUT` de tags por conteúdo; redação cria tags on-demand ao vincular; campo no editor com prefill; página `/tag/[slug]` alimentada.                                                                        |
| Validação  | lint 0 · unit **271/271** · ui **73/73** · build PASS · integração **664+** em 3 blocos · smoke `/`, `/busca`, `/painel`, `/painel/editorias`, `/api/v1/status                                                                          | tags | sections`= 200. Migration`is_live` aplicada no Neon. |

**Adiado para P2.3:** paywall server-side (decisão de modelo), 2FA hardening + tela, SEC-010..015, dedup, Lighthouse. MISS-002/003 (campos editoriais + `news` no formulário) já haviam sido entregues na P0 (`8c7ecda`).

### Resultado da execução do P2.1 — Confiança de leitura (12/12/2026)

| Item                  | Entregue                                                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BUG-014 dados globais | `fallbackData` global removido do SWR; cada hook mantém fallback local; `/status` passou a ler `data?.body` (achado do build).                                                                                       |
| BUG-016/017 painel    | Páginas espelham as features da API (`EDITORIAL_FEATURES`, `AD_FEATURES`); testes de métricas e anúncios.                                                                                                            |
| BUG-018 `corrected`   | Matéria corrigida tratada como publicada **em leitura** (página, API, listas, busca, ranking, relacionados, feed, sitemap, RSS, perfil, slots); escritas e transições seguem `published`. Dois testes de integração. |
| BUG-025 busca         | Editoria preservada na paginação e no novo submit (`buildSearchUrl(query, { section, page })`).                                                                                                                      |
| BUG-026 FollowButton  | Falha do `GET /follows` vira erro explícito com retry, nunca estado falso “Seguir”.                                                                                                                                  |
| BUG-027 anúncio       | `ad` fora de perfil e busca; slot editorial rejeita `ad` e slot `ad_*` exige `ad` (422 com código próprio).                                                                                                          |
| BUG-036/037 SEO       | `canonical` só emitido quando fornecido; `og:image:alt`/`twitter:image:alt`; metadata própria da home.                                                                                                               |
| BUG-038/039/040 a11y  | Skip link + `main#conteudo`; navegação de paginação com `aria-label` e itens desabilitados anunciados; `ReadTime` conta acentos.                                                                                     |
| Validação             | lint 0 · unit **260/260** · ui **54/54** · build PASS (49 páginas) · integração **662** em 3 blocos (329 + 287 + 46) · smoke `/`, `/busca`, `/painel`, `/api/v1/status` = 200.                                       |

**Adiado para P2.3:** paywall server-side (decisão de modelo), 2FA hardening + tela, SEC-010..015, dedup, Lighthouse. **P2.2:** features sem UI (correções, live blog, newsletter, editorias/tags).

### Resultado da execução do P1 (11/12/2026)

| Item                      | Entregue                                                                                                                                                                                                                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1.1 Revisão real         | Painel expande corpo completo (Viewer) + histórico de revisões via nova rota `GET /revisions` gated por `review:content`; devolução para rascunho no painel. Comentário de devolução ficou para P2 (exige schema).                                                                |
| P1.2 Home builder         | Nova página `/painel/capa` (slots hero/highlight_1..5 via `PUT/DELETE /home-slots`); `HeroCard` aceita `title`+`href` (manchete clicável); faixa de plantão duplicada da home removida ( BreakingBar única região `aria-live`).                                                   |
| P1.3 Operação             | `publishScheduled` revalida home/recentes/matéria na rota de job (mesmo hook do PATCH); deploy do worker segue com o Jonathas (ação de infra).                                                                                                                                    |
| P1.4 Banco/jobs           | Migration `1766000000012` (índice parcial de raízes publicadas + owner/status); `publishScheduled` em um único `UPDATE ... RETURNING` (adeus N+1).                                                                                                                                |
| Bônus (bug pré-existente) | `POST /api/v1/contents` não simula mais transição `draft→published`: criação de `type=news` com `status=published/scheduled` é gated por `publish:content` (antes, nenhuma notícia podia ser criada publicada — quebrava 4 suítes).                                               |
| Validação                 | lint 0 · unit **299/299** · integração **659/659** (54 arquivos, em 3 blocos por limite de RAM do host) · build PASS · suíte corrigida (mensagens de enum de status desatualizadas nos testes de post/patch; header `x-cron-secret` no teste do job contra servidor de produção). |

**Limitações da validação:** a suíte de integração completa em um único processo crashou nativamente (OOM no host de 8 GB); a validação foi feita em 3 blocos sequenciais com cobertura total. `next dev` continua inviável neste host.

---

### Decisões registradas na execução do P0

1. **Notificações:** escopo mantido em **web push** (PRD); central in-app segue fora do escopo.
2. **Paywall:** client-side permanece como **risco aceito documentado** até P2; bots verem o texto integral é intencional (SEO).
3. **Turnstile:** verificação server-side **opcional** — valida via siteverify quando `TURNSTILE_SECRET_KEY` está configurada; pulada em dev sem chave (`models/turnstile.js`).
4. **Billing provider `dev`:** bloqueado em `NODE_ENV=production` (503) — local segue funcional.
5. **Gateway real e deploy do worker:** adiados para P1/P2 (decisão de negócio/ops).

### Decisões registradas na execução do P0

1. **Notificações:** escopo mantido em **web push** (PRD); central in-app segue fora do escopo.
2. **Paywall:** client-side permanece como **risco aceito documentado** até P2; bots verem o texto integral é intencional (SEO).
3. **Turnstile:** verificação server-side **opcional** — valida via siteverify quando `TURNSTILE_SECRET_KEY` está configurada; pulada em dev sem chave (`models/turnstile.js`).
4. **Billing provider `dev`:** bloqueado em `NODE_ENV=production` (503) — local segue funcional.
5. **Gateway real e deploy do worker:** adiados para P1/P2 (decisão de negócio/ops).

### Resultado da execução do P0

| Item                  | Entregue                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0.5 Segurança        | `infra/jobs.js` fail-closed em produção; `cache-control.privateMaxAge` aplicado a `/api/v1/analytics/editorial`; `models/turnstile.js` + verificação em `POST /api/v1/subscriptions`; guard de banco local em `migration:run`/`seed` (`infra/scripts/guard-local-db.js`); `next@15.5.29`, `joi@17.13.9`, `cookie@0.7.2` + `npm audit fix` (**críticas 2→0, altas 17→4**, restantes dependem de majors); VAPID geradas no `.env` local |
| P0.1/P0.2 Painel/fila | `/painel` renderiza `<EditorialPanel />` com `DefaultLayout`; `SegmentedControl` (substitui `TabNav.Item`); aba Publicadas via `?status=published`; fila devolve `body`; whitelist de status na rota; seção real, datas/labels PT-BR, erro visível, loading por linha, links SPA                                                                                                                                                      |
| P0.3 Editor           | Ações **Salvar rascunho / Enviar para revisão / Publicar / Agendar** (SchedulePicker dentro do editor); campos editoriais (kind, editoria, capa+alt, legenda, crédito, subtítulo, resumo, plantão, prioridade, `type=news`) para quem tem papel na redação; `SchedulePicker` solto removido de `/publicar`                                                                                                                            |
| P0.4 Push             | `PushSubscribe` compacto no header; detecção de inscrição ao montar; feedback para `unconfigured/denied/error` (fim do botão mudo)                                                                                                                                                                                                                                                                                                    |
| Validação             | lint 0 · **unit 297/297** (30 arquivos, 17 testes novos) · build PASS 50 páginas · smoke `/`, `/painel`, `/api/v1/status` = 200                                                                                                                                                                                                                                                                                                       |

**Não executado nesta passada (dependências/decisões):** rate limit ativo em produção (config de ambiente no deploy), paywall server-side (P2), worker em produção (P1.3), nodemailer/node-pg-migrate majors (P2), integração E2E do fluxo editorial (exige suíte de integração, destrutiva ao banco local).

---

# Plano original (referência)

**Status original:** plano proposto — execução dependia de autorização.
**Princípio:** primeiro destravar o produto e fechar exposições; depois completar o fluxo editorial; por fim polimento e escala. Cada tarefa lista IDs do catálogo (`03_CATALOGO_DE_BUGS.md`), esforço (S ≤ 0,5 d, M ≤ 1 d, L ≥ 2 d), critérios de aceite e testes.

---

## Fase P0 — Destravar produto e fechar exposições (≈ 3–4 dias)

### P0.1 — Painel editorial funcional

- **Corrige:** BUG-001, BUG-002, BUG-019, BUG-020, BUG-021, BUG-033, BUG-034.
- **Trabalho:** `<EditorialPanel />` em `/painel`; substituir `TabNav.Item` por navegação suportada; `DefaultLayout` + `Head`; `router.replace` em `useEffect`; editoria real por `section_id`; textos/datas PT-BR; links com NextLink.
- **Aceite:** `/painel` abre com usuário editorial; abas trocam; itens mostram editoria e data corretas.
- **Teste:** teste de componente do painel + screenshot smoke.

### P0.2 — Fila editorial com dados corretos

- **Corrige:** BUG-004, BUG-005, BUG-006, BUG-030.
- **Trabalho:** `findEditorialQueue` inclui `body`; aba Publicadas consumida por parâmetro próprio (ou endpoint por status); restringir status válidos na rota.
- **Aceite:** revisor lê o texto; conteúdo da UI (`content`) aparece na fila; Publicadas lista publicadas.

### P0.3 — Editor com status e campos editoriais

- **Corrige:** BUG-003, BUG-008, BUG-012.
- **Trabalho:** ações “Salvar rascunho / Enviar para revisão / Publicar / Agendar”; campos capa (URL + alt), legenda, crédito, subtítulo, resumo, editoria, tipo (`news`), `kind` quando o papel permitir; `SchedulePicker` conectado ao payload.
- **Aceite:** repórter salva draft; editor publica; agendamento cria `scheduled_at`; capa exige alt (feedback).
- **Teste:** teste de componente do editor + integração do fluxo completo.

### P0.4 — Notificações sem quebrar o header

- **Corrige:** BUG-009, BUG-010, BUG-011 (+ `MISS-006` parcial).
- **Trabalho:** mover bloco para local adequado (menu/perfil) ou compactar para ícone+botão no header; detectar inscrição no mount; feedback para `unsupported`/`denied`/erro; configurar VAPID no ambiente.
- **Aceite:** header íntegro em mobile; clique dá retorno em todos os estados; inscrição persiste após reload.
- **Decisão do Jonathas:** se a central in-app entra no escopo (`MISS-007`) — projeto separado.

### P0.5 — Exposições fechadas

- **Corrige:** SEC-004, SEC-005, SEC-006, SEC-007 (parcial), SEC-008 (parcial).
- **Trabalho:** `CRON_SECRET` fail-closed + jobs POST-only; `privateMaxAge()` para endpoints autenticados; guard de ambiente em `migration:run`/`seed`; bump de `next@15.5.29`, `joi@17.13.9`, `cookie`, `nanoid`, `lodash`; ativar `rateLimitPaths` no ambiente de produção.
- **Aceite:** rotas de job respondem 403 sem segredo; métricas não emitem `public, s-maxage`; scripts recusam host de produção sem `--force`; `npm audit` sem críticas.

### P0.6 — Decisões necessárias antes de P1 (não são código)

- Paywall: manter client-side (assumir vazamento) ou truncar no server (`SEC-001`)?
- Turnstile: validar no server ou documentar regra de edge (`SEC-002`)?
- Provider `dev`: bloquear fora de desenvolvimento (`SEC-003`)?
- Gateway de pagamento real (`MISS-014`) — decisão de negócio.

---

## Fase P1 — Completar o fluxo editorial e operação (≈ 5–7 dias)

### P1.1 — Revisão real

- **Corrige:** BUG-007, BUG-029, BUG-032 + `MISS-005`.
- **Trabalho:** link “ver matéria” funcional para não publicado (rota de preview autenticada ou render inline do `body`); tratamento de erro do SWR; loading por linha; endpoint de revisões (leitura) e exibição de histórico/diff simples.
- **Aceite:** revisor lê, aprova ou devolve; histórico de revisões visível.

### P1.2 — Home builder

- **Corrige:** BUG-013, BUG-022 + `MISS-004`.
- **Trabalho:** tela de slots editoriais (hero/highlights) no painel; `HeroCard` com título e link; unificar plantão (uma faixa, linkada, com `aria-live` única); filtro de `type` em `homeSlot.findAll`.
- **Aceite:** editor fixa manchete; home mostra hero clicável; anúncio não ocupa slot editorial.

### P1.3 — Worker e observabilidade em produção

- **Corrige:** ARCH-002, ARCH-003, ARCH-004 + `MISS-015/016`.
- **Trabalho:** host do worker (contêiner/VPS) com healthcheck; fila com reset do singleton; alertas com webhook configurado e teste real; monitorar jobs que esgotam retries.
- **Aceite:** `publishScheduled` publica e revalida (`PERF-003`); alerta chega no canal em falha simulada.

### P1.4 — Banco e consultas

- **Corrige:** PERF-001, PERF-003, PERF-002 (mitigação).
- **Trabalho:** índices compostos (ranking/feed/follows/entitlements); `publishScheduled` em um UPDATE + revalidação em lote; série de métricas agregada (ou job pré-agregando).
- **Aceite:** EXPLAIN das consultas principais usa índice; painel de métricas responde < 1 s com dados de teste.

---

## Fase P2 — Produto e polimento (≈ 1–2 semanas)

| Tarefa                                                                                                                                                                   | Corrige                                     | Esforço |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------- |
| Live blog: montar `LiveBlogFeed`, editor de posts, validação de status/dono                                                                                              | BUG-023, BUG-042, MISS-008                  | M       |
| Newsletter: formulário visível, frequência no digest, rotação de token, remetente configurável, relatório de envio                                                       | MISS-009                                    | M       |
| Correções: formulário para autor/editor; status `corrected` legível com nota                                                                                             | BUG-018, BUG-024, MISS-012                  | M       |
| Gestão de editorias/tags: rotas de escrita + UI; página de tag                                                                                                           | MISS-011                                    | M–L     |
| 2FA: gerar segredo/QR no server, tela de ativação, desativar com senha, rate limit distribuído                                                                           | SEC-009, MISS-010                           | M–L     |
| Busca: preservar `section` na paginação/submit; filtrar `ad` em busca/perfil                                                                                             | BUG-025, BUG-027                            | S       |
| RBAC de páginas derivado da API; mensagens de erro exibidas                                                                                                              | BUG-014, BUG-015, BUG-016, BUG-017, BUG-026 | M       |
| Paywall server-side + bot verificado (se decidido em P0.6)                                                                                                               | SEC-001                                     | M       |
| Turnstile server-side (se decidido em P0.6)                                                                                                                              | SEC-002                                     | S–M     |
| A11y manual: skip link, aria states, contraste, teclado no editor; Turnstile por tema                                                                                    | BUG-038/039/040 + UX                        | M       |
| Metadados: home, canonical, og:image:alt                                                                                                                                 | BUG-036/037                                 | S       |
| Duplicações: consolidar “Recentes”; remover componentes mortos                                                                                                           | ARCH-005, ARCH-006                          | M       |
| Endurecimentos: push endpoint (SEC-010), live (SEC-011 — ✅ já corrigido na P2.1/P2.2, ver catálogo 06), IP (SEC-012), cookie (SEC-013), SW (SEC-014), webhook (SEC-015) | SEC                                         | M       |

---

## Fase P3 — Escala, medição e dívida (contínua)

- Push em lote via fila (PERF-004); CLS do hero e do A/B (PERF-005/006).
- Lighthouse baseline (home + matéria) e bundle por rota; metas ≥ 90.
- Extração de `editorial`/`ranking` de `models/content.js`; validação única de status.
- Contrato tipado compartilhado frontend↔API para conteúdo editorial.
- Revisar CSP para reduzir `unsafe-inline` (nonces em rotas dinâmicas ou hashes).
- Documentar schema vigente e ADRs das fases 2/3 em `01-arquitetura.md`.

---

## Dependências e riscos

| Risco                                  | Mitigação                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| Migrations de índice em produção       | `CREATE INDEX CONCURRENTLY`; janela de baixo tráfego; rollback documentado         |
| Atualização de `next` 15.3.2 → 15.5.29 | Rodar suíte completa (unit + integração + build) em branch; validar middleware/CSP |
| Mudança do formulário de editor        | Feature flag por papel; rollout gradual; testes de componente antes do merge       |
| Worker novo no deploy                  | Healthcheck + alerta; rodar em paralelo com rotas de fallback por 1 semana         |
| Cache privado em métricas              | Sem impacto público (endpoint autenticado); monitorar hit-rate do CDN              |

## Ordem de execução sugerida

1. P0.5 (segurança básica) → 2. P0.1/P0.2 (painel) → 3. P0.3 (editor) → 4. P0.4 (push) → 5. P1.4 (banco) → 6. P1.1 → 7. P1.2 → 8. P1.3 → 9. P2 por prioridade → 10. P3 contínuo.

Critério de “pronto” por fase: build/lint/unit verdes, integração rodada em banco local, testes novos dos itens entregues, e **navegação manual** das jornadas do `04_AUDITORIA_UX_UI.md` sem erros no console.
