# Resultados de Testes

Registro do que foi **efetivamente executado** nesta auditoria, o que **não foi executado e por quê**, e o mapa de cobertura contra os bugs encontrados.

---

## 1. Executado nesta auditoria (comandos reais)

| Verificação               | Comando                                   | Resultado                                                                                                         |
| ------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Testes unitários          | `npx vitest run tests/unit`               | **281/281 aprovados** em 26 arquivos                                                                              |
| Lint                      | `npm run lint`                            | **0 problemas**                                                                                                   |
| Build de produção         | `$env:NEXT_BUILD_CPUS='1'; npm run build` | **PASS** — 48 páginas geradas                                                                                     |
| Verificação de PRD        | `node docs/prd/verify.mjs`                | **ALL PASS**                                                                                                      |
| Auditoria de dependências | `npm audit --omit=dev`                    | **35 vulnerabilidades** (2 críticas, 17 altas, 8 moderadas, 8 baixas) — detalhadas em `06_AUDITORIA_SEGURANCA.md` |

Notas:

- `NEXT_BUILD_CPUS=1` foi necessário (host de 8 GB); a configuração está prevista em `next.config.js:80-83`.
- `verify.mjs` valida **presença de arquivos, headings e citações** nos documentos de fase (`docs/prd/verify.mjs:1-40`) — não valida comportamento. Um ALL PASS aqui não significa que o produto funciona.
- Warnings esperados e inofensivos observados: `DEP0205 module.register()`, `MODULE_TYPELESS_PACKAGE_JSON`, avisos de `localStorage` no jsdom.

---

## 2. Não executado (e por quê)

**Testes de integração** (`tests/integration/**`) **não foram executados** nesta auditoria. Motivos:

1. A suíte chama `orchestrator.dropAllTables()` no banco configurado (`tests/integration/pages/accessibility.test.js:19`), destruindo contas locais.
2. O Docker Desktop está parado nesta sessão; sem container local garantido, o risco de a suíte atingir o banco errado (`.env` aponta para Neon) é inaceitável para uma auditoria read-only.
3. Regras da auditoria proíbem qualquer operação destrutiva ou que toque produção.

Consequência declarada: os relatórios não afirmam resultado de integração nesta sessão. A suíte existia e rodava antes (registro do work state das fases), mas **não é evidência desta auditoria**.

Comandos seguros para reproduzir depois, com container local ativo e `DATABASE_URL` apontando para o banco de teste:

```powershell
# explicitamente local, evitando o .env de produção
$env:DATABASE_URL='postgres://<local>/tabnews_dev'
npm run test
```

---

## 3. Mapa de cobertura vs bugs

| Área                            | Testes existentes                                                                       | Cobrem o bug encontrado?                                                |
| ------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Fila pg-boss                    | `tests/integration/infra/queue.test.js`, `tests/unit/jobs.test.js`                      | Não cobre `ARCH-004` (singleton envenenado)                             |
| Jobs/rotas                      | `tests/integration/api/v1/fase-1.test.js`, `fase-3.test.js`                             | Não cobre `SEC-004` (fail-open sem CRON_SECRET)                         |
| Campos editoriais via API       | `tests/integration/api/v1/contents/editorial-fields.test.js`, `editorial-media.test.js` | **Não** — exercitam a rota, não a UI (`BUG-008`)                        |
| Workflow/transições             | parte de `fase-1.test.js`                                                               | Não cobre UI sempre-publicada (`BUG-003`)                               |
| Fila editorial                  | nenhuma rota específica                                                                 | Não cobre ausência de `body` e filtro `type` (`BUG-004/005/006`)        |
| Painel                          | nenhum teste de página de painel                                                        | Não cobre crash (`BUG-001/002`)                                         |
| Push                            | nenhum teste de componente/fluxo                                                        | Não cobre layout, VAPID ausente, estados (`BUG-009/010/011`)            |
| Paywall                         | nenhum teste de proteção server-side                                                    | Não cobre `SEC-001`                                                     |
| Cache de endpoints autenticados | nenhum teste de headers por rota                                                        | Não cobre `SEC-005`                                                     |
| Rate limit                      | `tests/unit/infra/rate-limit.test.js` (parser)                                          | Não cobre ativação real por env                                         |
| Acessibilidade                  | `tests/integration/pages/accessibility.test.js`                                         | Cobre SSR de 4 telas; não cobre painel montado, contraste real, teclado |
| SEO                             | `tests/integration/seo.test.js`                                                         | Cobre metadata de matéria; home sem metadata não é flagrada (`BUG-036`) |
| Newsletter/inscrições           | `tests/unit/models/transactional/index.test.js`                                         | Não cobre rotação de token, frequência ignorada (`MISS-009`)            |
| TOTP                            | `tests/unit/models/user-totp.test.js`                                                   | Não cobre segredo do cliente/plaintext (`SEC-009`)                      |

**Padrão recorrente:** a suíte é forte na camada que existe (API/model) e ausente na camada que quebra (UI, configuração, integração entre camadas). Isso explica o descolamento entre “testes passando” e produto não funcionando.

---

## 4. Inventário relevante da suíte

- **Unit (26 arquivos):** validator, controller, embed, feed-parser, ingested-item, prestige, reward, title-variant, user-totp, transactional, remove-markdown, observability, jobs, email, rate-limit, security-headers, under-maintenance, ConsentBanner, CorrectionBlock, EditorialBadge, Head, HeroCard, Pagination, SectionNav, Analytics, error-message.
- **Integration (50+ arquivos):** fluxos de contents (get/post/patch/children/parent/root/tabcoins/corrections/rss), editorial-fields, editorial-media, news-listings, firewall, sections, follows/feed (fase-2), jobs (fase-1/3), migrations, moderations, recovery, sessions, users, swr, status, use-cases (email-delivery, registration-flow), páginas (accessibility, editoria, editorial-slugs, institucionais), seo.

---

## 5. Lacunas de teste recomendadas (para o plano)

1. **Teste de componente para o editor:** renderizar `Content` em modo edit e assegurar que os botões de status produzem o payload correto (draft/review/schedule/publish).
2. **Teste de rota do painel:** montar `/painel` com usuário editorial e assegurar que a fila recebe `body` e que as abas funcionam.
3. **Teste de contrato de push:** sem VAPID → feedback visível; com VAPID → inscrição criada; estado inicial detecta inscrição.
4. **Teste de headers de cache:** matriz rota × autenticação (endpoint autenticado não pode emitir `public, s-maxage`).
5. **Teste de segurança de jobs:** sem `CRON_SECRET` em produção → 403 (fail-closed).
6. **Teste do paywall:** resposta server-side truncada para não entitulado, completa para entitulado, completa para bot verificado.
7. **Teste de ciclo de correção:** matéria `corrected` continua legível publicamente com nota de correção (`BUG-018`).
8. **Smoke de build com memória:** CI executando o build com `NEXT_BUILD_CPUS` padrão para capturar regressões de RAM.
