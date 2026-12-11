# Auditoria das Fases — Requisito vs Código

**Legenda de status**

| Status               | Significado                                                                          |
| -------------------- | ------------------------------------------------------------------------------------ |
| IMPLEMENTADO         | Requisito verificável no código e acessível ao usuário final                         |
| PARCIAL              | Parte existe (normalmente backend), mas falta UI, configuração ou critério de aceite |
| NÃO IMPLEMENTADO     | Requisito ausente ou inacessível                                                     |
| IMPLEMENTADO COM BUG | Existe, mas o comportamento contraria o requisito                                    |
| NÃO VALIDADO         | Depende de configuração externa não auditável pelo repositório                       |
| DOC. DESATUALIZADA   | Documento afirma algo que o código não sustenta                                      |
| CONFLITANTE          | Dois requisitos/documentos pedem coisas incompatíveis                                |

A numeração dos itens segue os títulos `### Item N` dos documentos de fase.

---

## Fase 0A — Dívida técnica (`03-fase-0A-divida.md`)

### Item 1 — Rate limit ativo

**Status: PARCIAL (implementado com bug de configuração)**

- Existe middleware completo: `middleware.public.js:52`, `infra/rate-limit.js:8-62`.
- Tabela de limites por rota e janela: `infra/rate-limit.js:68-106`.
- **Bug de configuração:** `rateLimitPaths` nasce `[]` e retorna antes de qualquer checagem (`infra/rate-limit.js:73,111-113`); `.env.example` sugere `RATE_LIMITS='{"rateLimitPaths":["/api/v1"]}'`, mas o `.env` local está vazio para a chave. Em produção, sem essa variável, **nenhuma rota é limitada**.
- O próprio código declara o known-issue (`infra/rate-limit.js:66-72`), mas o documento da fase registra o item como concluído.
- Efeito colateral: sem Upstash configurado em runtime serverless, o middleware lança `ServiceError` e cai no `catch` que libera a requisição (`middleware.public.js:72-75`) — fail-open.
- Evidência de teste unitário do parser: `tests/unit/infra/rate-limit.test.js`.

### Item 2 — Turnstile real

**Status: NÃO VALIDADO / PARCIAL**

- Widget e callback existem no cliente: `pages/interface/components/Turnstile/index.js:10-111`; carregado em `pages/_app.public.js:43`.
- `turnstile_token` é aceito como campo opcional em `subscriptions` (`pages/api/v1/subscriptions/index.public.js:21`) e no validador (`models/validator.js:1143-1151`).
- **Não existe verificação server-side** (`siteverify`/checagem de token) em nenhum arquivo do repositório: busca global por `siteverify` retorna apenas o componente cliente. O token é recebido e ignorado.
- Se a proteção real estiver no edge (Cloudflare WAF/dashboard), ela não é auditável pelo repo. Se não estiver, o captcha é decorativo.
- A chave no `.env` tem 24 caracteres (formato de chave de teste), não uma chave de produção verificável.

### Item 3 — CSP

**Status: IMPLEMENTADO COM RESSALVA**

- CSP completa e centralizada em `next.config.js:7-48`, aplicada por headers.
- `script-src` usa `'unsafe-inline'` por causa das páginas estáticas; `'unsafe-eval'` só em desenvolvimento (`next.config.js:1-6,20-28`). O trade-off está documentado no próprio arquivo — é uma decisão consciente, não um bug.
- `img-src` inclui `https:` (`next.config.js:30`), portanto imagens de capa externas **não são bloqueadas**.
- Teste: `tests/unit/infra/security-headers.test.js`.

### Item 4 — `article:section`

**Status: IMPLEMENTADO**

- `Head` emite `article:section` quando recebe `section` (`pages/interface/components/Head/index.js:142-147`).
- A matéria resolve a editoria por `section_id` e passa `section` para a metadata (`pages/[username]/[slug]/index.public.js:447,465`).
- Teste de SEO cobre metadata: `tests/integration/seo.test.js`.
- Ressalva: o meta está aninhado na condição `author`; hoje o autor sempre existe, então não há regressão prática.

### Item 5 — E-mail funcional

**Status: PARCIAL**

- Modelo de e-mail com múltiplos transportes e retry: `infra/email.js:40-99`.
- Templates transacionais e fluxos de ativação/recuperação cobertos por integração (`tests/integration/api/v1/_use-cases/email-delivery.test.js`, `registration-flow.test.js`).
- Ambiente local usa `EMAIL_SMTP_HOST=localhost` e mailcatcher (`http://localhost:1080`); SMTP de produção não está configurado.
- Remetente do digest é hardcoded (`models/subscription.js:166`), e falhas por destinatário são engolidas e apenas contadas (`subscription.js:158-176`).

### Item 6 — 2FA (TOTP)

**Status: PARCIAL**

- Migração e model completos: `infra/migrations/1764892800000_create-user-totp-secrets-table.js`, `models/user-totp.js:1-58`.
- Login exige código quando TOTP está ativo: `pages/api/v1/sessions/index.public.js:93-113`.
- **Não há UI** de ativação/desativação/verificação em `pages/` — as rotas existem sem tela.
- **O segredo é enviado pelo cliente** no `enable` (`pages/api/v1/users/me/totp/enable/index.public.js:42-44`) e não existe rota que gere o segredo/QR (`user-totp.js:27` só é usado em teste).
- Segredo é armazenado em claro (`user-totp.js:47,60-77`).
- Rate limit de verificação é um `Map` de processo (`user-totp.js:14`), não distribuído; o limite efetivo é 4 tentativas com `MAX_FAILED_ATTEMPTS=3` (`user-totp.js:169,189`).

---

## Fase 0B — Fundação editorial (`04-fase-0B-fundacao.md`)

### Item 1 — Editorias e tags

**Status: PARCIAL**

- Editorias: tabela + model + leitura pública (`infra/migrations/1765000000000_create-sections-and-tags.js`; `models/section.js:4-92`; `pages/api/v1/sections/index.public.js`) e páginas `/editoria/[slug]` com listagem paginada (`pages/editoria/[slug]/index.public.js`).
- `section_id` é validado contra existência (`models/content.js:575-591`) e aceito no create/update (`models/authorization.js:90,129`).
- **Não existe rota de escrita de editoria.** `section.create` só é chamado em teste (`section.js:76`; `tests/integration/models/section.test.js`). `manage:sections` não protege nenhum endpoint de criação.
- **Tags são código morto no produto.** `models/tag.js` tem `create/addContent`, mas nenhuma rota os usa; `content_tags` só é referenciada por tag_id em consultas e testes.
- UI não envia `section_id` (ver Item 3 da Fase 1 e `02_FUNCIONALIDADES_PENDENTES.md`).

### Item 2 — Tipo de conteúdo + selo

**Status: PARCIAL**

- `type` aceita `content | ad | news` (`models/validator.js:341-349`), com gate `create:content:news` para `news` (`pages/api/v1/contents/index.public.js:114-122`).
- `kind` aceita `news | analysis | opinion | tutorial` (`validator.js:351-358`) e é renderizado por `EditorialBadge` (`pages/interface/components/Content/index.js:243-247`).
- **A UI não envia `type: 'news'` nem `kind`** — só `ad` ou `content` (`Content/index.js:379`). O selo e o tipo editorial nunca são ativados por conteúdo criado pela interface.
- Fila editorial filtra `type='news'` (`models/content.js:1435`), o que torna a combinação “UI cria content + fila só lê news” um impasse.

### Item 3 — Imagem de capa por URL externa

**Status: PARCIAL — backend completo, UI ausente (investigação detalhada)**

Cadeia verificada de ponta a ponta:

| Etapa            | Evidência                                                                                                     | Situação                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Formulário       | `pages/interface/components/Content/index.js:299-306,377-404`                                                 | **AUSENTE** — nenhum campo de capa |
| Validação        | `models/validator.js:360-388` (http/https, URL ≤2000, alt ≤300)                                               | OK                                 |
| Regra de negócio | `models/content.js:539-548` (`throwIfHeroImageHasNoAlt`)                                                      | OK                                 |
| Banco            | `infra/migrations/1765000000002_add-editorial-fields.js:1-26` + constraint `contents_hero_image_alt_required` | OK                                 |
| API              | `pages/api/v1/contents/index.public.js:94-95`; `models/authorization.js:83-84,122-123`                        | OK                                 |
| Persistência     | `models/content.js:347,352-381`                                                                               | OK                                 |
| Recuperação      | `models/content.js:1367-1374`; `models/home-slot.js`; `queries/relatedQueries.js`                             | OK                                 |
| Exibição         | `Content/index.js:255-263`; `pages/index.public.js:22-29`; `HeroCard/index.js:3-51`                           | OK                                 |
| Acessibilidade   | `HeroCard/index.js:20` usa `alt={imageAlt ?? ''}`; banco impede URL sem alt                                   | OK, com fallback silencioso        |
| Upload           | não existe, como o requisito exige                                                                            | OK                                 |

**Conclusão:** a funcionalidade está implementada no servidor e coberta por teste de API (`tests/integration/api/v1/contents/editorial-media.test.js`), mas **inacessível pela interface**. Sem campo no editor, o único caminho é chamar a API manualmente. O teste de integração dá falsa sensação de cobertura porque exercita a rota, não o formulário.

### Item 4 — Subtítulo e resumo

**Status: PARCIAL**

- Colunas e validação: `infra/migrations/1765000000002`; `models/validator.js:408-436` (subtítulo/resumo).
- API e autorização repassam os campos: `models/authorization.js:87-88,126-127`.
- Render: `HeroCard` exibe subtítulo (`HeroCard/index.js:10-14`); metadata usa `summary` com fallback para o corpo (`pages/[username]/[slug]/index.public.js:461`).
- **UI não envia** `subtitle` nem `summary` (`Content/index.js:377-404`).

### Item 5 — Páginas institucionais

**Status: IMPLEMENTADO**

- Páginas presentes: `/sobre`, `/faq`, `/etica`, `/expediente`, `/privacidade`, `/termos-de-uso`, `/politica-de-correcoes` (listagem de `pages/`).
- Cobertura de integração: `tests/integration/pages/institucionais.test.js`.
- A política de correções promete um “campo de correção disponível para autores e editores” (`pages/politica-de-correcoes/index.public.js:22`) que **não existe** na UI (ver Fase 0B Item 6).

### Item 6 — Atualizado em + correções

**Status: PARCIAL / IMPLEMENTADO COM BUG**

- Tabela e model: `infra/migrations/1765000000003_create-corrections.js`; `models/correction.js:4-65`.
- API GET/POST: `pages/api/v1/contents/[username]/[slug]/corrections/index.public.js:16-124`; POST exige `update:content` e checa autoria (`:108-112`).
- Render: `CorrectionBlock` mostra correções e “atualizada em” (`CorrectionBlock/index.js:14-60`); matéria passa datas e correções (`[username]/[slug]/index.public.js:101-107,433-445`).
- **Não há formulário de correção na UI**, apesar da promessa na política.
- **Bug de ciclo:** `published → corrected` é transição válida (`content.js:1302`), mas a leitura pública exige `status='published'` (`[username]/[slug]/index.public.js:46`) e a rota de correções também (`corrections/index.public.js:42`). Ao marcar `corrected`, a matéria e suas correções passam a responder 404.
- Sitemap usa `COALESCE(MAX(corrections.created_at), updated_at)` (`models/sitemap.js:11`), o que é correto enquanto as leituras existirem.

### Item 7 — SEO jornalístico

**Status: PARCIAL**

- Metadata, Open Graph, Twitter, canonical, `article:published_time`, `modified_time`, `article:author`, `article:section` em `pages/interface/components/Head/index.js:101-155`.
- Matéria monta metadata com título, descrição, imagem, URL, autor, seção (`[username]/[slug]/index.public.js:456-471`).
- Teste de SEO: `tests/integration/seo.test.js`.
- Lacunas: home não passa `metadata` (`pages/index.public.js:12`), `canonicalUrl` é calculado mesmo sem `canonical` (resultado inválido descartado, `Head/index.js:78,126`), e não há `og:image:alt`/`twitter:image:alt` (`Head/index.js:135-140`).
- `DefaultHead` e `Head` de página coexistem (`Head/index.js:9-21,107-155`), com risco de tags duplicadas.

### Item 8 — Consentimento de cookies (LGPD)

**Status: IMPLEMENTADO**

- Banner e leitura de consentimento: `pages/interface/components/ConsentBanner/index.js`; integração em `pages/_app.public.js:6,25-29,51-52`.
- Analytics só é carregado com consentimento (`pages/_app.public.js:52`).
- Teste unitário: `tests/unit/interface/components/ConsentBanner/index.test.js`.

---

## Fase 1 — Redação (`05-fase-1-redacao.md`)

### Item 1 — Painel editorial com papéis (RBAC)

**Status: NÃO IMPLEMENTADO (produto) / PARCIAL (backend)**

- RBAC: `models/role.js:5-32`; features `reporter/editor/chief_editor/admin`; rota de papéis `pages/api/v1/users/[username]/roles/index.public.js`.
- Fila editorial: `pages/api/v1/editorial/contents/index.public.js:16-54`.
- **Painel não renderiza:** `pages/painel/index.public.js:34` retorna `editorialPanel` (a função), não `<EditorialPanel />`. Além disso, o componente usa `TabNav.Item`, inexistente no `TabNav` de `@tabnews/ui` (base `@primer/react`, que expõe apenas `TabNav.Link` — `node_modules/@primer/react/lib/TabNav/TabNav.d.ts:18-24`).
- `router.replace('/')` é chamado durante o render (`painel/index.public.js:30`) e a página não usa `DefaultLayout`/`Head`.
- O documento marca o item como ✅.

### Item 2 — Fluxo rascunho → revisão → agendado → publicado

**Status: PARCIAL / IMPLEMENTADO COM BUG**

- Transições server-side: `models/content.js:1298-1354`; enforcement para `type='news'` e usuários com `create:content:news`.
- Revisões: snapshot gravado em cada update com `editorId` (`content.js:817-821`), mas **nenhuma rota lê revisões** (`models/revision.js:38` sem chamador).
- **UI sempre publica:** `status: 'published'` fixo (`Content/index.js:378`). Não há botão “salvar rascunho”, “enviar para revisão” nem “agendar”.
- `findEditorialQueue` não retorna `body` (`content.js:1400-1435`), então o revisor não tem o texto para revisar.
- A aba “Publicadas” do painel filtra `status='published'` de uma resposta que, por padrão, só traz `draft/in_review/scheduled` (`editorial/contents/index.public.js:48`; `EditorialPanel/index.js:35-38`) — sempre vazia.

### Item 3 — Home builder (slots de capa)

**Status: PARCIAL**

- DDL + model + API PUT/DELETE com `publish:content`: `infra/migrations/1766000000002_create-home-slots.js`; `models/home-slot.js:87-156`; `pages/api/v1/home-slots/index.public.js:16-29`.
- Home lê hero/highlights e renderiza (`pages/index.public.js:67-94`), com fallback para ranking.
- **Não existe UI de home builder.** `/painel/anuncios` gerencia slots `ad_*`, não hero/highlights editoriais.
- `HeroCard` não recebe título nem link (`pages/index.public.js:22-29`; `HeroCard/index.js:3-51`): a manchete principal não é clicável e o título não aparece.
- `homeSlot.findAll` não filtra `type` (`home-slot.js:32-52`); um anúncio pode ocupar slot editorial se for configurado via API.

### Item 4 — Plantão (breaking)

**Status: PARCIAL**

- Campo, transição e consulta: `models/content.js:551-560,1357-1394`.
- API: `GET /api/v1/home-slots?is_breaking=true` (`home-slots/index.public.js:47-55`), com `LIMIT 5`.
- UI: `BreakingBar` com `aria-live`, dismiss em `sessionStorage` e refresh de 60s (`BreakingBar/index.js:9-70`), montada no `DefaultLayout`.
- Problemas: a home também renderiza uma faixa “Plantão” própria, sem link e com segundo `aria-live` (`pages/index.public.js:13-19`); `content.findBreaking` usa `LIMIT 1` (`content.js:1392`) enquanto a API usa `LIMIT 5` (`home-slot.js:79`); a barra depende de `/home-slots` e esconde falhas silenciosamente.

### Item 5 — Live blog

**Status: PARCIAL**

- Tabela, model e API GET/POST: `infra/migrations/1766000000004_create-live-posts.js`; `models/live-post.js:4-58`; `pages/api/v1/contents/[username]/[slug]/live/index.public.js:16-103`.
- POST exige `review:content`, mas busca o conteúdo apenas por owner+slug, **sem checar status nem vínculo do revisor** (`live/index.public.js:84-89`).
- **O componente público `LiveBlogFeed` existe e não é montado em nenhuma página** (`pages/interface/components/LiveBlogFeed/index.js:7`; export em `TabNewsUI/index.js:70`); não há editor de posts ao vivo.

### Item 6 — Newsletter diária

**Status: PARCIAL**

- Tabela, opt-in/confirm/descadastro: `infra/migrations/1766000000005_create-subscriptions.js`; `models/subscription.js:9-135`; páginas `/newsletter/confirmar` e `/newsletter/descadastrar`; API `subscriptions/index.public.js`.
- Job diário no worker: `jobs/index.js:22-30`; rota de fallback `pages/api/v1/jobs/newsletter-daily/index.public.js`.
- **O formulário `NewsletterForm` não é montado em lugar nenhum** (`NewsletterForm/index.js:6`; export em `TabNewsUI/index.js:71`).
- `frequency` é persistido mas ignorado no envio (`subscription.js:116-135,158-177`); remetente hardcoded (`:166`); token de confirmação não rotaciona (`:50-99`); erros por destinatário são descartados (`:158-176`).

### Item 7 — Web push

**Status: PARCIAL / NÃO VALIDADO**

- Server: `models/push-subscription.js`; rotas `push/subscriptions` e `push/send`; service worker com `push`/`notificationclick` (`public/sw.js:115-164`).
- **VAPID ausente no ambiente** (`NEXT_PUBLIC_VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` com comprimento 0): `sendToAll` retorna `skipped` (`push-subscription.js:110-113`) e o cliente cai em `unsupported`, retornando `null` sem feedback (`PushSubscribe/index.js:26-30,105`).
- UI montada no header com layout de seção (`Header/index.js:141-143`; `PushSubscribe/index.js:107-118`), quebrando o cabeçalho.
- `catch {}` engole falhas e volta ao estado nulo (`PushSubscribe/index.js:71-75`), então o usuário não sabe se inscreveu.
- O estado inicial não consulta `pushManager.getSubscription()`; uma inscrição existente só é descoberta após clique (`PushSubscribe/index.js:20-42`).
- O documento marca o item como ✅.

---

## Fase 2 — Audiência e receita (`06-fase-2-audiencia.md`)

### Item 1 — Follow + feed personalizado

**Status: IMPLEMENTADO (com ressalvas)**

- Migração, model, rotas e UI: `infra/migrations/1766000000008_create-follows.js`; `models/follow.js:1-193`; `pages/api/v1/follows/index.public.js`; `pages/api/v1/feed/index.public.js`; `FollowButton/index.js`; `pages/feed/index.public.js`.
- Feed exclui `ad`, inclui `news`, filtra por follows de usuário/editoria (`models/feed.js:57-81`).
- Ressalvas: `findAllByUserId` sem paginação (`follow.js:71-100`); `isFollowing` exportado sem consumidor; `FollowButton` refaz `GET /follows` por botão e transforma erro em “não segue” (`FollowButton/index.js:29-38`); sem follows, feed vazio por design.

### Item 2 — “Leia também” com fallback

**Status: IMPLEMENTADO**

- `queries/relatedQueries.js:47-164` (mesma seção > tags > score > mais lidos).
- Render em `pages/[username]/[slug]/index.public.js:449-454,109` via `RelatedContent`.
- Só para conteúdo raiz publicado.

### Item 3 — Embed de vídeo seguro

**Status: IMPLEMENTADO**

- Parser e validação: `models/embed.js`; `models/validator.js:1307-1319`.
- Render responsivo/áudio: `pages/interface/components/VideoEmbed/index.js`; usado em `Content/index.js:266-268`.
- Testes: `tests/unit/models/embed.test.js`.

### Item 4 — Slots de anúncio com rótulo

**Status: PARCIAL**

- Model com SQL parametrizado e `type='ad'` fora do ranking: `models/advertisement.js:1-40`; `AdBanner` com rótulo “Publicidade” (`AdBanner/index.js:55-58`); `ContentList` injeta anúncio a cada 5 itens (`ContentList/index.js`, frequência citada no documento).
- Painel de anúncios: `pages/painel/anuncios/index.public.js`.
- Problemas: a página aceita `create:content:news` (`anuncios:11,17`), mas a API de slots exige `publish:content` (`home-slots/index.public.js:20,27`) — usuário vê o formulário e recebe 403; “Desativar” não pede confirmação (`anuncios:219`); `handleRemove` não tem tratamento de erro (`:71-85`); busca e perfil não filtram `type='ad'` (`searchQueries.js:35-43`; `contents/[username]/index.public.js:38-43`).

### Item 5 — Paywall com webhook idempotente

**Status: PARCIAL / IMPLEMENTADO COM BUG DE PRODUTO**

- Entitlements idempotentes por `(provider, provider_ref)`: `infra/migrations/1766000000009_create-entitlements.js`; `models/entitlement.js:42-101`.
- Webhook HMAC com `timingSafeEqual`: `models/billing.js:15-47`; rota `billing/webhook/index.public.js`.
- **Provider único `dev`** concede a entitlement no checkout, sem pagamento (`models/billing.js:11,69-76`), e devolve URL fixa (`:82`).
- **Paywall é client-side:** o HTML sempre contém o texto completo; o corte acontece no cliente e é desativado para User-Agents de bots (`PaywallGate/index.js:6-15,47-49`). Qualquer requisição com UA falsificado recebe o texto inteiro.
- `PlaywallGate` só ativa `kind==='analysis'` (`Content/index.js:272-274`), que a UI não envia.
- `BILLING_WEBHOOK_SECRET` ausente no ambiente → webhook responde 503 (`billing.js:19-30`).
- Página `/assinatura` ativa assinatura via provider dev sem aviso de simulação (`pages/assinatura/index.public.js:24-49`).

### Item 6 — Métricas por editoria/autor

**Status: PARCIAL**

- API e model: `pages/api/v1/analytics/editorial/index.public.js`; `models/editorial-analytics.js:16-124`; degradação `available:false` sem Umami.
- Página: `pages/painel/metricas/index.public.js`.
- Problemas: RBAC da página inclui `create:content:news` (`metricas:10`), mas a API exige `review/publish/manage:sections` (`analytics/editorial:13`) — 403 silencioso; `cacheControl.swrMaxAge(60)` em endpoint autenticado envia `public, s-maxage=60` (`models/cache-control.js:34-40`), permitindo cache de resposta protegida por CDN; a série faz uma chamada ao Umami por conteúdo (até 100 por request, `editorial-analytics.js:55-56,121-124`).

### Item 7 — A/B de títulos desligável

**Status: IMPLEMENTADO**

- Flag `AB_TITLE_PERCENT` (default 0) e hash determinístico: `models/title-variant.js:148-190`.
- Endpoint de configuração: `pages/api/v1/configuration/index.public.js:17`.
- Cliente troca título pós-mount e rastreia clique no Umami: `ContentList/index.js:200-244`.
- Testes: `tests/unit/models/title-variant.test.js`.
- Ressalva de UX/performance: a troca após montagem gera flicker/CLS quando a flag está ligada.

---

## Fase 3 — Escala e confiança (`07-fase-3-escala.md`)

### Item 1 — `pg-boss` com retry e persistência

**Status: IMPLEMENTADO (com ressalva de robustez)**

- Singleton: `infra/queue.js:44-74`; retry 3× backoff 30s→600s; worker `infra/worker.js`; loader de jobs `infra/worker-loader.mjs`.
- Testes: `tests/integration/infra/queue.test.js`, `tests/unit/jobs.test.js` verdes.
- **Ressalva:** se `boss.start()` falhar, `startingPromise` permanece rejeitada para sempre (`queue.js:49-74`); não há reset/retry do singleton, e o processo fica permanentemente sem fila até reiniciar.

### Item 2 — ISR/revalidação

**Status: PARCIAL**

- `getStaticPropsRevalidate`, revalidate na matéria e nas listagens; `infra/revalidation.js`; `no-store` nos 429.
- Publicação via API revalida (`contents/index.public.js:198-200`; `[slug]/index.public.js:188-190`).
- **`publishScheduled` não chama revalidação** (`models/content.js:1447-1486`): matéria agendada publica no banco, mas a página estática pode continuar em cache até o próximo ciclo.
- Endpoint autenticado de métricas com cache público (acima).

### Item 3 — Ingestão deduplicada com `license`

**Status: IMPLEMENTADO (com ressalva operacional)**

- Migração, models de fonte/item/parser e job: `infra/migrations/1766000000011_create-source-feeds.js`; `models/source-feed.js`; `models/ingested-item.js`; `models/feed-parser.js`; `jobs/ingest-feeds.js:15-55`.
- Dedupe por sha256 da URL canônica, licença obrigatória, `enabled=false` ignorado, timeout de 15s e User-Agent identificado (`ingest-feeds.js:12-25`).
- Testes: `feed-parser.test.js`, `ingested-item.test.js`.
- Ressalvas: não há rota/UI para cadastrar/gerenciar fontes; `fetch(feed.url)` segue redirects sem bloqueio de IP privado (mitigado por fonte ser cadastrada por operador); itens ingeridos não têm fluxo editorial de curadoria.

### Item 4 — axe-core sem critical/serious

**Status: IMPLEMENTADO COM LIMITAÇÃO DECLARADA**

- `tests/integration/pages/accessibility.test.js:1-103` roda axe sobre o SSR de home, matéria, `/publicar` e `/painel`.
- A limitação está escrita no próprio teste: jsdom não calcula contraste real e não renderiza conteúdo client-side (`accessibility.test.js:7-13`).
- O teste não cobre o painel em estado montado (justamente onde há o crash) nem o fluxo de push.

### Item 5 — `requestId` + alerta de 5xx

**Status: PARCIAL**

- `X-Request-Id` e log de conclusão em `models/controller.js`; monitor de taxa de erro `infra/error-rate-monitor.js`; alertas `infra/alerts.js`; health-check `jobs/health-check.js`.
- `ALERT_WEBHOOK_URL` ausente no ambiente: alertas viram log de warning — por design, mas sem canal real de operação.
- `assertCronSecret` fail-open (`infra/jobs.js:9-11`) compromete a superfície das rotas de job.

### Item 6 — PWA instalável com push unificado

**Status: IMPLEMENTADO COM RESSALVA**

- SW único com `install/activate/fetch/push/notificationclick` (`public/sw.js:16-164`), manifest, ícones 192/512, `/offline`, registro só em produção (`pages/_app.public.js:34-39`), headers em `next.config.js`.
- `fase-3.test.js` cobre manifest, ícones, sw e `/offline`.
- Ressalva: `networkFirstNavigation` cacheia qualquer navegação autenticada (`sw.js:46-54,107-110`); não há exclusão de rotas de conta/painel nem limpeza no logout. O risco é local (mesmo navegador), mas mantém HTML autenticado em disco/cache.

### Globais da fase

- **Newsletter sem intervenção manual:** job definido (`jobs/index.js:22-30`), porém o worker não está provisionado no deploy (ver `05_AUDITORIA_ARQUITETURAL.md`). O documento já marca ⬜ — correto.
- **Lighthouse ≥ 90:** não medido. O documento marca ⬜ — correto.
