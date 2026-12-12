# P2.1 — Confiança de leitura: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os bugs de leitura da P2.1 (loading real, RBAC, `corrected`, busca, follows, anúncios, metadados e a11y) sem feature nova.

**Architecture:** Correções localizadas nos caminhos de leitura e nas páginas do painel, com testes unitários de componente e um bloco de integração novo para `corrected`/anúncios. Sem migration e sem contrato novo.

**Tech Stack:** Next.js Pages Router, React, SWR, Vitest + Testing Library, node-pg-migrate (não usado aqui), PostgreSQL local.

**Spec:** `docs/superpowers/specs/2026-12-12-p2-1-confianca-de-leitura-design.md`

## Global Constraints

- Idioma de UI e mensagens: PT-BR.
- Não rodar `next dev` neste host (8 GB); validação com `npm run build` + `next start`.
- Integração em 3 blocos (contents / restante da API / infra+models+pages); nunca em um processo só.
- Não rodar `migration:run` durante a suíte de integração.
- Commits locais; **push só com confirmação explícita** do Jonathas.
- Nenhum segredo em log, teste ou documento.

## Review Focus

- Matéria `corrected` acessada por anônimo: deve render 200 com título/corpo e correções, nunca 404/403.
- `POST /follows` disparado após falha do `GET /follows`: não deve existir estado falso "Seguir" que gere 409.
- Anúncio (`type=ad`) em busca/perfil/slot editorial: nunca deve aparecer.
- Página de métricas/anúncios com feature a menos: deve mostrar negação, não tela vazia/403 silencioso.
- Home e matéria sem canonical/alt: HTML não pode conter `undefined` nem `og:image` sem `og:image:alt`.

---

### Task 1: SWR com loading real (BUG-014)

**Files:**

- Modify: `pages/_app.public.js:36,60`
- Modify: `pages/publicar/index.public.js:11-16`
- Test: `tests/unit/pages/publicar/index.test.js` (create)

**Interfaces:**

- Consumes: `useSWR` global sem `fallbackData`.
- Produces: `data` pode ser `undefined`; consumidores usam `data?.body`.

- [ ] **Step 1: Write the failing test**

```js
import { render, screen } from '@testing-library/react';

import Post from 'pages/publicar';

vi.mock('next/router', () => ({ useRouter: () => ({ asPath: '/publicar', push: vi.fn() }) }));
vi.mock('pages/interface', () => ({ useUser: () => ({ user: { username: 'autora' }, isLoading: false }) }));
vi.mock('@/TabNewsUI', () => ({
  Box: ({ children }) => <div>{children}</div>,
  Content: () => <div data-testid="editor" />,
  DefaultLayout: ({ children }) => <div>{children}</div>,
  Flash: ({ children }) => <div role="status">{children}</div>,
  Link: ({ children, href }) => <a href={href}>{children}</a>,
}));

describe('Publicar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renderiza o editor enquanto o SWR ainda não tem dados', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );

    render(<Post />);

    expect(screen.getByTestId('editor')).toBeInTheDocument();
    expect(screen.queryByText(/primeiro conteúdo/i)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/pages/publicar/index.test.js`
Expected: FAIL — `Cannot destructure property 'body' of 'data' as it is undefined`.

- [ ] **Step 3: Implement**

In `pages/_app.public.js`: delete `const fallbackData = ...` and change `<SWRConfig value={{ fetcher: SWRFetcher, fallbackData }}>` to `<SWRConfig value={{ fetcher: SWRFetcher }}>`.

In `pages/publicar/index.public.js`:

```js
const { data: contentsData } = useSWR(user ? `/api/v1/contents/${user.username}?strategy=new&per_page=1` : null, {
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
});
const contents = contentsData?.body;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/pages/publicar/index.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/_app.public.js pages/publicar/index.public.js tests/unit/pages/publicar/index.test.js
git commit -m "fix(swr): remove fallbackData global e restaura loading real (BUG-014)"
```

---

### Task 2: RBAC de página igual ao da API (BUG-016/017)

**Files:**

- Modify: `pages/painel/metricas/index.public.js:10`
- Modify: `pages/painel/anuncios/index.public.js:11`
- Test: `tests/unit/pages/painel-metricas.test.js` (create)
- Test: `tests/unit/pages/painel-anuncios.test.js` (create)

**Interfaces:**

- Consumes: `user.features` do `useUser`.
- Produces: negação renderizada quando a feature da API não existe.

- [ ] **Step 1: Write the failing tests**

`tests/unit/pages/painel-metricas.test.js`:

```js
import { render, screen } from '@testing-library/react';

import MetricasPage from 'pages/painel/metricas';

vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@tabnews/ui', () => ({ Select: () => null }));
vi.mock('@/Charts', () => ({ BarChart: () => null }));
vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { features: ['create:content:news'] }, isLoading: false }),
}));
vi.mock('@/TabNewsUI', () => {
  const Passthrough = ({ children }) => <div>{children}</div>;
  const FormControl = Passthrough;
  FormControl.Label = Passthrough;
  return {
    Box: Passthrough,
    Button: Passthrough,
    DefaultLayout: Passthrough,
    Flash: Passthrough,
    FormControl,
    Heading: Passthrough,
    Link: Passthrough,
    Text: Passthrough,
    TextInput: () => null,
  };
});

it('nega métricas para quem só pode criar notícia', () => {
  render(<MetricasPage />);
  expect(screen.getByText(/não possui permissão para acessar as métricas/i)).toBeInTheDocument();
});
```

`tests/unit/pages/painel-anuncios.test.js`: same skeleton, importing `AnunciosPage from 'pages/painel/anuncios'`, mock `pages/interface` with `createErrorMessage: () => ''`, and assert `/não possui permissão para gerenciar anúncios/i`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/pages/painel-metricas.test.js tests/unit/pages/painel-anuncios.test.js`
Expected: FAIL — a tela de gestão renderiza (sem negação) para `create:content:news`.

- [ ] **Step 3: Implement**

- `metricas`: `const EDITORIAL_FEATURES = ['review:content', 'publish:content', 'manage:sections'];` (comentário: espelha `pages/api/v1/analytics/editorial`).
- `anuncios`: `const AD_FEATURES = ['publish:content'];` e `canManage = user?.features?.some((f) => AD_FEATURES.includes(f));` (espelha PUT/DELETE de `home-slots`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/pages/painel-metricas.test.js tests/unit/pages/painel-anuncios.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/painel/metricas/index.public.js pages/painel/anuncios/index.public.js tests/unit/pages/painel-metricas.test.js tests/unit/pages/painel-anuncios.test.js
git commit -m "fix(rbac): páginas de métricas e anúncios exigem a feature da API (BUG-016/017)"
```

---

### Task 3: `corrected` continua público — núcleo (BUG-018)

**Files:**

- Create: `tests/integration/api/v1/contents/corrected.test.js`
- Modify: `models/authorization.js:231`
- Modify: `models/content.js:1129`
- Modify: `pages/api/v1/contents/[username]/[slug]/index.public.js:46`
- Modify: `pages/api/v1/contents/[username]/[slug]/corrections/index.public.js:42,83`
- Modify: `pages/api/v1/contents/[username]/index.public.js:41`

**Interfaces:**

- Consumes: `content.findTree`, `content.findOne` com `status` array (`= ANY`).
- Produces: `PUBLIC_READ_STATUSES` conceitual `['published', 'corrected']` como literal em cada query.

- [ ] **Step 1: Write the failing integration test**

```js
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

describe('Conteúdo corrigido continua público', () => {
  test('PATCH para corrected mantém página, API, lista e correções acessíveis', async () => {
    const builder = new RequestBuilder('/api/v1/contents');
    const user = await builder.buildUser({ with: ['create:content:news', 'publish:content'] });

    const { responseBody: content } = await builder.post('', {
      title: 'Matéria corrigida segue no ar',
      body: 'Corpo visível mesmo após a correção.',
      type: 'news',
      status: 'published',
    });

    const { response: patchResponse, responseBody: patched } = await builder.patch(
      `/${user.username}/${content.slug}`,
      { status: 'corrected' },
    );

    expect(patchResponse.status).toBe(200);
    expect(patched.status).toBe('corrected');

    const page = await fetch(`${orchestrator.webserverUrl}/${user.username}/${content.slug}`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Corpo visível mesmo após a correção.');

    const api = await builder.get(`/${user.username}/${content.slug}`);
    expect(api.response.status).toBe(200);
    expect(api.responseBody.body).toContain('Corpo visível mesmo após a correção.');

    const list = await builder.get(`/${user.username}`);
    expect(list.response.status).toBe(200);
    expect(list.responseBody.some((item) => item.id === content.id)).toBe(true);

    const correction = await builder.post(`/${user.username}/${content.slug}/corrections`, {
      text: 'Correção registrada após a publicação.',
    });
    expect(correction.response.status).toBe(201);

    const corrections = await builder.get(`/${user.username}/${content.slug}/corrections`);
    expect(corrections.response.status).toBe(200);
    expect(corrections.responseBody).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run --project integration tests/integration/api/v1/contents/corrected.test.js`
Expected: FAIL — página/API/correções respondem 404 após `corrected`.

- [ ] **Step 3: Implement**

- `models/authorization.js`: `if (!['published', 'corrected'].includes(output.status) && user.id !== output.owner_id)`.
- `models/content.js` `findTree` queryTree: `contents.status IN ('published', 'corrected')`. (Children/comments continuam `published`.)
- `[slug]/index.public.js` GET: `status: ['published', 'corrected']`.
- `corrections/index.public.js` GET: `status: ['published', 'corrected']`; POST lookup: `status: ['draft', 'published', 'corrected']`.
- `[username]/index.public.js` list: `status: ['published', 'corrected']`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run --project integration tests/integration/api/v1/contents/corrected.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add models/authorization.js models/content.js pages/api/v1/contents tests/integration/api/v1/contents/corrected.test.js
git commit -m "fix(content): matéria corrected continua legível e corrigível (BUG-018)"
```

---

### Task 4: `corrected` nas demais leituras públicas (BUG-018, parte 2)

**Files:**

- Modify: `queries/searchQueries.js:36`
- Modify: `queries/rankingQueries.js` (filtros `status = 'published'` de leitura)
- Modify: `queries/relatedQueries.js:38,104,138`
- Modify: `models/content.js` (`findBreaking`)
- Modify: `models/feed.js:69`
- Modify: `models/editorial-page.js:49`
- Modify: `models/sitemap.js`
- Modify: `models/home-slot.js` (`findAll`, `findBreaking`, `set`)
- Modify: `pages/api/v1/contents/index.public.js:55`
- Modify: `pages/api/v1/contents/rss/index.public.js:24`
- Modify: `pages/api/v1/contents/[username]/[slug]/{thumbnail,tabcoins,live}/index.public.js`
- Modify: `pages/index.public.js:94`
- Modify: `pages/pagina/[page]/index.public.js:46`
- Modify: `pages/recentes/pagina/[page]/index.public.js`
- Modify: `pages/[username]/conteudos/[page]/index.public.js`
- Test: `tests/integration/api/v1/contents/corrected.test.js` (extend)

**Interfaces:**

- Consumes: status literal `IN ('published', 'corrected')`.
- Produces: listagens, busca, feed, home e RSS incluem a matéria corrigida.

- [ ] **Step 1: Extend the failing test**

Add to `corrected.test.js`:

```js
test('corrected aparece em lista, busca, RSS e slot de capa', async () => {
  const builder = new RequestBuilder('/api/v1/contents');
  const user = await builder.buildUser({ with: ['create:content:news', 'publish:content'] });

  const { responseBody: content } = await builder.post('', {
    title: 'Corrigida indexada em buscas e listas',
    body: 'Corpo indexável da matéria corrigida.',
    type: 'news',
    status: 'published',
  });

  await builder.patch(`/${user.username}/${content.slug}`, { status: 'corrected' });

  const list = await builder.get('/?strategy=new&per_page=30');
  expect(list.responseBody.some((item) => item.id === content.id)).toBe(true);

  const search = await builder.get(`/../search?q=indexada`);
  expect(search.responseBody.some((item) => item.id === content.id)).toBe(true);

  const rss = await fetch(`${orchestrator.webserverUrl}/api/v1/contents/rss`);
  expect(await rss.text()).toContain('Corrigida indexada em buscas e listas');

  const slots = new RequestBuilder('/api/v1/home-slots');
  await slots.buildUser({ with: ['publish:content'] });
  const put = await slots.put({ slot_key: 'highlight_1', content_id: content.id });
  expect(put.response.status).toBe(200);
});
```

Note: `builder` base path `/api/v1/contents`; use absolute request builders for `/api/v1/search` and `/api/v1/home-slots` instead of relative `../`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run --project integration tests/integration/api/v1/contents/corrected.test.js`
Expected: FAIL — list/search/RSS/slot não incluem `corrected`.

- [ ] **Step 3: Implement**

Replace read-only `status = 'published'` / `status: 'published'` with `IN ('published', 'corrected')` / `['published', 'corrected']` in the files above. Do not touch:

- transições (`models/content.js` status map),
- comentários (`children.status = 'published'`),
- `models/reward.js`,
- classificados (`type = 'ad'`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run --project integration tests/integration/api/v1/contents/corrected.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add queries models pages tests/integration/api/v1/contents/corrected.test.js
git commit -m "fix(content): corrected entra em busca, feed, home, RSS e listas (BUG-018)"
```

---

### Task 5: Busca preserva editoria (BUG-025)

**Files:**

- Create: `pages/interface/utils/search-url.js`
- Create: `tests/unit/interface/utils/search-url.test.js`
- Create: `tests/unit/interface/components/SearchResults/index.test.js`
- Modify: `pages/interface/components/SearchResults/index.js`
- Modify: `pages/busca/index.public.js`

**Interfaces:**

- Produces: `buildSearchUrl(query: string, { section?: string, page?: number } = {}): string`.

- [ ] **Step 1: Write the failing tests**

`search-url.test.js`:

```js
import buildSearchUrl from 'pages/interface/utils/search-url';

it('monta URL com seção e página', () => {
  expect(buildSearchUrl('juros altos', { section: 'economia', page: 2 })).toBe(
    '/busca?q=juros+altos&section=economia&page=2',
  );
});

it('omite seção e página quando ausentes', () => {
  expect(buildSearchUrl('juros')).toBe('/busca?q=juros');
});

it('retorna /busca para termo vazio', () => {
  expect(buildSearchUrl('')).toBe('/busca');
});
```

`SearchResults/index.test.js`: render with `query="juros"`, `section="economia"`, `pagination={{ previousPage: null, nextPage: 2, totalRows: 10 }}`, `contents={[]}`, `isLoading={false}`; assert link "Próximo" href `/busca?q=juros&section=economia&page=2`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/interface/utils/search-url.test.js tests/unit/interface/components/SearchResults/index.test.js`
Expected: FAIL — módulo/URL sem seção.

- [ ] **Step 3: Implement**

```js
// pages/interface/utils/search-url.js
export default function buildSearchUrl(query, { section, page } = {}) {
  const params = new URLSearchParams();
  const trimmed = (query ?? '').trim();

  if (!trimmed) return '/busca';

  params.set('q', trimmed);
  if (section) params.set('section', section);
  if (page && Number(page) > 1) params.set('page', String(page));

  return `/busca?${params.toString()}`;
}
```

- `SearchResults` recebe `section` e usa `buildSearchUrl(query, { section, page })`.
- `/busca` usa `buildSearchUrl(trimmedTerm, { section: sectionSlug })` no submit e passa `section={sectionSlug}` ao componente.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/interface/utils/search-url.test.js tests/unit/interface/components/SearchResults/index.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/interface/utils/search-url.js pages/interface/components/SearchResults/index.js pages/busca/index.public.js tests/unit/interface/utils/search-url.test.js tests/unit/interface/components/SearchResults/index.test.js
git commit -m "fix(busca): preserva editoria na paginação e no novo submit (BUG-025)"
```

---

### Task 6: FollowButton sem estado falso (BUG-026)

**Files:**

- Modify: `pages/interface/components/FollowButton/index.js`
- Create: `tests/unit/interface/components/FollowButton/index.test.js`

**Interfaces:**

- Produces: estados `loadError` (string|null) e `statusAttempt` (number); botão desabilitado quando estado é desconhecido.

- [ ] **Step 1: Write the failing test**

```js
import { fireEvent, render, screen } from '@testing-library/react';

import FollowButton from 'pages/interface/components/FollowButton';

vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn(), asPath: '/' }) }));
vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { id: 'user-1' }, isLoading: false }),
}));

it('falha do GET /follows não vira "Seguir" e oferece retry', async () => {
  const fetchMock = vi.fn(() => Promise.reject(new Error('offline')));
  vi.stubGlobal('fetch', fetchMock);

  render(<FollowButton targetType="user" targetId="user-2" targetName="Ana" />);

  expect(await screen.findByText(/não foi possível verificar/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Seguir Ana/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Tentar novamente/ })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
  expect(fetchMock).toHaveBeenCalledTimes(2);

  vi.unstubAllGlobals();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/interface/components/FollowButton/index.test.js`
Expected: FAIL — não há mensagem/retry; botão fica "Seguir" habilitado.

- [ ] **Step 3: Implement**

- `loadError` separado de `actionError`.
- No `GET /follows`: se `!response.ok` → `throw new Error('Não foi possível verificar se você segue...')`.
- `catch` do carregamento: `setLoadError(mensagem)` e **não** setar `isFollowing`.
- Flash com `loadError` + `Button size="small" onClick={() => { setLoadError(null); setStatusAttempt((n) => n + 1); }}` `Tentar novamente`.
- Efeito depende de `statusAttempt`.
- `isBusy` continua incluindo `isFollowing === null`, então não há clique falso.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/interface/components/FollowButton/index.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/interface/components/FollowButton/index.js tests/unit/interface/components/FollowButton/index.test.js
git commit -m "fix(follows): erro de leitura não vira estado 'não segue'; retry explícito (BUG-026)"
```

---

### Task 7: Anúncio fora de busca, perfil e slot editorial (BUG-027)

**Files:**

- Modify: `queries/searchQueries.js:35-43`
- Modify: `models/home-slot.js` (`findAll`, `findBreaking`, `set`)
- Modify: `pages/api/v1/contents/[username]/index.public.js:36-46`
- Test: `tests/integration/api/v1/contents/p2-1-ads.test.js` (create)

**Interfaces:**

- Produces: `homeSlot.set` rejeita `ad` em slot editorial e conteúdo comum em slot `ad_*` (422).

- [ ] **Step 1: Write the failing test**

```js
import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
}, 60000);

test('anúncio não vaza em perfil, busca nem slot editorial', async () => {
  const builder = new RequestBuilder('/api/v1/contents');
  const user = await builder.buildUser({ with: ['create:content:news', 'publish:content'] });

  const editorial = await orchestrator.createContent({
    owner_id: user.id,
    title: 'Conteúdo orgânico visível',
    body: 'Corpo orgânico.',
    status: 'published',
    type: 'news',
  });

  const ad = await orchestrator.createContent({
    owner_id: user.id,
    title: 'Anúncio que não deve vazar',
    body: 'Corpo patrocinado.',
    status: 'published',
    type: 'ad',
  });

  const profile = await builder.get(`/${user.username}?per_page=30`);
  const profileIds = profile.responseBody.map((item) => item.id);
  expect(profileIds).toContain(editorial.id);
  expect(profileIds).not.toContain(ad.id);

  const search = new RequestBuilder('/api/v1/search?q=vazar');
  const { responseBody: searchResults } = await search.get();
  expect(searchResults.some((item) => item.id === ad.id)).toBe(false);

  const slots = new RequestBuilder('/api/v1/home-slots');
  await slots.buildUser({ with: ['publish:content'] });
  const editorialSlot = await slots.put({ slot_key: 'hero', content_id: ad.id });
  expect(editorialSlot.response.status).toBe(422);

  const adSlot = await slots.put({ slot_key: 'ad_home_top', content_id: ad.id });
  expect(adSlot.response.status).toBe(200);

  const readSlots = await slots.get();
  expect(readSlots.responseBody.some((slot) => slot.content.id === ad.id)).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run --project integration tests/integration/api/v1/contents/p2-1-ads.test.js`
Expected: FAIL — perfil/busca retornam o anúncio e `hero` aceita `ad`.

- [ ] **Step 3: Implement**

- `searchQueries`: `AND contents.type <> 'ad'`.
- `[username]/index.public.js`: `type: ['content', 'news']` no `where`.
- `home-slot.set`: após `contentFound`, exigir coerência:
  - `slot_key.startsWith('ad_')` → `contentFound.type === 'ad'`;
  - caso contrário → `contentFound.type !== 'ad'`;
  - erro `ValidationError` 422 com `errorLocationCode: 'MODEL:HOME_SLOT:SET:SLOT_CONTENT_TYPE_MISMATCH'`.
- `home-slot.findAll/findBreaking`: `contents.type <> 'ad'` (findBreaking nunca anúncio; findAll editorial filtra na leitura, mas `ad_*` precisa aparecer: **não** filtre `ad` em `findAll`; o filtro de tipo no `set` já impede mistura. Mantenha `findAll` como está e só adicione o guard no `set`.)

Correção do desenho acima: **não** adicionar `type <> 'ad'` em `findAll` (os slots `ad_*` são lidos por ele). O vazamento de home-slot é impedido no `set`. `findBreaking` recebe `type <> 'ad'`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run --project integration tests/integration/api/v1/contents/p2-1-ads.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add queries/searchQueries.js models/home-slot.js pages/api/v1/contents/[username]/index.public.js tests/integration/api/v1/contents/p2-1-ads.test.js
git commit -m "fix(ads): anúncio fora de busca/perfil e slots editoriais coerentes (BUG-027)"
```

---

### Task 8: Metadados e canonical (BUG-036/037)

**Files:**

- Modify: `pages/interface/components/Head/index.js`
- Modify: `pages/index.public.js`
- Modify: `pages/[username]/[slug]/index.public.js:456-472`
- Test: `tests/unit/interface/components/Head/index.test.js`
- Test: `tests/unit/pages/home/index.test.js` (create)

**Interfaces:**

- Produces: `metadata.image_alt?: string`; `canonicalUrl` só existe quando `canonical` é fornecido.

- [ ] **Step 1: Write the failing tests**

Add to Head test:

```js
it('não emite canonical "undefined" quando não há canonical', () => {
  const { container } = render(<Head metadata={{ title: 'Página' }} />);
  expect(container.querySelector('link[rel="canonical"]')).toBeNull();
  expect(container.innerHTML).not.toContain('undefined');
});

it('emite og:image:alt e twitter:image:alt', () => {
  const { container } = render(
    <Head metadata={{ title: 'Matéria', image: 'https://x/imagem.png', image_alt: 'Foto da fachada' }} />,
  );
  expect(container.querySelector('meta[property="og:image:alt"]').getAttribute('content')).toBe('Foto da fachada');
  expect(container.querySelector('meta[name="twitter:image:alt"]').getAttribute('content')).toBe('Foto da fachada');
});

it('emite article:section mesmo sem author', () => {
  const { container } = render(<Head metadata={{ title: 'Editoria', section: 'economia' }} />);
  expect(container.querySelector('meta[property="article:section"]')).not.toBeNull();
});
```

Home test: mock `DefaultLayout` to capture `metadata`, mock `HeroCard/ContentList/AdBanner`, render `<Home heroContent={null} highlights={[]} ranking={[]} />`, assert metadata has `title`, `description`, `canonical: '/'`, `image_alt`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/interface/components/Head/index.test.js tests/unit/pages/home/index.test.js`
Expected: FAIL — canonical `hostundefined`, sem `og:image:alt`, section depende de author, home sem metadata.

- [ ] **Step 3: Implement**

- `Head`:
  ```js
  const canonicalUrl = canonical
    ? canonical.startsWith('http')
      ? canonical
      : `${webserverHost}${canonical}`
    : undefined;
  ```
  - `{canonical && canonicalUrl && <link ...>}`
  - `{image && image_alt && <meta property="og:image:alt" ... />}` + twitter.
  - mover `{section && <meta property="article:section" ... />}` para fora do bloco `author`.
- `pages/index.public.js`: metadata com título/descrição próprios, `canonical: '/'`, `image: `${webserver.host}/default-image-share.png``, `image_alt: 'TabNews'`(importar`webserver`).
- `[slug]`: `image_alt: secureContentFound.hero_image_alt ?? secureContentFound.title ?? secureContentFound.owner_username`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/interface/components/Head/index.test.js tests/unit/pages/home/index.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/interface/components/Head/index.js pages/index.public.js "pages/[username]/[slug]/index.public.js" tests/unit/interface/components/Head/index.test.js tests/unit/pages/home/index.test.js
git commit -m "fix(seo): canonical válido, og:image:alt e metadata da home (BUG-036/037)"
```

---

### Task 9: Acessibilidade (BUG-038/039/040)

**Files:**

- Create: `tests/unit/interface/components/ReadTime/index.test.js`
- Create: `tests/unit/interface/components/DefaultLayout/index.test.js`
- Modify: `tests/unit/interface/components/Pagination/index.test.js`
- Modify: `pages/interface/components/ReadTime/index.js`
- Modify: `pages/interface/components/Pagination/index.js`
- Modify: `pages/interface/components/DefaultLayout/index.js`

- [ ] **Step 1: Write the failing tests**

ReadTime:

```js
import { render } from '@testing-library/react';

import ReadTime from 'pages/interface/components/ReadTime';

it('conta palavras acentuadas como palavras', () => {
  const text = Array.from({ length: 260 }, () => 'coração').join(' ');
  const { container } = render(<ReadTime text={text} />);
  expect(container.textContent).toBe('1 min de leitura');
});
```

Pagination (add):

```js
it('anuncia itens desabilitados e a região de navegação', () => {
  const { getByText, getByRole } = render(<Pagination basePath="/pagina" />);
  expect(getByRole('navigation', { name: /paginação/i })).toBeInTheDocument();
  expect(getByText('Anterior').closest('[aria-disabled="true"]')).not.toBeNull();
  expect(getByText('Próximo').closest('[aria-disabled="true"]')).not.toBeNull();
});
```

DefaultLayout (mock `@tabnews/ui`, `@/TabNewsUI`, `pages/interface`):

```js
it('oferece skip link e alvo no main', () => {
  render(
    <DefaultLayout>
      <p>conteúdo</p>
    </DefaultLayout>,
  );
  expect(screen.getByRole('link', { name: /pular para o conteúdo/i })).toHaveAttribute('href', '#conteudo');
  expect(document.querySelector('main#conteudo')).not.toBeNull();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/interface/components/ReadTime tests/unit/interface/components/Pagination tests/unit/interface/components/DefaultLayout`
Expected: FAIL — 2 min para 260 “coração”, sem nav/aria-disabled, sem skip link.

- [ ] **Step 3: Implement**

- `ReadTime`: `const wordsQuantity = text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;`
- `Pagination`: `<Box as="nav" aria-label="Paginação" ...>`; nos dois `Text` desabilitados: `role="link" aria-disabled="true"`.
- `DefaultLayout`: skip link absoluto, visível em `:focus`, antes do `Header`; `<Box as="main" id="conteudo" tabIndex={-1} ...>`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/interface/components/ReadTime tests/unit/interface/components/Pagination tests/unit/interface/components/DefaultLayout`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pages/interface/components/ReadTime pages/interface/components/Pagination pages/interface/components/DefaultLayout tests/unit/interface/components
git commit -m "fix(a11y): skip link, paginação anunciada e ReadTime com acentos (BUG-038/039/040)"
```

---

### Task 10: Validação final

- [ ] **Step 1: Lint**

Run: `npm run lint`
Expected: 0 erros, 0 warnings.

- [ ] **Step 2: Unit**

Run: `npx vitest run --project unit`
Expected: todos passam (baseline 299 + novos).

- [ ] **Step 3: Build**

Run: `$env:NEXT_BUILD_CPUS='1'; npm run build`
Expected: `✓ Compiled successfully`; 50+ páginas.

- [ ] **Step 4: Integração em 3 blocos**

Run:

1. `npx vitest run --project integration tests/integration/api/v1/contents`
2. `npx vitest run --project integration tests/integration/api/v1 --exclude "tests/integration/api/v1/contents/**"`
3. `npx vitest run --project integration tests/integration/infra tests/integration/models tests/integration/pages`

Expected: blocos verdes, sem regressão sobre o baseline de 659.

- [ ] **Step 5: Smoke**

`npx next start` + `GET /`, `/busca`, `/painel`, `/api/v1/status` = 200; matéria `corrected` = 200.

- [ ] **Step 6: Registrar no plano de correção e commitar docs**

Atualizar `docs/audit/09_PLANO_DE_CORRECAO.md` com o resultado da P2.1; commit `docs(audit): registra execução da P2.1`.

## Self-Review

- **Cobertura da spec:** BUG-014 → Task 1; BUG-016/017 → Task 2; BUG-018 → Tasks 3/4; BUG-025 → Task 5; BUG-026 → Task 6; BUG-027 → Task 7; BUG-036/037 → Task 8; BUG-038/039/040 → Task 9; BUG-015 → já corrigido, sem código. Paywall/2FA/P2.2 fora, conforme spec.
- **Tipos/assinaturas:** `buildSearchUrl(query, { section, page })` usado por SearchResults e /busca; `image_alt` consistente em Head/home/matéria.
- **Proporção:** plano com assinaturas, valores e testes; sem transcrição de corpos de página.
