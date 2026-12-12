# P2.1 — Confiança de leitura (design)

**Data:** 12/12/2026
**Escopo aprovado:** primeira passada da P2. Paywall e 2FA ficam para P2.3.
**Base:** `docs/audit/03_CATALOGO_DE_BUGS.md` e `docs/audit/09_PLANO_DE_CORRECAO.md`.

## Intenção

Fechar os bugs de leitura que fazem a interface mentir: estado de carregamento
falso, RBAC divergente entre página e API, matéria corrigida saindo do ar,
filtro de busca perdido, erro de rede virando "não segue", anúncio em lista
pública e metadados/acessibilidade incompletos.

Tudo é correção de comportamento existente, sem feature nova e sem migration.

## Fora de escopo

- Paywall server-side (SEC-001) e Turnstile (SEC-002) — P2.3.
- 2FA (SEC-009 / MISS-010) — P2.3.
- Formulário de correções, live blog, newsletter, editorias/tags — P2.2.
- Limpeza dos componentes mortos (`BUG-042`) — P2.2, quando ganharem entrada.
- Gateway real e deploy do worker — decisão externa do Jonathas.

## Decisões de implementação

### 1. `fallbackData` global (BUG-014)

**Alternativas:** (a) manter o fallback e tentar corrigir `isLoading`; (b) remover
o fallback global e tratar `undefined` em cada consumidor.

**Escolha: (b).** `isLoading` do SWR deriva da ausência de `data`; com fallback
global ele nunca é verdadeiro. O fallback global só existe para evitar
`undefined` em um único consumidor (`/publicar`). Removê-lo restaura o estado
real de carregamento em busca, moderação, anúncios, métricas, fila e feed.
Consumidores com necessidade legítima de render imediato (busca, perfil,
status, moderação, LiveBlogFeed) mantêm fallback **por hook**, onde não
esconde o loading uns dos outros.

Ajuste obrigatório: `pages/publicar/index.public.js` passa a ler
`data?.body` em vez de desestruturar `data` diretamente.

### 2. `corrected` como estado público (BUG-018)

**Alternativas:** (a) parar de usar o status `corrected`; (b) tratar
`corrected` como publicado em toda leitura pública.

**Escolha: (b).** A política pública promete que a matéria corrigida continua
no ar com a nota. `corrected` é um estado de publicação com correção
registrada, não uma despublicação. Aplicamos o predicado
`status IN ('published', 'corrected')` apenas em **caminhos de leitura**:

- `models/authorization.js` (`read:content` não pode mais apagar título/corpo).
- `models/content.js` (`findTree` da página da matéria; `findBreaking`).
- `models/home-slot.js` (`findAll`, `findBreaking`, validação de `set`).
- `models/feed.js`, `models/editorial-page.js`, `models/sitemap.js`.
- `queries/searchQueries.js`, `queries/rankingQueries.js`,
  `queries/relatedQueries.js`.
- Rotas de leitura: conteúdo, thumbnail, tabcoins (POST), correções (GET/POST),
  live (GET), RSS, listas de conteúdo, `recentes/pagina`, home e paginação.
- `getStaticPaths` relevantes (com `fallback: 'blocking'` já existente).

Escritas e transições não mudam. `models/reward.js` fica de fora: distribuição
de TabCoins não é leitura pública.

### 3. RBAC de páginas (BUG-016 / BUG-017)

A página espelha exatamente a feature que a API exige, com comentário apontando
a rota:

- `/painel/metricas`: `['review:content', 'publish:content', 'manage:sections']`.
- `/painel/anuncios`: `publish:content` (PUT/DELETE de `home-slots`).

### 4. Busca preserva editoria (BUG-025)

`SearchResults` recebe `section` opcional e `buildPageUrl(query, section, page)`
inclui `section` quando presente. O submit de `/busca` preserva a `section`
atual da URL. Sem `section`, a URL fica idêntica à de hoje.

### 5. FollowButton não mente em falha (BUG-026)

Falha do `GET /follows`: não define `isFollowing = false`. Mantém estado
desconhecido, desabilita o botão e mostra a mensagem real com ação
"Tentar novamente" (re-executa o efeito). Sem 409 por clique em falso "Seguir".

### 6. Anúncio fora de lista pública (BUG-027)

- `queries/searchQueries.js`: `contents.type <> 'ad'`.
- `models/home-slot.js`: `contents.type <> 'ad'` em `findAll`/`findBreaking`.
- `pages/api/v1/contents/[username]/index.public.js`: `type: ['content', 'news']`.

### 7. Metadados (BUG-036 / BUG-037)

- `Head`: canonical só é calculado/emitido quando existe (`fim do hostundefined`).
- `Head`: novo campo `image_alt`, emitindo `og:image:alt` e `twitter:image:alt`.
- Home passa metadata próprio (título/descrição/imagem/alt/canonical `/`).
- `article:section` sai do bloco condicionado a `author`.
- Página da matéria envia `image_alt` (alt da capa, fallback para o título).

### 8. Acessibilidade (BUG-038 / BUG-039 / BUG-040)

- `ReadTime`: contagem com Unicode (`/[\p{L}\p{N}]+/gu`), acentos não inflam.
- `Pagination`: wrapper `<nav aria-label="Paginação">`; itens desabilitados com
  `role="link"` + `aria-disabled="true"`.
- `DefaultLayout`: skip link "Pular para o conteúdo" (visível no foco) e
  `<main id="conteudo" tabIndex={-1}>`.

### 9. BUG-015

Já corrigido na P0 (`SWRFetcher` preserva `message`/`action`/`error_id`).
Nesta passada apenas confirmamos por teste/leitura; nenhum código novo.

## Testes

- Unit novos/atualizados: `ReadTime` (acentos), `Pagination` (aria-disabled/nav),
  `Head` (canonical ausente, `og:image:alt`, section sem author), `FollowButton`
  (falha de rede não vira "Seguir" e exibe retry), `SearchResults`
  (paginação preserva `section`).
- Integração: matéria `corrected` responde 200 na página/API, correção GET/POST
  funciona e anônimo lê o corpo; busca e perfil não retornam `type=ad`;
  home-slots ignoram anúncio; listas mantêm comportamento atual.
- Regressão: suíte unit completa + integração em três blocos (limite de RAM do
  host) + build.

## Critério de pronto

lint 0 · unit verde · integração em blocos comparada ao baseline (659) ·
build PASS · smoke `/`, `/busca`, `/painel`, matéria corrigida e API de status.
