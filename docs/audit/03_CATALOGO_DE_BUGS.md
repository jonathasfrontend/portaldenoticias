# Catálogo de Bugs

Cada achado tem ID estável, severidade e evidência `arquivo:linha`. Severidades: **CRÍTICA** (produto quebrado ou exposição de dados), **ALTA** (feature principal comprometida), **MÉDIA** (degrada experiência ou confiabilidade), **BAIXA** (polimento).

Este catálogo é a fonte canônica de IDs. Documentos de UX, arquitetura, segurança, performance e documentação referenciam estes IDs quando o defeito é o mesmo.

---

## Críticos

### BUG-001 — `/painel` retorna a função do componente, não o painel

- **Severidade:** CRÍTICA
- **Evidência:** `pages/painel/index.public.js:34` — `return editorialPanel;` (sem JSX)
- **Impacto:** React recebe uma função como child e o painel não monta; erro em runtime para todo usuário editorial. O build não detecta porque a página renderiza `Carregando...` no SSG.
- **Correção sugerida (não aplicada):** `return <EditorialPanel />;`

### BUG-002 — `TabNav.Item` não existe no componente exportado

- **Severidade:** CRÍTICA
- **Evidência:** `pages/interface/components/EditorialPanel/index.js:105-109`; `node_modules/@primer/react/lib/TabNav/TabNav.d.ts:18-24` (só `Link`)
- **Impacto:** mesmo com BUG-001 corrigido, `TabNav.Item` é `undefined` e a montagem do painel lança erro — as três abas (Revisão/Agendadas/Publicadas) nunca renderizam.
- **Correção sugerida:** substituir por `TabNav.Link` do Primer ou por `UnderlineNav`/botões próprios.

### BUG-003 — Formulário sempre publica; fluxo editorial inacessível

- **Severidade:** CRÍTICA
- **Evidência:** `pages/interface/components/Content/index.js:377-379` — `status: 'published'` fixo; payload sem campos editoriais (`:377-404`)
- **Impacto:** não há rascunho, revisão nem agendamento; editar matéria em revisão a publica imediatamente; a fila editorial (`type='news'`) nunca recebe conteúdo da UI.
- **Correção sugerida:** ações explícitas de status no editor (salvar rascunho, enviar revisão, publicar, agendar) + campos editoriais (BUG-008).

---

## Altos

### BUG-004 — Fila editorial não retorna `body`

- **Severidade:** ALTA
- **Evidência:** `models/content.js:1400-1435` — SELECT sem `contents.body`
- **Impacto:** revisor não tem o texto no painel; “revisão” vira aprovação às cegas.

### BUG-005 — Fila editorial filtra `type='news'`, que a UI nunca envia

- **Severidade:** ALTA
- **Evidência:** `models/content.js:1435`; `pages/interface/components/Content/index.js:379`
- **Impacto:** fila permanentemente vazia para conteúdo criado pela interface.

### BUG-006 — Aba “Publicadas” sempre vazia

- **Severidade:** ALTA
- **Evidência:** `pages/api/v1/editorial/contents/index.public.js:48` (default `draft,in_review,scheduled`); `EditorialPanel/index.js:35-38`
- **Impacto:** painel não mostra o que a redação já publicou.

### BUG-007 — “Ver matéria” leva a rota pública que exige `published`

- **Severidade:** ALTA
- **Evidência:** `EditorialPanel/index.js:165`; `pages/api/v1/contents/[username]/[slug]/index.public.js:46`
- **Impacto:** revisor recebe 404 ao abrir rascunho/em revisão; rota intermediária seria necessária.

### BUG-008 — Campos editoriais ausentes no editor

- **Severidade:** ALTA
- **Evidência:** `Content/index.js:299-306,377-404` (estado e payload)
- **Impacto:** capa, alt, legenda, crédito, subtítulo, resumo, `section_id`, `kind`, `is_breaking`, `editorial_priority`, `scheduled_at` e `type='news'` inacessíveis pela UI; paywall e selo nunca ativam.

### BUG-009 — Botão de push no header com layout de seção

- **Severidade:** ALTA
- **Evidência:** `pages/interface/components/Header/index.js:141-143`; `PushSubscribe/index.js:107-118` (`as="section"`, `mt:4, p:4, border, width:'100%'`)
- **Impacto:** cabeçalho quebra em todas as páginas autenticadas; o componente também nunca detecta inscrição existente ao montar (BUG-011).

### BUG-010 — Push falha em silêncio

- **Severidade:** ALTA
- **Evidência:** `PushSubscribe/index.js:26-30` (sem VAPID → `unsupported`), `:104-105` (`return null`), `:45-48` (`denied` não renderizado), `:71-72` (`catch {}` → `setStatus(null)`)
- **Impacto:** usuário clica, nada acontece, botão some; nenhum feedback de porquê. No ambiente atual VAPID está ausente, então o comportamento é o padrão.

### BUG-011 — Push não detecta inscrição existente no mount

- **Severidade:** ALTA
- **Evidência:** `PushSubscribe/index.js:6,20-42` — estado inicial `null`; consulta só dentro do clique
- **Impacto:** quem já se inscreveu vê “Ativar notificações” até clicar; sem caminho de descoberta de estado.

### BUG-012 — Agendamento é um no-op

- **Severidade:** ALTA
- **Evidência:** `pages/publicar/index.public.js:19-21` (`handleSchedule` vazio), `:47` (componente); `SchedulePicker/index.js:25`
- **Impacto:** usuário escolhe data, clica em “Agendar”, nada muda; `scheduled_at` nunca chega ao payload.

### BUG-013 — Hero da home sem título e sem link

- **Severidade:** ALTA
- **Evidência:** `pages/index.public.js:22-29`; `pages/interface/components/HeroCard/index.js:3-51` (não recebe `href`/título)
- **Impacto:** a manchete principal não é clicável e nem aparece; o destaque editorial não cumpre função de capa.

### BUG-014 — `fallbackData` global mascara o carregamento

- **Severidade:** ALTA
- **Evidência:** `pages/_app.public.js:22,46` (`{ body: null, headers: {} }` para todo `useSWR`)
- **Impacto:** `isLoading` vem `false` imediatamente; telas mostram “vazio” antes dos dados (busca, moderação, anúncios, métricas, fila).

### BUG-015 — Fetcher descarta o corpo do erro da API

- **Severidade:** ALTA
- **Evidência:** `pages/_app.public.js:13-15` — `throw new Error(response.statusText)`
- **Impacto:** 401/403/422/500 viram “Bad Request/Forbidden” genéricos; componentes não exibem a mensagem real (`createErrorMessage` fica sem contexto).

### BUG-016 — RBAC de página ≠ RBAC de API (métricas)

- **Severidade:** ALTA
- **Evidência:** `pages/painel/metricas/index.public.js:10,16` (aceita `create:content:news`) vs `pages/api/v1/analytics/editorial/index.public.js:13` (exige `review/publish/manage:sections`)
- **Impacto:** repórter vê a página e recebe 403 silencioso nas requisições.

### BUG-017 — RBAC de página ≠ RBAC de API (anúncios)

- **Severidade:** ALTA
- **Evidência:** `pages/painel/anuncios/index.public.js:11,17` vs `pages/api/v1/home-slots/index.public.js:20,27`
- **Impacto:** formulário aparece para quem não pode salvar; erros 403 não são tratados.

### BUG-018 — Status `corrected` remove a matéria da leitura pública

- **Severidade:** ALTA
- **Evidência:** `models/content.js:1302` (transição válida) vs `[username]/[slug]/index.public.js:46`, `corrections/index.public.js:42`, `content.js:1129` (leituras exigem `published`)
- **Impacto:** corrigir uma matéria a tira do ar; correções passam a 404. Ciclo de correção contradiz a política pública.

---

## Médios

### BUG-019 — Painel sem layout, Head ou navegação

- **Evidência:** `pages/painel/index.public.js:8-34`
- **Impacto:** sem header/footer/metadados; página isolada do restante.

### BUG-020 — `router.replace` executado durante o render

- **Evidência:** `pages/painel/index.public.js:30`
- **Impacto:** efeito colateral em render (loop/aviso React); deveria estar em `useEffect`.

### BUG-021 — “Economia” fixo para qualquer conteúdo

- **Evidência:** `EditorialPanel/index.js:144` — `<Text>Economia</Text>`
- **Impacto:** todos os itens da fila aparecem como editoria “Economia”, independente de `section_id`.

### BUG-022 — Plantão duplicado e sem link na home

- **Evidência:** `pages/index.public.js:13-19` (faixa própria, texto puro) + `DefaultLayout/index.js:11` (`BreakingBar`)
- **Impacto:** dois blocos e duas regiões `aria-live` para o mesmo evento; a home não linka a matéria.

### BUG-023 — POST `/live` não valida status nem dono do conteúdo

- **Evidência:** `pages/api/v1/contents/[username]/[slug]/live/index.public.js:84-89`
- **Impacto:** revisor pode postar em rascunho/deletado de terceiros; posts ficam invisíveis na leitura pública.

### BUG-024 — Correções sem formulário na UI

- **Evidência:** API completa (`corrections/index.public.js`), UI só exibe (`CorrectionBlock/index.js:14`); política promete campo (`politica-de-correcoes/index.public.js:22`)
- **Impacto:** correção só via API manual.

### BUG-025 — Busca perde o filtro de editoria

- **Evidência:** `SearchResults/index.js:93-95` (`buildPageUrl` só preserva `q`); `pages/busca/index.public.js:45` (novo submit descarta `section`)
- **Impacto:** paginação e nova busca abandonam a editoria selecionada.

### BUG-026 — Falha do `GET /follows` vira “não segue”

- **Evidência:** `FollowButton/index.js:29-38` (`response.ok ? json() : []`, `catch` → `false`)
- **Impacto:** usuário já seguidor vê botão “Seguir” após erro de rede; clique pode gerar 409.

### BUG-027 — Anúncios vazam em listas públicas

- **Evidência:** `queries/searchQueries.js:35-43` (sem filtro `type`); `pages/api/v1/contents/[username]/index.public.js:38-43`; `models/home-slot.js:32-52` (`findAll` sem filtro de tipo)
- **Impacto:** conteúdo patrocinado aparece em busca, perfil e pode ocupar slot editorial.

### BUG-028 — Header com `minWidth: 'max-content'` e nav sem `aria-label`

- **Evidência:** `Header/index.js:56,58`
- **Impacto:** overflow horizontal em telas estreitas (agravado por BUG-009); leitor de tela anuncia navegação genérica.

### BUG-029 — Falha na fila é indistinguível de fila vazia

- **Evidência:** `EditorialPanel/index.js:19-22,111-117` (sem `error` do SWR)
- **Impacto:** 401/403/500 aparecem como “Nenhum conteúdo na fila”.

### BUG-030 — Fila editorial aceita `status=deleted|firewall`

- **Evidência:** `editorial/contents/index.public.js:48`; `models/validator.js:336`
- **Impacto:** consulta expõe estados operacionais que não deveriam entrar na fila.

### BUG-031 — `SchedulePicker` ignora props de estilo e loading

- **Evidência:** `pages/publicar/index.public.js:47` (`sx` repassado, não espalhado); `SchedulePicker/index.js:5` (`isLoading` nunca fornecido)
- **Impacto:** margem ignorada; botão sem spinner durante o submit.

### BUG-032 — Ações do painel sem estado de carregamento

- **Evidência:** `EditorialPanel/index.js:47-62,150-160`
- **Impacto:** clique duplo dispara PATCH duplicado; sem feedback por linha.

### BUG-033 — Painel com textos em inglês e datas quebradas

- **Evidência:** `EditorialPanel/index.js:60` (status cru), `:142` (`kind` cru), `:140` (`toLocaleString('pt-BR') || 'recentemente'` — fallback nunca ocorre, “Invalid Date”)
- **Impacto:** inconsistência de idioma e data inválida visível.

### BUG-034 — Links internos do painel fazem reload completo

- **Evidência:** `EditorialPanel/index.js:95-96,137,150-160,164` (`<a>`/`Box as="a"` fora do NextLink)
- **Impacto:** perda de SPA; navegação lenta no fluxo editorial.

### BUG-035 — “Desativar” anúncio sem confirmação e sem tratamento de erro

- **Evidência:** `pages/painel/anuncios/index.public.js:219,71-85`
- **Impacto:** clique acidental remove slot; falha de rede não dá feedback.

### BUG-036 — Metadata da home ausente e cálculo de canonical inválido

- **Evidência:** `pages/index.public.js:12` (sem `metadata`); `Head/index.js:78` (`${host}undefined`), `:135-140` (sem `og:image:alt`)
- **Impacto:** home sem título/descrição próprios; cálculo morto; cards sociais sem alt de imagem.

---

## Baixos

### BUG-037 — `article:section` aninhado à condição de autor

- **Evidência:** `Head/index.js:142-147`
- **Impacto:** latente — hoje o autor sempre existe; se um conteúdo sem autor usar metadata, perde a editoria.

### BUG-038 — `ReadTime` ignora acentos

- **Evidência:** `pages/interface/components/ReadTime/index.js:8` (`[^A-Za-z]+`)
- **Impacto:** palavras acentuadas inflam a contagem; “min de leitura” distorcido.

### BUG-039 — Paginação sem `aria-disabled`

- **Evidência:** `Pagination/index.js:19-41` (estado desabilitado é `Text`)
- **Impacto:** leitor de tela não anuncia estado desabilitado.

### BUG-040 — Sem skip link para o `<main>`

- **Evidência:** `DefaultLayout/index.js:10-26`
- **Impacto:** usuários de teclado percorrem header/nav em toda página.

### BUG-041 — `MarkdownViewer`/`MarkdownEditor` chamados como função

- **Evidência:** `pages/interface/components/Markdown/index.js:6-17`
- **Impacto:** funciona por acaso (componentes retornam JSX), mas mistura hooks de componentes externos; viola regras de hooks se ganharem estado.

### BUG-042 — Componentes mortos mantêm API viva sem uso

- **Evidência:** `NewsletterForm/index.js:6`; `LiveBlogFeed/index.js:7`; exports em `TabNewsUI/index.js:70-71`
- **Impacto:** features sem entrada de UI; APIs (`/subscriptions`, live) não exercitadas pelo produto.

### BUG-043 — `HeroCard` usa alt vazio quando falta `hero_image_alt`

- **Evidência:** `HeroCard/index.js:20` (`alt={imageAlt ?? ''}`)
- **Impacto:** com o banco exigindo alt para URL, só afeta dados legados; imagem decorativa sem descrição.

### BUG-044 — Branch `parent_id` do `findTree` usa alias `c` inexistente

- **Evidência:** `models/content.js:1106-1121` (`FROM contents` sem alias, `get_content_balance_credit_debit(c.id)`)
- **Impacto:** SQL quebrado se chamado com `parent_id`; nenhuma rota pública usa essa branch hoje (latente).

### BUG-045 — 404 manual morto na rota de papéis

- **Evidência:** `users/[username]/roles/index.public.js:46-53`; `models/user.js:129-137` (lança `NotFoundError` antes)
- **Impacto:** código inalcançável; sem impacto funcional.

### BUG-046 — Contrato de slots frouxo

- **Evidência:** `home-slot.js:87-156` (`slot_key` string livre, DELETE de slot inexistente retorna 200 com `{slot_key}`); `home-slots/index.public.js:104-117`
- **Impacto:** tipagem fraca e remoções idempotentes silenciosas; sem validação de enum de slots editoriais.

---

## Cross-references

- **Segurança:** os bugs BUG-009/010/011 também aparecem como `UX-001`; a cadeia do paywall é `SEC-001`; jobs públicos é `SEC-004`; cache de métricas é `SEC-005`; TOTP é `SEC-009`; reatribuição de endpoint de push é `SEC-010`.
- **Arquitetura:** BUG-003/005/006/008 ilustram `ARCH-001` (contrato backend↔UI); BUG-016/017 ilustram `ARCH-007`; BUG-044/045/046 são `ARCH`/polimento de contratos.
- **Performance:** BUG-027 impacta ranking/busca; BUG-014/031/032/036 são de UX/CLS.
- **Documentação:** o conjunto de BUG-003/005/006 justifica `DOC-005` (status ✅ superestimado).
