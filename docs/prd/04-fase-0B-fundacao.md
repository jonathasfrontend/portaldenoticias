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

| Item                                                                                      | Evidência | Status |
| ----------------------------------------------------------------------------------------- | --------- | ------ |
| 1. Editorias/tags + `/editoria/[slug]`                                                    |           | ⬜     |
| 2. `type='news'` + `kind` + badge                                                         |           | ⬜     |
| 3. Capa por URL externa com `alt` obrigatório                                             |           | ⬜     |
| 4. Subtítulo/resumo em capa, listagem e OG                                                |           | ⬜     |
| 5. 5 páginas institucionais `200`                                                         |           | ⬜     |
| 6. Correções listadas + bloco na matéria                                                  |           | ⬜     |
| 7. JSON-LD + news sitemap                                                                 |           | ⬜     |
| 8. Banner LGPD + analytics condicionado                                                   |           | ⬜     |
| 9. Teste manual com leitor de tela (home, matéria, editor) — exigido por `02-ux-ui.md` §5 |           | ⬜     |
| Global: matéria exibe capa externa em `/[user]/[slug]`                                    |           | ⬜     |
| Global: `NewsArticle` passa no Rich Results Test                                          |           | ⬜     |
| Global: `/sitemap.xml` retorna 200 com `lastmod`                                          |           | ⬜     |
