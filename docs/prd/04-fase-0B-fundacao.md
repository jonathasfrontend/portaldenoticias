# Fase 0B — Fundação editorial

> **Papel:** schema e páginas-base de um portal — editorias, tipo, capa, SEO — antes do workflow da Fase 1.
> **Fonte:** `../relatorio-final-portal-noticias.md` §7 Fase 0B (8 itens) + §8 + §5.2
> **Janela:** dias 8–30 · **Esforço total:** 10–12

---

## Contexto

A Fase 0A consertou o que estava quebrado; esta fase cria o **vocabulário editorial** do portal. Sem editorias (`sections`) e tipo (`kind`), nada da Fase 1 (workflow, home builder, busca) tem em que se apoiar. O relatório §7.2 fixa a ordem: fundação antes de operação.

Decisão de produto incorporada aqui (ver `DESIGN.md`): **imagem de capa por URL externa, sem upload** — ver TRD item 3.

| #   | Item                                           | Por quê              | Esforço |
| --- | ---------------------------------------------- | -------------------- | ------- |
| 1   | Editorias e tags                               | navegação e SEO      | 2–3     |
| 2   | Tipo de conteúdo + selo                        | clareza e confiança  | 1       |
| 3   | Imagem de capa (URL externa), legenda, crédito | cara de portal       | 2       |
| 4   | Subtítulo e resumo                             | listagens ricas      | 1       |
| 5   | Páginas institucionais                         | credibilidade        | 1       |
| 6   | "Atualizado em" + correções                    | transparência        | 1       |
| 7   | SEO jornalístico (JSON-LD + news sitemap)      | Google News/Discover | 1–2     |
| 8   | Consentimento de cookies (LGPD)                | conformidade         | 1       |

---

## TRD

### Item 1 — Editorias e tags

- **DDL:**

```sql
CREATE TABLE sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  parent_id UUID REFERENCES sections(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL
);
CREATE TABLE content_tags (
  content_id UUID NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (content_id, tag_id)
);
ALTER TABLE contents ADD COLUMN section_id UUID REFERENCES sections(id);
```

- **Arquivos:** migration nova em `infra/migrations/`; `models/section.js` e `models/tag.js` (novos); `pages/editoria/[slug].public.js` e `pages/tag/[slug].public.js` (rotas de listagem — contrato: mesmo shape de `ContentList`; sufixo `.public.js` obrigatório, ver `01-arquitetura.md` §6); `pages/interface/components/SectionNav/` (novo, §2.2 de `02-ux-ui.md`).
- **Critérios de aceite:** `GET /editoria/economia` lista só conteúdos da seção; conteúdo sem seção continua publicável (coluna anulável); `SectionNav` renderiza as seções ordenadas por `position`.

### Item 2 — Tipo de conteúdo + selo

- **DDL:**

```sql
ALTER TYPE content_types_enum ADD VALUE IF NOT EXISTS 'news';
ALTER TABLE contents ADD COLUMN kind TEXT
  CHECK (kind IN ('news','analysis','opinion','tutorial'));
```

- **Arquivos:** migration; `models/content.js` (aceitar `type='news'`); `pages/interface/components/EditorialBadge/` (novo).
- **Critérios de aceite:** criar conteúdo com `type: 'news'` funciona; badge renderiza o rótulo do `kind`; valores fora do CHECK são rejeitados com `400`.

### Item 3 — Imagem de capa por URL externa

> **Decisão (DESIGN.md, não-objetivo 1):** sem endpoint de upload, sem bucket, sem tabela de mídia. **`media_assets` é futuro**, registrado em `01-arquitetura.md` §3.3.

- **DDL:**

```sql
ALTER TABLE contents ADD COLUMN hero_image_url TEXT;   -- http/https
ALTER TABLE contents ADD COLUMN hero_image_alt  TEXT;  -- NOT NULL quando hero_image_url presente
ALTER TABLE contents ADD COLUMN caption         TEXT;
ALTER TABLE contents ADD COLUMN credit          TEXT;
```

- **Contratos:** `PATCH /api/v1/contents/[username]/[slug]` passa a aceitar os 4 campos; validação Joi: `hero_image_url` com `uri({ scheme: ['http','https'] })`; `hero_image_alt` obrigatório se `hero_image_url` presente.
- **Justificativa técnica:** o sanitizer do viewer já exige `http`/`https` no `src` (`node_modules/hast-util-sanitize/lib/schema.js:17`) — URL externa passa sem trava nova. O editor ByteMD não tem plugin de upload — nada quebra por omissão.
- **Arquivos:** migration; `models/validator.js` (schema); `pages/interface/components/HeroCard/` (novo, §2.2 de `02-ux-ui.md`); `pages/interface/components/Markdown/Viewer` — render de `![alt](url)` já cobre o corpo; capa é componente próprio.
- **Critérios de aceite:** matéria publicada em `/[user]/[slug]` exibe a imagem da URL; `alt` obrigatório (publicação sem ele retorna `400`); URL `ftp://` rejeitada; **não existe** rota de upload no projeto (`grep -r "multipart" pages/api` → vazio).

### Item 4 — Subtítulo e resumo

- **DDL:** `ALTER TABLE contents ADD COLUMN subtitle TEXT; ALTER TABLE contents ADD COLUMN summary TEXT;`
- **Arquivos:** migration; `models/validator.js`; `HeroCard` (linha fina) e `ContentList` (resumo na listagem).
- **Critérios de aceite:** `subtitle` aparece na capa e na matéria; `summary` aparece na listagem e em `og:description` quando presente.

### Item 5 — Páginas institucionais

- **Arquivos (novos):** `pages/sobre/index.public.js`, `pages/etica/index.public.js`, `pages/politica-de-correcoes/index.public.js`, `pages/privacidade/index.public.js`, `pages/expediente/index.public.js` — usar `DefaultLayout`. **Reaproveitar** as páginas já existentes: `pages/contato/`, `pages/faq/`, `pages/termos-de-uso/` (não recriar — conflito de rota).
- **Critérios de aceite:** 5 rotas novas respondem `200` e as 3 existentes continuam `200`; todas linkáveis no `Footer` (`pages/interface/components/Footer/index.js`); sem rota nova exigindo API.

### Item 6 — Atualizado em + correções

- **DDL:**

```sql
CREATE TABLE corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

- **Arquivos:** migration; `pages/api/v1/contents/[username]/[slug]/corrections/index.public.js` (POST para autor/editor, GET público); `pages/interface/components/CorrectionBlock/` (novo).
- **Critérios de aceite:** `GET .../corrections` lista em ordem cronológica; `CorrectionBlock` renderiza no fim da matéria quando há correção ou `updated_at > published_at`; `updated_at` original continua intacto.

### Item 7 — SEO jornalístico

- **Arquivos:** `pages/interface/components/Head/index.js` — injetar JSON-LD `NewsArticle` (`headline`, `datePublished`, `dateModified`, `image`, `author`, `section` → usa `sections.slug` do item 1); news sitemap dinâmico em `pages/api/v1/sitemap/index.public.js` (com `lastmod` = `updated_at`) + rewrite `/sitemap.xml → /api/v1/sitemap` em `next.config.js:53` (arquivo `sitemap.xml.js` não vira rota — `pageExtensions`, ver `01-arquitetura.md` §6; `public/robots.txt` já existe); canonical já existe — verificar.
- **Critérios de aceite:** `NewsArticle` passa no Google Rich Results Test; `/sitemap.xml` retorna `200` com `lastmod`; `dateModified` reflete correções do item 6.

### Item 8 — Consentimento de cookies (LGPD)

- **Arquivos:** `pages/interface/components/ConsentBanner/` (novo); persistência em `localStorage`; analytics Umami (`pages/interface/components/Analytics/`) só carrega após opt-in.
- **Critérios de aceite:** banner aparece na 1ª visita; recusar não carrega script de analytics; aceitar persiste entre sessões; política de privacidade (item 5) linkada no banner.

---

## Plano

| #   | Tarefa                       | Esforço   |
| --- | ---------------------------- | --------- |
| 1   | Editorias e tags             | 2–3       |
| 2   | Tipo de conteúdo + selo      | 1         |
| 3   | Imagem de capa (URL externa) | 2         |
| 4   | Subtítulo e resumo           | 1         |
| 5   | Páginas institucionais       | 1         |
| 6   | Atualizado em + correções    | 1         |
| 7   | SEO jornalístico             | 1–2       |
| 8   | Consentimento de cookies     | 1         |
|     | **Total**                    | **10–12** |

Ordem: 1 → 2 → 3 → 4 (schema primeiro, tudo depende de `contents`); 5–6 independentes; 7 depois de 1 (precisa de `sections.slug`); 8 em qualquer ponto.

---

## Auditoria

| Item                                                                                      | Evidência                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Status |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1. Editorias/tags + `/editoria/[slug]`                                                    | Migrations `infra/migrations/1765000000000_create-sections-and-tags.js` (sections, tags, content_tags, `contents.section_id`); `models/section.js` e `models/tag.js`; `GET /api/v1/sections` (`pages/api/v1/sections/index.public.js`); páginas `pages/editoria/[slug]/index.public.js` e `pages/tag/[slug]/index.public.js` com `SectionNav`. Prova: `tests/integration/models/section.test.js` (filtra por editoria e por tag, conteúdo sem editoria publicável) e `tests/integration/pages/editoria.test.js` (lista só a editoria + nav). Atribuição de tags existe no model (`tag.addContent`); endpoint de escrita fica para o workflow da Fase 1. | ✅     |
| 2. `type='news'` + `kind` + badge                                                         | Migration `infra/migrations/1765000000001_add-news-type-and-kind.js` (enum `content_types_enum` + CHECK `kind IN (news, analysis, opinion, tutorial)`); `models/validator.js:351`; badge `pages/interface/components/EditorialBadge/index.js`. Prova: `tests/integration/api/v1/contents/editorial-fields.test.js` (2 testes: criação `type: news`; kind válido `200`, inválido `400`); unit `EditorialBadge` 5/5.                                                                                                                                                                                                                                      | ✅     |
| 3. Capa por URL externa com `alt` obrigatório                                             | Migration `infra/migrations/1765000000002_add-editorial-fields.js` (6 colunas + CHECK de capa com alt); Joi `uri({ scheme: ['http','https'] })` em `models/validator.js:360`; obrigatoriedade em `models/content.js:279` e `models/content.js:508` (`throwIfHeroImageHasNoAlt`); render em `pages/interface/components/HeroCard/index.js` via `Content`. Prova: `tests/integration/api/v1/contents/editorial-media.test.js` 5/5 (PATCH aceita os campos; sem alt → `400`; `ftp://` → `400`; página renderiza capa) + unit `HeroCard` 3/3. Sem rota de upload no projeto.                                                                                | ✅     |
| 4. Subtítulo/resumo em capa, listagem e OG                                                | `subtitle` no `HeroCard`; `summary` em `pages/interface/components/ContentList/index.js:107` e em `metadata.description` (`pages/[username]/[slug]/index.public.js:443` → `og:description`). Prova: `editorial-media.test.js` — resumo aparece no `?strategy=new` e no HTML da página; subtítulo/crédito/legenda verificados no HTML renderizado.                                                                                                                                                                                                                                                                                                       | ✅     |
| 5. 5 páginas institucionais `200`                                                         | Novas: `pages/sobre`, `etica`, `politica-de-correcoes`, `privacidade`, `expediente`; existentes preservadas: `contato`, `faq`, `termos-de-uso`. Prova: `tests/integration/pages/institucionais.test.js` (8 casos, cada rota `200` e links no rodapé) + `curl` manual 8/8 `200` no servidor de produção local (`next start`).                                                                                                                                                                                                                                                                                                                            | ✅     |
| 6. Correções listadas + bloco na matéria                                                  | Migration `infra/migrations/1765000000003_create-corrections.js`; `models/correction.js`; `GET/POST /api/v1/contents/[username]/[slug]/corrections`; wire em `pages/[username]/[slug]/index.public.js:92` (raiz detectada por `!parent_id`). Prova: `tests/integration/api/v1/contents/corrections.test.js` 3/3 (ordem cronológica, `updated_at` intacto, autorização, página renderiza o bloco) + unit `CorrectionBlock` 3/3.                                                                                                                                                                                                                          | ✅     |
| 7. JSON-LD + news sitemap                                                                 | `pages/interface/components/Head/index.js` injeta `NewsArticle` (`dateModified` = max(updated_at, última correção), `section` = slug da editoria, escape de `<`); `models/sitemap.js` + `pages/api/v1/sitemap/index.public.js` + rewrite `/sitemap.xml` em `next.config.js`. Prova: `tests/integration/seo.test.js` 3/3 (JSON-LD com dateModified pela correção; sitemap `200` com `lastmod`; canonical); unit `Head` 6/6; `curl /sitemap.xml` → `200 application/xml`.                                                                                                                                                                                 | ✅     |
| 8. Banner LGPD + analytics condicionado                                                   | `pages/interface/components/ConsentBanner/index.js` (localStorage `tabnews-analytics-consent`, link `/privacidade`, callback); `Analytics` só monta `next/script` com `hasConsent`; `pages/_app.public.js` sem flash de hidratação (estado `undefined` ≠ recusado). Prova: unit `ConsentBanner` 4/4 e `Analytics` 2/2 (sem consentimento → nenhum script; com consentimento → props corretos).                                                                                                                                                                                                                                                          | ✅     |
| 9. Teste manual com leitor de tela (home, matéria, editor) — exigido por `02-ux-ui.md` §5 | ⏳ requer humano + deploy; não executável neste ambiente. Estrutura semântica coberta pelos testes de componente (`aria-label` no banner e no nav de editorias).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ⏳     |
| Global: matéria exibe capa externa em `/[user]/[slug]`                                    | `tests/integration/api/v1/contents/editorial-media.test.js` cria matéria `type: news` com capa e busca o HTML público: imagem, `alt`, legenda, crédito, subtítulo e selo "Notícia" presentes na resposta `200`.                                                                                                                                                                                                                                                                                                                                                                                                                                         | ✅     |
| Global: `NewsArticle` passa no Rich Results Test                                          | ⏳ requisito do Google exige URL pública paga/hospedada; estrutura e campos validados por `seo.test.js` e unit `Head`. Verificar após deploy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ⏳     |
| Global: `/sitemap.xml` retorna 200 com `lastmod`                                          | ✅ local (`next start`): `200 application/xml` com `<lastmod>` por matéria (asserção em `seo.test.js`). Produção depende do deploy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | ✅     |

## Riscos residuais aceitos

- **Imagem do JSON-LD/OG é o thumbnail do TabNews**, não `hero_image_url`. A capa entra no corpo da matéria; trocar `metadata.image` para a capa quando existir fica para quando houver domínio próprio servindo as imagens (hotlink externo no OG é aceitável, mas o thumbnail já é estável).
- **Sitemap com `LIMIT 50000` fixo**, sem paginação de sitemap index. É o limite do protocolo e o portal está muito abaixo dele.
- **Editorias/tags sem CRUD administrativo**: curadoria via banco/migração nesta fase; `POST/PATCH` de seções e atribuição de tags entram com o workflow editorial da Fase 1.
- **Preferência de consentimento é local ao navegador** (`localStorage`), sem sincronização entre dispositivos nem backend de preferências — adequado para analytics anônimo, insuficiente se surgir consentimento por finalidade.
- **Teste manual com leitor de tela pendente** (item 9): exige humano e ambiente publicado.
- **Criação de `type:'news'`/`kind` sem gate de redação** (Fase 1): nesta fase, qualquer usuário com `create:content:text_root` pode rotular o próprio conteúdo como matéria/análise/opinião via API. O workflow editorial da Fase 1 deve restringir por feature (ex.: `create:content:news`) antes do portal ir ao público.

## Correções do review fresco (pós-implementação)

Review independente (`ecc-code-reviewer`) sobre o diff completo da fase — veredito inicial "bloqueado"; todos os achados corrigidos na mesma branch:

| Severidade | Achado                                                                                                                           | Correção                                                                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta       | `type: 'content'` nas listagens excluía matérias `type='news'` de `/editoria`, `/tag`, API pública, RSS, perfil e recentes       | `type: ['content', 'news']` nos 6 pontos de listagem (`models/validator.js` `where` já aceita array)                                                           |
| Média      | Redação de conteúdo não publicado mantinha os 8 campos editoriais; `parent`/`root` expunham capa/linha-fina de raiz despublicada | `models/authorization.js` apaga `subtitle`, `summary`, `hero_image_url`, `hero_image_alt`, `caption`, `credit`, `section_id`, `kind` junto dos campos de texto |
| Média      | Slug malformado em `/editoria` e `/tag` retornava 500 (ValidationError sem catch)                                                | `models/editorial-page.js` centraliza as páginas; validação dentro do `try` → `notFound` 404; rota paginada `/pagina/[page]` criada (30/página)                |
| Média      | `section_id` inexistente (UUID válido) violava FK → 500                                                                          | `throwIfSectionDoesNotExist` no create/update → 400 `key: 'section_id'`                                                                                        |
| Média      | `<SectionNav />` duplicado (páginas + DefaultLayout)                                                                             | Removido das páginas; `DefaultLayout` é o único ponto                                                                                                          |
| Baixa      | Comentários emitiam JSON-LD `NewsArticle`                                                                                        | Metadata `isReply`; structured data só em conteúdo raiz                                                                                                        |
| Baixa      | Capa externa sem `referrerPolicy`/`loading`                                                                                      | HeroCard com `loading="lazy"` e `referrerPolicy="no-referrer"` (TRD mantém http/https; mixed content documentado)                                              |
| Baixa      | `ORDER BY created_at` sem desempate em correções                                                                                 | `ORDER BY created_at ASC, id ASC`                                                                                                                              |
| Baixa      | `robots.txt` não declarava o sitemap                                                                                             | `/robots.txt` dinâmico (`beforeFiles` rewrite) com `Sitemap:` absoluto                                                                                         |

Testes adicionados por correção: `news-listings.test.js` (matéria visível em API/editoria/tag/RSS/perfil; classificado fora da editoria), `editorial-slugs.test.js` (malformado e inexistente → 404), `section_id` inexistente → 400, comentário sem JSON-LD, redação de campos editoriais via rota `root`.

> Suíte da branch (final, pós-review): integração 51 arquivos / 638 passed / 2 skipped (`--no-file-parallelism`); unit 11 arquivos / 207 testes; UI 9 arquivos / 38 testes; ESLint `--max-warnings 0` limpo; `node docs/prd/verify.mjs` → `ALL PASS`.
