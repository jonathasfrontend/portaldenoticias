# Design P2.2 — Recursos editoriais sem UI (correções, live blog, newsletter, editorias/tags)

**Data:** 12/12/2026 · **Status:** aguardando aprovação do Jonathas
**Base:** branch `fase-2` (P0/P1/P2.1 concluídas) · Auditoria de referência: `docs/audit/02_FUNCIONALIDADES_PENDENTES.md`

## 1. Intenção e porquê

Dar interface às funcionalidades de redação que o backend já entrega. O painel de revisão (P1) e o editor editorial (P0) existem, mas os recursos periféricos — correções, live blog, newsletter, gestão de editorias e tags — não são acessíveis pela UI, ou são acessíveis sem proteção. Missão declarada pelo Jonathas: "faça todas as funcionalidades" do escopo, terminando só quando tudo estiver implementado.

## 2. Descobertas do recon (estado real em 12/12)

A auditoria de 11/12 está defasada em pontos-chave. O estado verificado no código hoje:

**Já implementado — nada a fazer:**

- **MISS-002/003 (campos editoriais + `type=news` no editor):** completos desde a P0 (`8c7ecda`). O `EditMode` de `Content/index.js` tem capa, alt, legenda, crédito, subtítulo, resumo, editoria (`EditorialSectionField`), `kind`, breaking, prioridade, checkbox `type=news`, botões "Salvar rascunho" / "Enviar para revisão" / "Agendar publicação". A fila editorial (`findEditorialQueue`) filtra `type='news'` + `status IN (draft, in_review, scheduled)` e devolve `body` — o painel de revisão tem matéria para revisar quando a redação cria `news`.
- **MISS-012 (backend de correções):** rota `GET/POST /api/v1/contents/[username]/[slug]/corrections` completa, gated por `update:content` sobre o conteúdo (autor ou editor), revalida ISR. Componente `CorrectionBlock` exibe as correções na matéria.
- **MISS-008 (backend/API live blog):** tabela `live_posts`, model, rota `GET/POST .../live`, componente `LiveBlogFeed` completo (form para quem tem `review:content` + feed com polling de 60s).
- **MISS-009 (backend newsletter):** tabela, model, rotas de confirmação/descadastro, job diário no worker, `NewsletterForm` completo (e-mail + frequência).
- **MISS-011 (leitura):** `GET /api/v1/sections`, páginas `/editoria/[slug]` e `/tag/[slug]` com paginação funcionam.
- A feature **`manage:sections` já existe no catálogo** (`models/user-features.js`) mas nenhuma rota a usa.

**O que falta — trabalho real do P2.2:**

| #   | Falta                                                                                                                                                                       | Onde                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | `LiveBlogFeed` nunca é montado em página; não há como marcar uma matéria como cobertura ao vivo                                                                             | `pages/[username]/[slug]`, editor, migration                   |
| 2   | `POST .../live` aceita post em conteúdo de **qualquer dono e qualquer status** (rascunho incluído) — buraco de autorização                                                  | `pages/api/v1/contents/[username]/[slug]/live/index.public.js` |
| 3   | `NewsletterForm` nunca é montado; falhas de envio engolidas (`catch { failed++ }` sem log); job ignora `frequency` (envia semanal igual a diário); remetente fixo no código | `DefaultLayout`, `models/subscription.js`                      |
| 4   | Sem formulário para autor/editor **registrar** correção (só exibição)                                                                                                       | página da matéria                                              |
| 5   | Sem rotas de escrita de editorias (`section.create` só roda em teste); sem UI admin                                                                                         | `pages/api/v1/sections`, `pages/painel`                        |
| 6   | Sem rota de criação de tag nem vínculo conteúdo↔tag (`tag.create`/`addContent` só em teste); página `/tag/[slug]` nunca recebe conteúdo                                    | `pages/api/v1`, editor                                         |

## 3. Objetivos

1. Matéria marcada como cobertura ao vivo renderiza `LiveBlogFeed` com editor funcionando para a redação.
2. Newsletter assinável de qualquer página pública; job diário respeita frequência e não engole erros.
3. Autor/editor registra correção pela própria página da matéria; bloco público exibe na hora (revalidação ISR já existe).
4. Editor-chefe cria/renomeia/reordena editorias em `/painel/editorias`; editorias criadas aparecem no campo do editor de conteúdo.
5. Redação cria tags e as vincula a matérias; página `/tag/[slug]` lista o que foi vinculado.
6. Live POST não aceita mais post em conteúdo de terceiro fora do formato editorial.

## 4. Não-objetivos (desta fase)

- 2FA, paywall server-side, SEC-010..015, dedup, Lighthouse → **P2.3** (decisão pendente).
- Central de notificações in-app (MISS-007) — conflitante, exige decisão de produto.
- Web push / VAPID (MISS-006) — depende de credencial externa.
- Upload de imagens — PRD pede URL externa; ausência é correta.
- Excluir editoria (DELETE) — sem soft delete na tabela e com conteúdos vinculados, remoção quebra páginas; fica fora.
- Gestão de papéis (`manage:roles`) — outro escopo.

## 5. Abordagens consideradas

**A. Ativação do live blog — como marcar a matéria:**

- _A1 (escolhida):_ campo novo `is_live` em `contents` (migration aditiva) + checkbox no grupo editorial. Semântica clara: breaking é selo/prioridade, live é **formato da página**. O GET de live posts não muda; a página decide renderizar o feed pelo flag.
- _A2: reusar `is_breaking`._ Zero migration, mas acopla dois conceitos: nem todo plantão é cobertura ao vivo e uma cobertura pode não ser plantão. Rejeitada por sujar semântica que a P2.1 acabou de organizar.
- _A3: montar o feed sempre e esconder quando vazio._ Custo: uma requisição SWR extra em toda matéria + poluição de DOM para 99% das páginas. Rejeitada.

**B. Vínculo de tags ao conteúdo:**

- _B1 (escolhida):_ endpoint dedicado `PUT /api/v1/contents/[username]/[slug]/tags` que substitui o conjunto de vínculos (`tag.create` on-demand + `addContent` + remoção dos que saíram), gated `review:content` + autoria (mesma regra de correção: dono ou `update:content:others`). Não mexe no validator gigante de contents.
- _B2: campo `tags` no payload de POST/PATCH contents._ Menos uma rota, mas mexe no validator/modelo central usado por todo o fluxo de conteúdo, com risco de regressão desnecessário. Rejeitada.

**C. Onde montar a newsletter:**

- _C1 (escolhida):_ rodapé do `DefaultLayout` — visível em toda página pública sem criar rota nova; o componente é autossuficiente (form + feedback).
- _C2: só na home._ Menos alcance, e a home já tem hero/grid/anúncios competindo por espaço. Rejeitada por descoberta de cadastro ser proporcional à exposição.

**D. Autorização das rotas novas:**

- Editorias (criar/renomear/reordenar): `manage:sections` — feature já prevista no catálogo para exatamente isto.
- Criar tag por rota administrativa (`POST /api/v1/tags`): `manage:sections` (taxonomia é decisão de casa). **Criar tag como efeito do vínculo** (PUT de tags): quem passa o gate do PUT cria tags on-demand — o objetivo declarado é "a redação cria tags e as vincula", e editores não têm `manage:sections`.
- Vincular tags a matéria: `review:content` + autoria (mesma regra de quem postaria live).
- Live post: `review:content` **com regra de recurso corrigida** — ver 6.1. Sem esse ajuste, `can(user, 'review:content', resource)` retorna `false` para todos, porque o `switch` de `models/authorization.js` só trata `update:user` e `update:content`.

## 6. Design

### 6.1 Live blog

- Migration aditiva `1766000000013_add_is_live_to_contents`: `ALTER TABLE contents ADD COLUMN is_live BOOLEAN NOT NULL DEFAULT FALSE;`
- Model `content.js`: `is_live` entra no insert/update/select, validado como boolean opcional. Gate: campo base de `create:content`/`update:content` no `filterInput` (não exige `publish:content` como `is_breaking`), com o validator rejeitando `is_live: true` quando `type !== 'news'` — só a redação cria `news`, o que fecha o campo para usuário comum sem tocar no `can()`.
- Editor: checkbox "Cobertura ao vivo" no grupo editorial (visível para `canEditEditorial`); payload envia `is_live` como os outros campos restritos.
- Página da matéria (`[username]/[slug]/index.public.js`): quando `content.is_live` e status `published|corrected`, renderiza `<LiveBlogFeed content={...} />` após o corpo; `CorrectionBlock` e demais blocos não mudam.
- **Fix de autorização no POST live:** hoje o POST usa `canRequest('review:content')` (sem recurso) e aceita post em conteúdo de **qualquer dono e qualquer status**. O POST passa a exigir, além de existir:
  1. `contentFound.type === 'news'` (formato editorial);
  2. `contentFound.status IN ('published','corrected')`;
  3. `authorization.can(user, 'review:content', contentFound)` — para isso, `can()` ganha um case novo:
     `case 'review:content': return (resource?.owner_id && user.id === resource.owner_id) || user.features.includes('review:content');`
     Efeito: editor/chefe (feature) e o **repórter dono da matéria** (que não tem `review:content`, mas é o autor) podem postar; repórter na matéria de terceiro é bloqueado. Chamadas existentes de `can(user, 'review:content')` sem recurso não mudam de valor (o check de feature no topo do `can()` permanece).
  - Violação: 403 com mensagem clara. GET permanece público (status `published|corrected` já filtrado).

### 6.2 Newsletter

- `DefaultLayout` monta `<NewsletterForm />` no rodapé, após o conteúdo, em todas as páginas públicas.
- `models/subscription.js`:
  - falha de envio individual: logar com `logger` (níveis warn/error), e-mail **mascarado** (`u***@dominio`), e o erro real no payload do log — sem `catch {}` vazio;
  - job respeita `frequency`: `daily` (e `frequency` nulo/ausente) todo dia; `weekly` só roda na segunda-feira, com **janela de 7 dias** na query (`published_at >= NOW() - INTERVAL '7 days'`) e assunto "Resumo semanal do TabNews" — não reenvia os mesmos 10 do dia. Dia da semana avaliado em UTC (`getUTCDay() === 1`), decisão registrada: simples e determinístico; desvio máximo de 3h para o fuso de Brasília;
  - remetente via `process.env.NEWSLETTER_FROM` com fallback ao valor atual (`TabNews <contato@tabnews.com.br>`); documentar no `.env.example` (nome só, sem segredo).
- Form continua como está (já validado); teste de UI verifica montagem no layout.

### 6.3 Correções

- Componente novo `CorrectionForm` (`pages/interface/components/CorrectionForm/`): textarea + botão "Registrar correção", POST `.../corrections`, sucesso → atualiza o bloco (mutate SWR ou callback) e Flash de confirmação; erro → mensagem do servidor.
- Visibilidade na página da matéria: usuário é dono do conteúdo **ou** tem `update:content:others` (mesma regra que a API impõe; a UI só espelha o gate).
- `CorrectionBlock` continua imutável; `CorrectionForm` fica posicionado junto a ele (abaixo), apenas quando a matéria é raiz e status `published|corrected|draft`.

### 6.4 Editorias

- Rotas novas em `pages/api/v1/sections/`:
  - `POST /api/v1/sections` — `{ slug?, name, position?, parent_id? }`; slug gerado do nome quando ausente; gated `manage:sections`;
  - `PATCH /api/v1/sections/[id]` — **slug imutável** (é a identidade das URLs `/editoria/[slug]`, sem redirect previsto); aceita `name`, `position` e `parent_id`; gated `manage:sections`.
- Página nova `/painel/editorias` (mesmo padrão de `/painel/anuncios`): lista com `findAll` (SWR), form de criação (nome + posição opcional + pai opcional), edição inline de nome/posição. Gate de página = feature `manage:sections` (padrão das outras páginas do painel).
- O `EditorialSectionField` do editor já consome `GET /sections` — editorias criadas aparecem automaticamente.

### 6.5 Tags

- Rota nova `pages/api/v1/tags/index.public.js`: `POST /api/v1/tags` `{ name, slug? }` — cria se não existir (findOneBySlug antes), gated `manage:sections`; `GET /api/v1/tags` (lista para o campo do editor), público.
- Rota nova `pages/api/v1/contents/[username]/[slug]/tags/index.public.js`:
  - `GET` — tags do conteúdo (público; prefill do editor);
  - `PUT` — `{ tags: string[] }` (nomes ou slugs). Semântica: substitui o conjunto — cria tags novas **on-demand** (slugificado, dedupe por slug; o autor do vínculo não precisa de `manage:sections`), `addContent` para as que entram, remove vínculos que saíram (`content_tags` delete). Gate: `review:content` + (dono ou `update:content:others`), via o case novo do `can()`.
- Model `tag.js` ganha: `findAll`, `findAllByContentId`, `removeContents(contentId, keepTagIds)` (delete de vínculos que não estão na lista).
- Editor: campo "Tags" (TextInput, nomes separados por vírgula) no grupo editorial para `canEditEditorial`, **prefill via GET do conteúdo**; no submit faz o PUT de tags após o PATCH do conteúdo (ou na criação, depois do POST).
- Página `/tag/[slug]` já lista — passa a funcionar com dados reais.

### 6.6 Testes

- **unit/ui:** NewsletterForm no DefaultLayout; CorrectionForm (render + submit + erro); campo de tags no EditMode; checkbox is_live; página `/painel/editorias` (gate + render).
- **integração:** live POST autorizado/negado (matéria de terceiro não-news → 403; rascunho → 403; news publicada pelo editor → 201; **repórter dono da própria news publicada → 201**; repórter na matéria de terceiro → 403); sections POST gated (sem feature → 403; slug duplicado → 422) e PATCH com slug imutável (ignora/rejeita troca de slug); tags POST gated; GET de tags do conteúdo; PUT de tags substitui vínculos (add + remove) e cria tags on-demand para editor sem `manage:sections`; PATCH de `is_live` só para quem pode publicar/editar raiz; `/api/v1/tags` GET público; case novo do `can()` sem regressão nos checks existentes de `review:content` sem recurso.
- **Build + smoke** das páginas tocadas (`/`, matéria, `/painel/editorias`).

### 6.7 Riscos e restrições

- Migration **aditiva** (uma coluna booleana com default) — sem risco de dado; rodar primeiro no Postgres local, depois Neon com `ALLOW_REMOTE_DATABASE=true` (autorização já dada).
- `DefaultLayout` é usado em quase tudo — a newsletter no rodapé aparece até no painel; aceitável (formulário é inofensivo), validado no smoke.
- Todas as features usadas já existem no catálogo (`manage:sections`, `review:content`, `update:content:others`) — sem migration de features.
- Nada disto exige segredo novo; `NEWSLETTER_FROM` é config pública (nome do remetente).

## 7. O que fica a cargo do implementador

Ordem de implementação, padrões de rota/validator/autorização existentes, estilo dos componentes (Primereact-like `TabNewsUI`), estrutura de testes (`unit` node, `ui` jsdom, `integration` 3 blocos), mensagens de erro no padrão `errorLocationCode`, e o commit semântico por bloco.

---

**Aprovação:** pendente. Após o OK, o plano de implementação (`writing-plans`) cobre a execução até o fim sem novas paradas de decisão, conforme pedido.
