# Auditoria Arquitetural

Escopo: contratos entre camadas, deploy/infraestrutura, filas e jobs, cache, duplicação e evolução do sistema. Método: leitura direta + auditorias de rotas/models e de infra/segurança, com spot-check.

---

## 1. Visão do problema central: contrato backend↔UI

O backend editorial está completo e o frontend consome um subconjunto mínimo dele. O diagrama mostra o fluxo de publicação conforme o TRD e o fluxo real da UI:

```
TRD (documentado)                      UI real (implementada)
────────────────────                    ──────────────────────
Repórter ── cria draft (news)           Formulário ── POST status:'published'
   │                                        │           type:'content'|'ad'
   ▼                                        ▼
Editor ── revisa (in_review)            PATCH status:'published' (só via painel,
   │                                    que não abre e não tem body)
   ▼
Relógio/worker ── publishScheduled      SchedulePicker → callback vazio
   │
   ▼
Home builder + hero linkado             HeroCard sem título/link
```

- **ARCH-001 (ALTA)** — Contrato divergente: API aceita/valida 12 campos editoriais (`models/authorization.js:75-100`; `models/validator.js:341-406`), a UI envia 8 campos e nenhum editorial (`Content/index.js:377-404`). Os testes de API passam porque exercitam a rota, não a interface (`BUG-003/005/006/008`).
- **ARCH-002 (ALTA)** — Deploy sem worker/cron: `vercel.json` só declara `regions`; os jobs vivem no processo `npm run worker`. Sem host dedicado, `publishScheduled`, newsletter, ingestão e health-check não executam. As rotas HTTP de fallback (`pages/api/v1/jobs/*`) executam a mutação em GET e POST, e ficam públicas sem `CRON_SECRET` (`ARCH-003`/`SEC-004`).
- **ARCH-003 (ALTA)** — Fail-open por ausência de ambiente: `assertCronSecret` retorna sem autenticar quando `CRON_SECRET` não existe (`infra/jobs.js:9-11`). O ambiente tem comprimento 0. Padrão repetido em rate limit (fail-open no catch do middleware, `middleware.public.js:72-75`) e em alertas (sem webhook, log warning).
- **ARCH-004 (MÉDIA)** — Singleton da fila com erro permanente: se `boss.start()` falha, `startingPromise` permanece rejeitada e é devolvida para sempre (`infra/queue.js:49-74`). Não há reset nem circuit breaker; o processo fica sem fila até reiniciar.
- **ARCH-005 (MÉDIA)** — Duplicação de páginas “Recentes”: quatro `getStaticProps` quase idênticos (`pages/recentes/pagina|todos|comentarios|classificados/[page]`) e duas implementações de paginação de recentes (`pages/pagina/[page]` vs `pages/recentes/pagina/[page]`). Estratégias de validação podem divergir entre abas.
- **ARCH-006 (MÉDIA)** — Features write-only/mortas: `revision.findAllByContentId` sem chamador (`models/revision.js:38`), `follow.isFollowing` (`follow.js:102`), `search.defaultPerPage` (`search.js:61`), `section.create`/`tag.create/addContent` só em testes, `userTotp.generateSecret/buildUri` só em testes (`user-totp.js:27-58`), componentes `LiveBlogFeed`/`NewsletterForm` exportados e não montados. Custo de manutenção e falsa sensação de feature completa.
- **ARCH-007 (MÉDIA)** — RBAC de página ≠ RBAC de API: métricas e anúncios permitem `create:content:news` na página e exigem `review/publish/manage:sections` na API (`BUG-016/017`). Fonte única de verdade de papéis inexistente no frontend.
- **ARCH-008 (ALTA)** — Política de cache insensível à autenticação: `cacheControl.swrMaxAge(60)` envia `public, s-maxage=60` e é aplicada em endpoint autenticado de métricas (`models/cache-control.js:34-40`; `pages/api/v1/analytics/editorial/index.public.js:19`) — `SEC-005`. Não há helper `privateMaxAge` para dados por usuário.
- **ARCH-009 (MÉDIA)** — CSP estática com `'unsafe-inline'` em `script-src` por causa de 24 páginas estáticas (`next.config.js:1-6,20-28`). Decisão documentada, mas é a superfície de XSS mais ampla do projeto; mitigação possível com nonces por rota dinâmica ou hashes para scripts inline conhecidos.
- **ARCH-010 (MÉDIA)** — Ciclo de status `corrected` incoerente: transição válida, leitura pública exige `published` (`BUG-018`). A modelagem de status cresceu sem atualizar os pontos de leitura.
- **ARCH-011 (ALTA)** — Ausência de índices para consultas centrais: só 2 índices de busca no conteúdo (`infra/migrations/1766000000007_add-search.js:12-13`) + índices de follows/editorias/revisions criados nas migrations de cada feature. Faltam índices compostos para ranking/listagens (`PERF-001`).
- **ARCH-012 (ALTA)** — Scripts operacionais sem barreira de ambiente: `migration:run`/`seed` carregam apenas `.env` (que aponta para o Neon) e `seed-database.js` não tem guard de `NODE_ENV` (`infra/scripts/seed-database.js:6-24`). Já causou aplicação inadvertida em produção (registro no work state). Falta flag explícita (`--target=local`) ou bloco por `DATABASE_URL`.
- **ARCH-013 (MÉDIA)** — Consultas sem paginação/limites coerentes: `follow.findAllByUserId` sem paginação (`follow.js:71-100`), fila editorial com `LIMIT 100` fixo sem paginação (`content.js:1433-1438`), `pushSubscription.sendToAll` percorre todas as inscrições em loop síncrono (`push-subscription.js:110-144`), série de métricas faz uma chamada Umami por conteúdo (até 100; `editorial-analytics.js:55-56,121-124`).
- **ARCH-014 (BAIXA)** — Service worker cacheia navegação autenticada: `networkFirstNavigation` não exclui rotas de conta/painel nem limpa no logout (`public/sw.js:46-54,107-110`). Risco local (mesmo navegador), não vazamento entre usuários.
- **ARCH-015 (BAIXA)** — Jobs como rotas HTTP GET: `GET /api/v1/jobs/publish-scheduled` executa a publicação (`jobs/publish-scheduled/index.public.js:12-13`). Facilita acionamento acidental (crawler) quando o segredo está ausente; ADR-4 mantém as rotas por contrato de teste, o que deveria vir acompanhado de `POST`-only + segredo obrigatório.

---

## 2. Topologia de deploy pretendida vs atual

```
Pretendida (ADR-4)                      Atual (repositório)
──────────────────                      ───────────────────
Vercel (Next.js)                        vercel.json → regions apenas
   ▲                                        ▲
   │ HTTP fallback (CRON_SECRET)            │
Worker pg-boss (host próprio)           sem host: worker não roda
   │                                        │
Postgres (fila + dados)                 Postgres (Neon)
   │                                        │
Alertas → webhook                       ALERT_WEBHOOK_URL vazio → log
```

Consequência: a confiabilidade prometida (“jobs sobrevivem a restart”) depende de um processo que não existe no deploy. O health-check detectaria isso, mas o alerta não tem destino.

---

## 3. Decisões de arquitetura — aderência

| ADR                        | Decisão                                       | Situação                                                                                |
| -------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------- |
| ADR-4 (pg-boss)            | Fila persistente com retry                    | Implementada e testada; ressala `ARCH-004`                                              |
| Contrato de rotas de job   | Rotas executam o job (teste `fase-1.test.js`) | Mantida; precisa de segredo obrigatório (`SEC-004`)                                     |
| Service worker único       | push + offline no mesmo `sw.js`               | Mantida; cache de navegação autenticada (`ARCH-014`)                                    |
| Contrato público editorial | campos só quando divergem do default          | Implementado em `authorization.removeEmptyEditorialFields` (`authorization.js:332-359`) |
| Alertas por webhook único  | `ALERT_WEBHOOK_URL`                           | Sem configuração; alerta vira log                                                       |

---

## 4. Acoplamentos e riscos de evolução

1. **Modelo de conteúdo como deus-objeto.** `models/content.js` (1.5k+ linhas) concentra ranking, editorial queue, transições, breaking, ingestão de campos e validações. Extração de `editorial.js`/`ranking.js` reduziria o risco de regressão nas próximas fases.
2. **Validação duplicada entre rota e model.** Status e campos editoriais são checados no validador Joi e de novo no model (`content.js:539-591`). Divergências (ex.: fila aceitando `deleted/firewall`, `BUG-030`) vêm daqui.
3. **Frontend acoplado a respostas de API específicas.** Painel filtra status no cliente (`EditorialPanel:28-39`) em vez de consumir endpoints por aba; quando o contrato muda, o painel quebra silenciosamente.
4. **Duplicação de constantes entre servidor e cliente.** Papéis editoriais, chaves de slot e limites (`AD_SLOT_KEYS` no frontend, `anuncios:9`) têm fontes separadas; deveriam vir da configuração/API.
5. **Migrations como única fonte de schema.** Sem diagrama/PRD de banco atualizado; as auditorias de fase citam arquivos, mas não há referência única do schema vigente (o `docs/prd/01-arquitetura.md` não descreve as tabelas novas da Fase 2/3).

---

## 5. Recomendações de arquitetura (ordem sugerida)

1. Contrato explícito frontend↔API para conteúdo: um único tipo `EditorialContentInput` compartilhado (ou gerado), validado nos dois lados, com enum de status/actions por papel.
2. Fonte única de RBAC no frontend: endpoint `GET /api/v1/me/features` já existe via sessão; páginas devem derivar UI das features da API, nunca de listas locais.
3. `privateMaxAge()` em `cache-control.js` e uso em todos os endpoints autenticados; revisar os `swrMaxAge` existentes.
4. Worker como serviço de primeira classe (contêiner/VPS) + `CRON_SECRET` obrigatório + jobs só em POST.
5. Reset/retry no singleton da fila + alerta de fila parada.
6. Consolidar páginas “Recentes” em um módulo compartilhado com parâmetros por aba.
7. Extrair módulos `editorial` e `ranking` de `models/content.js`; mover validações duplicadas para o validador.
8. Guard de ambiente em `migration:run`/`seed` (bloquear host de produção sem `--force`).
