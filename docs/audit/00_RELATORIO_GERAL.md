# Auditoria do Portal de Notícias — Relatório Geral

**Data:** 11/12/2026
**Repositório:** `D:\portifolios\tabnews`
**Branch auditada:** `fase-2` (9 commits locais, nada enviado ao remoto)
**Escopo:** confronto entre `docs/prd/*` e o código real, investigação dos dois bugs reportados (imagem de capa e notificações), auditoria de UX, arquitetura, segurança, performance e testes.
**Regra da auditoria:** nenhuma correção foi implementada; nenhum arquivo de código, migration, dependência ou configuração foi alterado. Apenas os 10 relatórios deste diretório foram criados.

---

## 1. Método

A auditoria combinou quatro fontes:

1. **Leitura direta do código** de todas as rotas, models, páginas e componentes citados como evidência.
2. **Três auditorias paralelas read-only** por subagentes especializados (infra/segurança/jobs, UI/UX/páginas, APIs/models), com posterior _spot-check_ dos achados críticos.
3. **Execução das verificações seguras:** `vitest` unitário, `eslint`, `next build`, `node docs/prd/verify.mjs` e `npm audit --omit=dev`.
4. **Confronto com a documentação de fase** (`03-fase-0A` a `07-fase-3`, `02-ux-ui.md`, `04-fase-0B` etc.).

Cada achado tem ID estável, severidade e evidência `arquivo:linha`. Hipóteses sem evidência no código foram classificadas como **NÃO VALIDADO**, nunca como bug confirmado.

### Limitações declaradas

- **Testes de integração não foram executados.** A suíte chama `orchestrator.dropAllTables()` no banco local e apaga contas; com o Docker Desktop parado nesta sessão, rodar a suíte poderia atingir um banco errado. O risco de perda de dados foi considerado inaceitável para uma auditoria read-only. Ver `08_RESULTADOS_TESTES.md`.
- **Lighthouse/bundle real não medidos.** Sem deploy/preview com CDN, as conclusões de performance são estruturais (código e consultas), não medições de campo.
- **Configuração de edge não é auditável pelo repositório.** Turnstile e Cloudflare podem ter regras no dashboard; o que se afirma é apenas o que o código faz (ou deixa de fazer).
- **Vulnerabilidades de dependências** refletem o `npm audit` na data desta auditoria; versões de correção podem mudar.

---

## 2. Veredito executivo

O projeto tem **backend amplo e razoavelmente testado**, mas a camada de produto está **desconectada do backend editorial**. A maior parte dos itens marcados como ✅ nos documentos de fase foi implementada **no servidor**; a interface que daria acesso a eles não existe ou está quebrada. O portal, hoje, funciona como um TabNews comunitário com tabelas e rotas editoriais “adormecidas”, não como o portal de notícias descrito no PRD.

Três problemas explicam a maior parte da percepção de “não funciona”:

1. **O painel editorial não abre.** `/painel` retorna a função do componente em vez de `<EditorialPanel />` (`pages/painel/index.public.js:34`) e, mesmo corrigido, usa `TabNav.Item`, que não existe no `TabNav` exportado por `@tabnews/ui` (`pages/interface/components/EditorialPanel/index.js:105-109`).
2. **O editor nunca cria o fluxo editorial.** O formulário envia sempre `status: 'published'` e só `title/body/source_url/embed_url/variant/type/parent_id` (`pages/interface/components/Content/index.js:377-404`). Não há rascunho, revisão, agendamento, editoria, tipo `news`, capa, legenda, crédito, subtítulo ou resumo. A fila editorial filtra `type='news'` (`models/content.js:1435`), que a UI nunca envia — a fila fica permanentemente vazia para conteúdo criado pela UI.
3. **O botão de notificações não é uma central de notificações.** O escopo original do PRD é **web push** (`docs/prd/05-fase-1-redacao.md:127-145`), não inbox in-app. O componente `PushSubscribe` foi montado dentro do `Header` com layout de seção (`width: 100%; padding: 16px; margin-top: 16px`), quebra o cabeçalho em todas as páginas autenticadas e falha em silêncio quando não há chave VAPID — que é o estado atual do ambiente (chave ausente, comprimento 0).

A boa notícia: quase tudo o que falta é **ligação de UI e endurecimento operacional**, não reescrita de domínio. O modelo de dados, as validações e as transições de status existem e têm testes.

---

## 3. Números da auditoria

| Categoria                            | Total | Crítica | Alta | Média | Baixa/Info |
| ------------------------------------ | ----: | ------: | ---: | ----: | ---------: |
| Bugs funcionais (`BUG-*`)            |    46 |       3 |   15 |    16 |         12 |
| Funcionalidades pendentes (`MISS-*`) |    16 |       — |    6 |     7 |          3 |
| UX/UI (`UX-*`)                       |    16 |       2 |    5 |     6 |          3 |
| Arquitetura (`ARCH-*`)               |    15 |       — |    5 |     7 |          3 |
| Segurança (`SEC-*`)                  |    16 |       3 |    4 |     5 |          4 |
| Performance (`PERF-*`)               |    10 |       — |    2 |     3 |          5 |
| Documentação (`DOC-*`)               |     9 |       — |    3 |     4 |          2 |

As categorias são **lentes diferentes sobre o mesmo sistema**; um mesmo defeito pode aparecer como `BUG-009` (funcional) e `UX-001`/`ARCH-*`. A contagem não deve ser somada como se fossem problemas independentes. O catálogo funcional (`03_CATALOGO_DE_BUGS.md`) é a fonte canônica de IDs.

---

## 4. Situação por fase

| Fase                    | Itens | Implementado | Parcial | Não implementado / não validado |
| ----------------------- | ----: | -----------: | ------: | ------------------------------: |
| 0A — Dívida técnica     |     6 |            2 |       3 |                               1 |
| 0B — Fundação editorial |     8 |            2 |       6 |                               0 |
| 1 — Redação             |     7 |            0 |       6 |                               1 |
| 2 — Audiência e receita |     7 |            3 |       4 |                               0 |
| 3 — Escala e confiança  |     6 |            4 |       2 |                               0 |

**Leitura:** “parcial” quase sempre significa **backend pronto, produto inacessível**. Os documentos de fase marcam ✅ com base em arquivos existentes e testes de API; o `verify.mjs` só verifica presença de arquivos, headings e citações (`docs/prd/verify.mjs:1-40`), não comportamento de UI. Isso explica a distância entre o status documentado e a experiência real.

---

## 5. Problemas prioritários (P0)

| #   | Problema                                                 | Evidência                                                                              | Impacto                                                                      |
| --- | -------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | `/painel` renderiza uma função, não o painel             | `pages/painel/index.public.js:34`                                                      | Redação não acessa o painel; erro de render                                  |
| 2   | `TabNav.Item` inexistente no componente exportado        | `pages/interface/components/EditorialPanel/index.js:105-109`                           | Crash ao montar o painel                                                     |
| 3   | Editor publica direto, sem draft/revisão/agendamento     | `pages/interface/components/Content/index.js:377-379`                                  | Workflow editorial inteiro inutilizado; editar conteúdo em revisão o publica |
| 4   | Campos editoriais não existem no formulário              | `pages/interface/components/Content/index.js:299-306,377-404`                          | Capa, alt, seção, tipo `news` e `kind` inacessíveis; paywall nunca ativa     |
| 5   | Fila editorial não retorna `body` e filtra `type='news'` | `models/content.js:1400-1438`                                                          | Revisor não tem o texto; fila vazia para conteúdo da UI                      |
| 6   | Botão de push no header com layout de seção              | `pages/interface/components/Header/index.js:141-143`; `PushSubscribe/index.js:107-118` | Header quebrado em todas as páginas autenticadas                             |
| 7   | Push sem VAPID e com falhas silenciosas                  | `PushSubscribe/index.js:26-30,45-48,71-72,104-105`                                     | Botão “não faz nada”; inscrição impossível                                   |
| 8   | Paywall é apenas client-side e burlável por User-Agent   | `pages/interface/components/PaywallGate/index.js:6-15,47-49`                           | Texto completo vaza no HTML para qualquer leitor                             |
| 9   | `CRON_SECRET` ausente torna rotas de job públicas        | `infra/jobs.js:9-11`; ambiente com comprimento 0                                       | Terceiros disparam publicação/envio de newsletter                            |
| 10  | Seed/migration usam `.env` de produção sem guarda        | `infra/scripts/seed-database.js:6-24`                                                  | Já ocorreu aplicação inadvertida no Neon (registro no work state)            |

---

## 6. O que está sólido

- **Modelo de dados editorial** (migrations 1765000000000–1766000000011): seções, tags, `type/kind`, campos de capa, correções, roles, workflow, home slots, live posts, subscriptions, push, follows, entitlements, embed/variant, source feeds.
- **Validação server-side dos campos editoriais:** `models/validator.js:341-406,1095-1121,1296-1319`; capa exige `hero_image_alt` (`models/content.js:539-548`; constraint na migration `1765000000002`).
- **Transições de status e revisões:** `models/content.js:1298-1354`; `revision.create` a cada edição (`content.js:817-821`).
- **RBAC de API** para `create:content:news`, `publish:content`, `review:content`, `manage:sections`, `manage:roles`.
- **Fila pg-boss** com retry e persistência, testada (`tests/integration/infra/queue.test.js`, `tests/unit/jobs.test.js`).
- **PWA e service worker único** com push + offline (`public/sw.js`), manifest e ícones.
- **Acessibilidade automatizada** com axe-core em 4 telas (com a limitação declarada de jsdom).
- **Observabilidade básica:** `X-Request-Id`, log de conclusão, monitor de 5xx e health-check.
- **Testes unitários 281/281**, build PASS (48 páginas), lint 0 problemas.

---

## 7. Riscos transversais

1. **Contrato backend↔UI quebrado.** O backend aceita e valida 12 campos editoriais; a UI envia 8 campos e nenhum editorial. Testes de API passam porque exercitam a API diretamente — não a interface.
2. **Feature flags por omissão de ambiente.** Rate limit, VAPID, CRON_SECRET, webhook de cobrança e alertas dependem de variáveis ausentes. O sistema “passa nos testes” e falha aberto em produção.
3. **Operação sem worker.** `vercel.json` só declara `regions`; os jobs recorrentes vivem no processo `npm run worker`. Sem host para o worker, `publishScheduled`, newsletter, ingestão e health-check não rodam — e as rotas HTTP de fallback ficam públicas pela falha do item 9.
4. **Status `corrected` sem leitura pública.** Marcar uma matéria como corrigida a remove de `GET /contents/[username]/[slug]`, da fila de correções e das listas públicas; o ciclo de correção fica incompleto (`models/content.js:1302`; `pages/api/v1/contents/[username]/[slug]/index.public.js:46`).
5. **Duplicação de páginas e componentes mortos.** Quatro `getStaticProps` de “Recentes”, duas implementações de paginação e features sem UI (live blog, newsletter, tags, revisões, TOTP) aumentam custo de manutenção e escondem regressões.

---

## 8. Recomendação de sequência

1. **P0 — Destravar o produto (1–2 dias):** corrigir `/painel`, `TabNav`, editor (status + campos editoriais), fila editorial (`body` e `type`), botão de push (layout e feedback), VAPID no ambiente.
2. **P0 — Fechar exposições (1 dia):** CRON_SECRET obrigatório, guard de ambiente nos scripts, paywall server-side (ou decisão explícita de não cobrar), cache privado no endpoint de métricas.
3. **P1 — Completar o fluxo editorial (3–5 dias):** painel com revisão real, abas corretas, “ver matéria” para não publicado, agendamento funcional, home builder, revisões.
4. **P1 — Operação (2 dias):** deploy do worker, health-check com alerta, monitoramento de fila, índices de banco.
5. **P2 — Produto e polimento (1–2 semanas):** live blog, newsletter, correções, gestão de editorias/tags, 2FA com UI, busca com filtros, acessibilidade manual.
6. **P3 — Performance e dívida:** remover duplicações, medir Lighthouse/bundle, revisar cache e service worker.

O plano detalhado, com esforço, dependências, critérios de aceite e testes, está em `09_PLANO_DE_CORRECAO.md`.

---

## 9. Índice dos relatórios

| Documento                         | Conteúdo                                                         |
| --------------------------------- | ---------------------------------------------------------------- |
| `00_RELATORIO_GERAL.md`           | Este sumário executivo                                           |
| `01_AUDITORIA_DAS_FASES.md`       | Item a item das fases 0A, 0B, 1, 2 e 3                           |
| `02_FUNCIONALIDADES_PENDENTES.md` | O que foi documentado, o que existe e o que falta para o usuário |
| `03_CATALOGO_DE_BUGS.md`          | 46 bugs com severidade e evidência                               |
| `04_AUDITORIA_UX_UI.md`           | Jornadas, componentes, responsividade e acessibilidade           |
| `05_AUDITORIA_ARQUITETURAL.md`    | Contratos, deploy, filas, duplicação e evolução                  |
| `06_AUDITORIA_SEGURANCA.md`       | 16 achados, CVEs e configuração de ambiente                      |
| `07_AUDITORIA_PERFORMANCE.md`     | Consultas, índices, render e limites                             |
| `08_RESULTADOS_TESTES.md`         | O que foi executado, resultados e lacunas                        |
| `09_PLANO_DE_CORRECAO.md`         | Plano em fases, esforço e critérios de aceite                    |
