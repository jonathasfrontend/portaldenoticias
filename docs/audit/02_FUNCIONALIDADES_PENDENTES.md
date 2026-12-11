# Funcionalidades Pendentes

Este documento responde a uma pergunta diferente do catálogo de bugs: **o que o produto promete e o usuário não consegue fazer?** Cada item separa o que existe no backend, o que existe na interface e o que falta para a funcionalidade ser considerada entregue.

Legenda de maturidade:

- **BE** — backend (model, validação, banco, rota)
- **UI** — interface do usuário
- **OPS** — configuração/operação necessária
- **TESTE** — cobertura automatizada do comportamento de produto

---

## Resumo

| ID       | Funcionalidade                                                                               | BE          | UI          | OPS        | Status                  |
| -------- | -------------------------------------------------------------------------------------------- | ----------- | ----------- | ---------- | ----------------------- |
| MISS-001 | Fluxo editorial completo (draft → revisão → agendado → publicado)                            | ✅          | ❌          | —          | Pendente                |
| MISS-002 | Campos editoriais no editor (capa, alt, legenda, crédito, subtítulo, resumo, editoria, kind) | ✅          | ❌          | —          | Pendente                |
| MISS-003 | Criação de notícia (`type='news'`) pela UI                                                   | ✅          | ❌          | —          | Pendente                |
| MISS-004 | Home builder (hero/highlights)                                                               | ✅          | ❌          | —          | Pendente                |
| MISS-005 | Revisão de texto e histórico de revisões no painel                                           | ✅          | ❌          | —          | Pendente                |
| MISS-006 | Web push operacional                                                                         | ✅          | ⚠️ quebrada | ❌ VAPID   | Pendente                |
| MISS-007 | Central de notificações in-app                                                               | ❌          | ❌          | —          | Fora do escopo original |
| MISS-008 | Live blog na UI                                                                              | ✅          | ❌          | —          | Pendente                |
| MISS-009 | Newsletter com formulário e gestão                                                           | ✅          | ❌          | —          | Pendente                |
| MISS-010 | 2FA com tela de ativação                                                                     | ✅          | ❌          | —          | Pendente                |
| MISS-011 | Gestão de editorias e tags                                                                   | ⚠️ leitura  | ❌          | —          | Pendente                |
| MISS-012 | Formulário de correções                                                                      | ✅          | ❌          | —          | Pendente                |
| MISS-013 | Verificação server-side de Turnstile                                                         | ❌          | ✅ widget   | ⚠️ edge    | Pendente                |
| MISS-014 | Gateway de pagamento real                                                                    | ❌ simulado | ⚠️          | ❌ decisão | Pendente                |
| MISS-015 | Worker de jobs em produção                                                                   | ✅          | —           | ❌ deploy  | Pendente                |
| MISS-016 | Alertas operacionais ativos                                                                  | ✅          | —           | ❌ webhook | Pendente                |

✅ existe · ⚠️ parcial/quebrado · ❌ ausente

---

## MISS-001 — Fluxo editorial completo

**O que o PRD pede:** rascunho → revisão → agendado → publicado, com papéis distintos (`docs/prd/05-fase-1-redacao.md`, Item 2), transições validadas e revisão obrigatória para `type='news'`.

**O que existe:**

- Transições e permissões no servidor: `models/content.js:1298-1354`.
- Status aceitos no banco e no validador: migration `1766000000001`; `models/validator.js:332-338`.
- Rota de fila editorial: `pages/api/v1/editorial/contents/index.public.js`.
- Snapshot de revisão a cada edição: `models/content.js:817-821`.

**O que falta:**

- O formulário envia `status: 'published'` fixo (`pages/interface/components/Content/index.js:378`). Não existe ação de “salvar rascunho”, “enviar para revisão” ou “agendar”.
- Não há botão/ação no painel para o autor enviar à revisão nem para o editor devolver.
- A fila não devolve `body` (`models/content.js:1400-1435`), então o revisor não lê o texto.
- A aba “Publicadas” é alimentada por uma resposta que não inclui `published` por padrão (`EditorialPanel/index.js:35-38`; `editorial/contents:48`).

**Consequência:** qualquer conteúdo criado pela UI nasce publicado, sem revisão, e o painel não consegue gerenciá-lo.

---

## MISS-002 — Campos editoriais no editor

**O que o PRD pede:** imagem de capa por URL externa com alt obrigatório, legenda, crédito, subtítulo, resumo, editoria e `kind` (`docs/prd/02-ux-ui.md:132,142,248,343`; `docs/prd/04-fase-0B-fundacao.md:72-87`).

**O que existe:** schema, validação, banco, API, autorização, render e teste de API. A cadeia completa está em `01_AUDITORIA_DAS_FASES.md` (Fase 0B, Item 3).

**O que falta:** todos os campos no formulário. `EditMode` inicializa e envia apenas `title`, `body`, `source_url`, `embed_url`, `variant`, `parent_id`, `type`, `status` (`Content/index.js:299-306,377-404`).

**Consequência:** a única forma de publicar com capa é chamar a API manualmente; a UI nunca ativa selo (`kind`), paywall (`kind='analysis'`) nem vínculo com editoria (`section_id`).

---

## MISS-003 — Criação de notícia (`type='news'`)

**O que o PRD pede:** conteúdo da redação com tipo próprio, selo e fluxo de revisão.

**O que existe:** `type` validado (`validator.js:341-349`), gate `create:content:news` (`contents/index.public.js:114-122`), badge (`EditorialBadge`), fila filtrando `news` (`content.js:1435`).

**O que falta:** o formulário só oferece `ad` ou `content` (`Content/index.js:379`). Um repórter com a feature não consegue criar notícia pela interface.

**Consequência:** a fila editorial é estruturalmente incompatível com o que a UI produz — sempre vazia.

---

## MISS-004 — Home builder

**O que o PRD pede:** editor fixa manchete e destaques; home mostra hero e grid; slot apontando para conteúdo deletado é ignorado (`05-fase-1-redacao.md`, Item 3).

**O que existe:** tabela `home_slots`, model, PUT/DELETE com `publish:content`, leitura na home e fallback para ranking (`home-slot.js`; `pages/index.public.js:67-94`).

**O que falta:**

- Nenhuma tela para escolher hero/highlights. O único painel que mexe em slots é `/painel/anuncios`, restrito a `ad_*`.
- `HeroCard` não recebe título nem link, então mesmo um hero configurado aparece sem manchete clicável (`pages/index.public.js:22-29`; `HeroCard/index.js:3-51`).
- `findAll` não filtra `type`, então um anúncio pode ocupar slot editorial se configurado pela API.

---

## MISS-005 — Revisão de texto e histórico

**O que o PRD pede:** revisor lê a matéria, aprova/devolve; histórico de revisões preservado.

**O que existe:** `findEditorialQueue` (sem body), `revision.create` a cada edição, tabela `revisions` com índice.

**O que falta:**

- O painel não exibe o texto nem um link funcional para lê-lo: “Ver matéria” aponta para a rota pública, que só serve `published` (`EditorialPanel/index.js:165`; `[username]/[slug]/index.public.js:46`).
- Nenhuma rota lê revisões (`models/revision.js:38` sem chamador); o histórico é write-only.
- Sem diff, comentários de revisão ou comparação de versões.

---

## MISS-006 — Web push operacional

**O que o PRD pede:** usuário autoriza notificações do navegador e recebe push de notícias/plantões (`05-fase-1-redacao.md:127-145`).

**O que existe:** model, rotas, service worker com `push` e `notificationclick`, envio em lote e remoção de inscrições 404/410 (`push-subscription.js:110-144`; `public/sw.js:115-164`).

**O que falta:**

- Chaves VAPID no ambiente (hoje comprimento 0). Sem elas, `sendToAll` retorna `skipped` e o cliente desiste silenciosamente.
- UI compatível com o header; hoje o bloco de seção quebra o layout.
- Estado inicial: não consulta inscrição existente ao montar.
- Feedback de erro: `catch {}` volta para `null`, sem mensagem.
- Teste de ponta a ponta com navegador real e push simulado.
- Definição de quem dispara push: `/api/v1/push/send` exige `publish:content`, mas nenhum fluxo de publicação dispara automaticamente; hoje é manual.

---

## MISS-007 — Central de notificações in-app

**O que o usuário espera ao ver um botão “notificações”:** uma lista de avisos dentro do site.

**O que o PRD define:** web push, não inbox. O único sistema de notificação existente é **e-mail** (`models/notification.js:152-156`), para resposta a comentário, firewall e conta desativada. Não há tabela, rota, model ou UI de notificações in-app.

**Classificação: CONFLITANTE.** O botão no header sugere uma central que nunca foi especificada. Antes de implementar, é preciso decidir:

1. **Manter o escopo original:** o botão vira “Ativar notificações do navegador” com estado claro, fora do header.
2. **Ampliar o escopo:** criar central in-app (tabela `notifications`, contador, página, leitura/arquivamento, preferências) — projeto novo, não “conserto de botão”.

Implementar a central sem decisão de produto repetiria o padrão atual: backend pronto, UI improvisada.

---

## MISS-008 — Live blog

**O que o PRD pede:** cobertura ao vivo com posts cronológicos e polling.

**O que existe:** tabela, model, API GET/POST com `review:content`, componente `LiveBlogFeed` com polling.

**O que falta:** o componente não é montado em nenhuma página; não há editor de posts ao vivo; o POST não valida status/dono do conteúdo (`live/index.public.js:84-89`).

---

## MISS-009 — Newsletter

**O que o PRD pede:** opt-in/out, confirmação por e-mail e envio diário.

**O que existe:** tabela, model, páginas de confirmação/descadastro, job diário no worker e rota de fallback.

**O que falta:** formulário visível (`NewsletterForm` morto), uso de `frequency`, remetente configurável, rotação de token, relatório de envio e métricas de abertura. Falhas por destinatário são silenciosas (`subscription.js:158-176`).

---

## MISS-010 — 2FA com tela

**O que o PRD pede:** 2FA (TOTP) para contas.

**O que existe:** tabela, model, rotas de enable/disable/verify e exigência no login.

**O que falta:** tela de ativação, geração de segredo/QR no servidor, códigos de recuperação, confirmação por senha para desativar e rate limit distribuído. Hoje o cliente envia o próprio segredo (`enable/index.public.js:42-44`) e ele é armazenado em claro (`user-totp.js:47,60-77`).

---

## MISS-011 — Gestão de editorias e tags

**O que o PRD pede:** editorias e tags administráveis.

**O que existe:** leitura de editorias (`GET /sections`, `/editoria/[slug]`), `section_id` no conteúdo, models de criação.

**O que falta:** rotas de escrita para editorias, UI de administração, atribuição de tags a conteúdo e página de tag. `section.create` e `tag.create/addContent` só são chamados em testes.

---

## MISS-012 — Formulário de correções

**O que o PRD pede:** correção pública com registro e data.

**O que existe:** tabela, model, API GET/POST e bloco de exibição.

**O que falta:** campo/formulário para autor/editor enviar a correção, apesar da política prometer “campo de correção disponível” (`politica-de-correcoes/index.public.js:22`). Além disso, o status `corrected` remove a matéria das leituras públicas (ver `BUG-022`).

---

## MISS-013 — Turnstile server-side

**O que o PRD pede:** captcha real.

**O que existe:** widget cliente, campo opcional no payload.

**O que falta:** validação do token no servidor. Sem isso, o token é decorativo; a proteção depende inteiramente de regra de edge não versionada. Ver `SEC-002`.

---

## MISS-014 — Gateway de pagamento real

**O que o PRD pede:** assinatura paga com webhook idempotente.

**O que existe:** entitlements, HMAC de webhook, fluxo `dev` que concede acesso imediato.

**O que falta:** decisão de negócio (Mercado Pago/Pagar.me/Stripe), provider real, checkout com URL verdadeira, conciliação e reembolso. Enquanto isso, qualquer usuário logado vira assinante ao clicar em “Assinar” (`models/billing.js:11,69-76`). Ver `SEC-003`.

---

## MISS-015 — Worker em produção

**O que o PRD pede:** jobs sobrevivem a restart e rodam sem intervenção.

**O que existe:** worker `npm run worker`, fila pg-boss, quatro schedules.

**O que falta:** hospedagem do worker. `vercel.json` só declara `regions`; não há cron nem processo de longa duração no deploy. As rotas HTTP de fallback existem, mas ficam públicas sem `CRON_SECRET`. Ver `ARCH-002` e `SEC-004`.

---

## MISS-016 — Alertas operacionais

**O que o PRD pede:** alerta em falha simulada e correlação por `requestId`.

**O que existe:** monitor, webhook único, health-check e logs com `X-Request-Id`.

**O que falta:** `ALERT_WEBHOOK_URL` configurado, teste de alerta real, painel/limiar acordado e plantão de operação. Hoje o alerta vira `logger.warn`.

---

## Itens que parecem pendentes, mas não são

- **Imagem por upload:** não é requisito; o PRD pede URL externa. A ausência de upload está correta.
- **Páginas institucionais:** existem e têm teste.
- **Consentimento LGPD:** implementado.
- **Embed de vídeo/podcast:** implementado e testado.
- **Follow/feed, relacionados, A/B:** implementados no servidor e com UI mínima funcional.
