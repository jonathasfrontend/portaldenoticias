# Relatório Final — TabNews como base para portal de notícias profissional

> **Data:** 2026-12-04
> **Escopo:** fork local em `D:\portifolios\tabnews`. Nenhuma alteração de código foi feita.
> **Método:** fusão de duas análises complementares — ver §0.
> **Confiança:** alta nas constatações de código (derivadas de leitura de arquivo, com `caminho:linha`); alta no diagnóstico de interface; média nos prazos (ordem de grandeza, não estimativa com backlog conhecido); média na comparação com os portais (conhecimento geral, não auditoria feita hoje).

---

## 0. Como este documento foi montado

Este relatório une duas análises independentes:

| Fonte                                       | Origem                                                                            | Força                                                                                 | Limite                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **A — `docs/relatorio-portal-noticias.md`** | leitura integral do repositório (25 migrations, 13 tabelas, 48 arquivos de teste) | precisão de código: schema exato, algoritmos, defeitos instalados com `arquivo:linha` | não olhou o site em produção nem o FAQ/manifesto                                        |
| **B — `docs/Relatório TabNews.md`**         | site, FAQ, manifesto, página `/status`, README e estrutura no GitHub              | contexto de produto, filosofia, comparação de mercado, roadmap em fases               | GitHub bloqueou leitura automatizada de `models/`, `pages/` etc. → arquitetura inferida |

A fusão preserva **todos** os tópicos e descrições das duas fontes. Onde houve conflito, o código venceu — ver §0.1.

### 0.1 Divergências corrigidas na fusão

| Afirmação da fonte B                                                                 | Realidade no código                                                  | Evidência                                                                |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| "Next.js 16.4.6"                                                                     | **Next.js 15.3.2**                                                   | `package.json` → `dependencies.next`                                     |
| "React 19.3.0"                                                                       | **React 18.3.1** (react-dom idem)                                    | `package.json` → `dependencies.react`                                    |
| "Node 24"                                                                            | **Node 20** (`engines.node: "20"`, `.nvmrc: lts/iron`)               | `package.json`, `.nvmrc`                                                 |
| "cerca de 31 itens por página"                                                       | **30 por padrão** + 1 slot de anúncio                                | `models/validator.js:382` (`.default(30)`)                               |
| "SEO básico bom … metadados de artigo (data de publicação, modificação e **seção**)" | parcialmente falso: `article:section` é **hardcoded `"tecnologia"`** | `pages/interface/components/Head/index.js:105`                           |
| (implícito) "dados estruturados"                                                     | **não existe JSON-LD em lugar nenhum**                               | grep `ld+json\|NewsArticle\|schema.org` em `pages/` e `models/` → 0 hits |

Correções que **confirmaram** a fonte B: Vitest 3.1.3 (`vitest.config.mjs`), Docker Compose com `postgres_dev` / `mailcatcher` / `umami`, licença MIT, ausência de fila de jobs e de motor de busca dedicado.

### 0.2 Legenda de confiança

**\[Alta\]** = visto diretamente nas fontes · **\[Média\]** = inferido de indícios (estrutura, dependências, comportamento) · **\[Baixa\]** = estimativa ou hipótese.

---

## 1. Resumo executivo

- O TabNews **não é um portal de notícias no sentido jornalístico**: é uma comunidade (um fórum moderno) para quem trabalha com tecnologia, em que os próprios usuários publicam, comentam e avaliam. \[Alta\]
- Os diferenciais são o sistema de reputação (TabCoins), o desenho **API First** e a regra de não vender anúncios por dinheiro externo; o único espaço de anúncio hoje são as "publicações patrocinadas", pagas com uma moeda interna (TabCash). \[Alta\]
- Tecnicamente é uma aplicação **Next.js 15.3.2 + React 18.3.1 + PostgreSQL 18**, licença MIT, com testes automatizados (Vitest) e boa disciplina de engenharia. \[Alta\]
- Para virar um portal profissional faltam camadas inteiras: editorias, home curada por editores, autoria e equipe, multimídia, plantão/ao vivo, newsletter e push, política de correções, SEO jornalístico (Google News/Discover) e modelo de receita. \[Alta no diagnóstico da interface; Alta no do código\]
- **Dívida já instalada:** seis recursos de segurança/SEO estão quebrados ou desligados neste fork hoje — rate limit, Turnstile, CSP, busca, e-mail e `article:section`. Não é roadmap, é conserto. \[Alta — §5.3\]
- **Recomendação:** não tentar empurrar essas mudanças para o projeto original, porque a filosofia dele contraria parte delas. Use o TabNews como base (fork permitido pela MIT) e construa uma **camada editorial** por cima, preservando o que ele tem de melhor: API First, reputação e simplicidade (§9).

---

## 2. O que foi analisado e o que não foi

**Analisado (fonte A):** schema completo das 13 tabelas, 25 migrations, `models/`, `queries/`, `pages/api/v1/`, `pages/interface/`, `infra/`, 48 arquivos de teste.

**Analisado (fonte B):** home (Relevantes e Recentes), texto "Tentando construir um pedaço de internet mais massa", FAQ, página `/status`, README, estrutura de pastas e `package.json` do GitHub.

**Limites importantes:**

- A fonte B não conseguiu ler as pastas de código pelo GitHub; a arquitetura interna dela é inferida do README, dos nomes de pasta e das dependências. \[Média\] — **superado pela fonte A**, que leu o código.
- Os Termos de Uso não foram lidos por completo. Leia-os antes de reaproveitar qualquer conteúdo de usuários.
- A comparação com G1, UOL, Folha, CNN Brasil e BBC News Brasil usa conhecimento geral sobre esses portais, não uma auditoria feita hoje. Recomendo auditar cada um com o checklist da §6. \[Média\]
- Números de popularidade do repositório (~2 mil commits, 6,4 mil estrelas, 495 forks, ~80 issues abertos) vêm do GitHub e **não são verificáveis localmente**. \[Média\]

---

## 3. Como o TabNews funciona

### 3.1 Conceito

O TabNews nasceu para ter "conteúdos de valor concreto" para profissionais de tecnologia. A proposta se opõe ao modelo das redes sociais: em vez de curtidas ilimitadas, há uma moeda escassa; em vez de comentários rasos, comentários com o mesmo espaço e a mesma importância da publicação. Segundo o manifesto, a ideia é voltar ao espírito dos fóruns antigos. \[Alta\]

### 3.2 Experiência de uso

- **Home:** duas abas, "Relevantes" e "Recentes". Cada página lista 30 itens (`models/validator.js:382`) mais um slot de anúncio. Cada item mostra título, TabCoins, número de comentários, autor e idade. **Não há imagem, resumo, categoria nem seção na navegação.** A paginação é só "Anterior/Próximo". \[Alta\]
- **Rodapé:** Contato, FAQ, GitHub, Museu, RSS, Sobre, Status, Termos de Uso e curso.dev. \[Alta\]
- **Publicar:** editor com Markdown (títulos, código, citações, diagramas) e link de fonte opcional. O editor é ByteMD (`@bytemd/react`), configurado em `node_modules/@tabnews/ui/dist/Markdown/Markdown.js:23-33`. \[Alta\]
- **Comentários são conteúdo de primeira classe:** cada resposta tem URL própria e usa o mesmo editor. \[Alta\]
- **Votação:** "Achei relevante" / "Não achei relevante", com custo em TabCoins. \[Alta\]
- **Convenção "Pitch:"** no título para quem divulga projeto próprio. \[Alta\] No código isso **não é regra** — existe o enum `type: content | pitch | ad` (`infra/migrations/1720619007506`), mas o "Pitch:" visível é convenção de título.
- **Mix de conteúdo:** na página analisada, a maioria eram artigos técnicos, projetos próprios e discussões, com pouca "notícia" no sentido jornalístico. \[Alta para essa amostra\]
- O site exibe uma tela de verificação de segurança antes de carregar — é o **Cloudflare Turnstile** (`pages/interface/components/Turnstile`). \[Alta — a fonte B inferiu, a fonte A confirmou no código\]

### 3.3 Economia interna

**Visão de produto (fonte B):**

- **TabCoin:** ganha-se ao criar conteúdo (um algoritmo considera seus conteúdos recentes), ao receber votos positivos e numa recompensa diária. Perde-se ao apagar conteúdo e a cada voto negativo recebido. \[Alta\]
- **Qualificar** um conteúdo custa 2 TabCoins e dá 1 TabCash a quem qualificou. \[Alta\]
- **TabCash:** serve para anunciar. Uma publicação patrocinada custa **100 TabCash** (`models/content.js` → `initialTabCash = 100`), aparece como banner sorteado no topo de Relevantes/Recentes e depois dos conteúdos. \[Alta\]
- **Revenue share:** em desenvolvimento (issues #1490 e #1491 no GitHub). \[Alta\]
- Dinheiro externo não compra TabCoin nem anúncio; empresas precisam gerar valor para ter espaço. \[Alta, conforme o manifesto\]

**Mecânica exata (fonte A — números do código):**

| Operação                   | Efeito                                                                                  | Evidência                                                             |
| -------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Voto positivo              | votante **−2 TabCoin / +1 TabCash**; autor **+1**; conteúdo **+1**                      | `models/balance.js:96-99`                                             |
| Voto negativo              | autor **−1**; conteúdo **−1**                                                           | `models/balance.js:98-99`                                             |
| Votar sem saldo            | erro `NOT_ENOUGH` se saldo ficar negativo                                               | `models/balance.js:161-167`                                           |
| Votar no próprio conteúdo  | proibido                                                                                | `pages/api/v1/contents/[username]/[slug]/tabcoins/index.public.js:60` |
| Mesmo IP no mesmo conteúdo | máximo **3 votos em 72h**                                                               | `.../tabcoins/index.public.js:155-178`                                |
| Criar conteúdo publicado   | conteúdo **+1**; autor recebe conforme prestígio                                        | `models/content.js:536-540`                                           |
| Conta nova                 | **nasce com 0 TabCoins**                                                                | `pages/api/v1/users/index.public.js:96`                               |
| Primeiro post raiz         | **0 TabCoin para o autor** (prestígio default → 0)                                      | `models/prestige.js:56` + `:67`                                       |
| Recompensa diária          | `ceil((prestígio − fatorTabcoins) / fatorIdade)`, 1×/dia UTC, só via `GET /api/v1/user` | `models/reward.js:65-70`, `pages/api/v1/user/index.public.js:21`      |

**Algoritmo de prestígio** (`models/prestige.js:52-88`): média de TabCoins dos últimos 20 conteúdos (janela de 2 dias, offset 3). Faixas para conteúdo raiz: média ≤0.5 → −1; ≤1.1 → 0; ≤1.2 → 1; ≤1.3 → 2; ≤1.4 → 3; ≤1.6 → 4; ≤1.8 → 5; ≤2.1 → 6; ≤2.4 → 7; acima → `ceil(média + 5)`.

**Consequência prática:** o ciclo é fechado no início. Sem TabCoins você não vota; sem votos e sem prestígio você não ganha TabCoins. Um usuário novo só sai do zero publicando conteúdo bom e esperando terceiros votarem — ou por intervenção direta no banco.

### 3.4 Curadoria e antiabuso

**Visão de produto (fonte B):**

- "Relevantes" combina idade da publicação, quão bem ela foi avaliada e engajamento em comentários. \[Alta\]
- Proteções: quem tem publicações recentes mal avaliadas fica impedido de criar novas; apagar e republicar para manipular nota pode levar a banimento; moderadores podem apagar conteúdo. \[Alta\]
- A página `/status` mostra estatísticas e um grafo da rede de qualificações (últimas 300), com usuários ativos, banidos e "redes compartilhadas", o que indica detecção de conluio de votos. \[Alta que existe; Média quanto à finalidade\]

**Implementação exata (fonte A):**

- **Score do ranking:** `score = 3 × tabcoins + (número de comentaristas únicos)` — `queries/rankingQueries.js:49-55`.
- **Seis faixas de ranqueamento** (`group_1` a `group_6`), com janelas de 36h / 24h / 12h / 7 dias e pisos de score diferentes (16, 8, 11, 8) — `queries/rankingQueries.js:63-156`.
- **Proteção contra monopólio de autor:** no `group_3`, só **1 conteúdo por autor** (`DISTINCT ON (owner_id)`) — `queries/rankingQueries.js:92-100`.
- **Piso de qualidade:** só entra no ranking quem tem `tabcoins > 0` (`rankingQueries.js:58`).
- **Firewall automatizado** por stored procedures PL/pgSQL com side-effects (`infra/migrations/1715808011643`), que mudam `status` para `firewall` sem intervenção humana.
- **Fila de revisão humana** com auditoria completa em `events.metadata jsonb` (`models/firewall/review.js`).
- **Bloqueio por prestígio negativo:** publicar com `userEarnings < 0` lança `ForbiddenError` com mensagem "há outras publicações mal avaliadas que ainda não foram excluídas" (`models/content.js:542-548`).
- **Piso de esforço:** corpo com menos de 6 palavras de 5+ letras não credita nada (`models/content.js:556`).

### 3.5 API First

Tudo é feito por API pública versionada (`/api/v1/...`): listar e ler conteúdos, login, publicar e estatísticas. Há também feed RSS (`/api/v1/contents/rss`). Isso permite criar outros clientes (app, widget, outro site) sobre os mesmos dados. \[Alta\]

**Superfície real da API** (28 rotas em `pages/api/v1`):

| Grupo           | Endpoints                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Conteúdo        | `contents`, `contents/[username]`, `contents/[username]/[slug]`, `.../children`, `.../parent`, `.../root`, `.../tabcoins`, `.../thumbnail` |
| Usuários        | `users`, `users/[username]`, `user`                                                                                                        |
| Sessão / conta  | `sessions`, `activation`, `email-confirmation`, `recovery`                                                                                 |
| Moderação       | `events/firewall/[id]`, `moderations/review_firewall/[id]`                                                                                 |
| Observabilidade | `status`, `status/votes`, `migrations`                                                                                                     |
| Analítica       | `analytics/root-content-published`, `analytics/child-content-published`, `analytics/users-created`                                         |
| Monetização     | `sponsored-beta`                                                                                                                           |
| Distribuição    | `contents/rss`                                                                                                                             |

### 3.6 Arquitetura técnica

```
Navegador ──► Next.js 15.3.2 (React 18.3.1 + SWR)
                 │  pages/interface/  (telas)   pages/api/v1/*  (API pública)
                 ▼
           models/  (regras de negócio) ──► queries/ ──► PostgreSQL 18
                 │                                     (migrations: node-pg-migrate)
                 ├─► e-mail transacional (react-email + Resend / Nodemailer)
                 ├─► imagens OG dinâmicas (satori + resvg)
                 ├─► RSS (feed)
                 └─► analytics (Umami)
```

_As camadas vêm dos nomes das pastas (`errors`, `infra`, `models`, `pages`, `queries`, `tests`, `pages/interface`) e das dependências. \[Alta — confirmado pela fonte A\]_

| Camada                       | Tecnologia                                                                                   | Confiança |
| ---------------------------- | -------------------------------------------------------------------------------------------- | --------- |
| Front e API                  | Next.js **15.3.2**, React **18.3.1**, SWR                                                    | Alta      |
| Banco                        | PostgreSQL (pg), migrations com node-pg-migrate                                              | Alta      |
| Validação e segurança        | Joi, bcryptjs, next-connect, `@upstash/ratelimit`                                            | Alta      |
| E-mail                       | react-email, Resend, Nodemailer                                                              | Alta      |
| Imagens sociais              | satori + resvg-js                                                                            | Alta      |
| Gráficos da página de status | recharts, vis-network                                                                        | Alta      |
| Qualidade                    | **Vitest 3.1.3**, ESLint, Prettier, Husky, commitlint                                        | Alta      |
| Pacotes internos             | monorepo com `@tabnews/ui`, `forms`, `helpers`, `hooks`, `infra`, `config`                   | Alta      |
| Ambiente local               | Node **20** (`engines` + `.nvmrc: lts/iron`), Docker Compose (banco, e-mail de teste, Umami) | Alta      |
| Hospedagem                   | `vercel.json` no repositório, provavelmente Vercel                                           | Média     |
| Licença                      | MIT                                                                                          | Alta      |

**Ausências notáveis nas dependências diretas:** fila de jobs (Redis, BullMQ etc.), motor de busca dedicado e armazenamento/otimização de mídia. Podem existir fora do `package.json` (serviços gerenciados), mas para um portal você vai precisar deles. \[Alta — confirmado: nenhuma dessas deps está instalada\]

---

## 4. Modelo de dados atual

### 4.1 Tabela `contents`

`infra/migrations/1649621949432_create-content-table.js` + `1720619007506_alter-table-contents-add-type.js`:

```
contents
├── id (uuid, PK)
├── parent_id (uuid, nullable)          ← comentário/resposta
├── owner_id (uuid, NOT NULL)
├── path (uuid[])                       ← árvore de ancestralidade
├── slug (≤256), title (≤256)
├── body (text, ≤20000, markdown)
├── status: draft | published | deleted | firewall
├── type:   content | pitch | ad        ← enum content_types_enum
├── source_url (≤2000)
├── published_at, created_at, updated_at, deleted_at
└── UNIQUE (owner_id, slug) — parcialmente, com índice onde deleted_at IS NULL
```

**Histórico dos CHECKs de `status`** (padrão já alterado 2× — referência para futuras mudanças):

| Migration       | Mudança                            |
| --------------- | ---------------------------------- |
| `1649621949432` | `draft \| published`               |
| `1654104499933` | + `deleted`, + coluna `deleted_at` |
| `1713103898124` | + `firewall`                       |

### 4.2 As 13 tabelas

| Tabela                       | Função                                     | Migration                                         |
| ---------------------------- | ------------------------------------------ | ------------------------------------------------- |
| `users`                      | contas, features, descrição, `rewarded_at` | `1632278997051`, `1688768453152`, `1693859094620` |
| `sessions`                   | sessão por cookie                          | `1643506329419`                                   |
| `activate_account_tokens`    | ativação                                   | `1643395493467`, `1742688128056`                  |
| `reset_password_tokens`      | recuperação                                | `1653426303599`                                   |
| `email_confirmation_tokens`  | troca de e-mail                            | `1662569439391`                                   |
| `events`                     | log imutável com `metadata jsonb`          | `1654703651489`                                   |
| `contents`                   | conteúdo e comentários                     | `1649621949432`                                   |
| `content_tabcoin_operations` | qualificação do conteúdo                   | `1711833444337`                                   |
| `user_tabcoin_operations`    | reputação do usuário                       | `1711833444337`                                   |
| `user_tabcash_operations`    | moeda de monetização                       | `1711833444337`                                   |
| `ad_tabcash_operations`      | orçamento de anúncio                       | `1721243449839`                                   |

\_Mais as funções PL/pgSQL: `get_user_current_tabcoins`, `get_user_current_tabcash`, `get_content_balance_credit_debit`, `get_ad_current_tabcash` e as três `firewall\__\_side_effect`.\*

### 4.3 O que não existe no schema

Nenhuma coluna ou tabela para: **categoria/editoria, tag, imagem de capa, mídia, autoria secundária, local, idioma, histórico de versão, agendamento, destaque editorial, breaking news, liveblog, newsletter, push, follow**.

---

## 5. Diagnóstico: forças e limitações

### 5.1 Pontos fortes (aproveite)

1. **API First:** qualquer front novo (app, home editorial, widgets) pode consumir os mesmos dados. \[Alta\]
2. **Reputação embutida:** serve de filtro de qualidade para a parte comunitária (comentários e colunas de leitores). \[Alta\]
3. **SEO básico razoável:** páginas têm metatags, Open Graph, canonical, `article:published_time`, `article:modified_time` e `article:author`. \[Alta — mas ver §5.3.6 sobre `article:section`]
4. **Engenharia sólida:** 48 arquivos de teste (Vitest), lint, commits convencionais, monorepo organizado. \[Alta\]
5. **Simplicidade e velocidade**, sem anúncios de terceiros nem rastreadores pesados. \[Alta\]
6. **Acessibilidade:** um usuário cego elogiou a experiência com leitor de tela no lançamento (2022, comentário no manifesto), com ressalvas no editor. Dado antigo, reavaliar. \[Média\]
7. **Auditoria nativa:** `events` com `metadata jsonb` registra tudo — inclusive decisões de moderação e operações de saldo. Raro em projeto desse porte. \[Alta\]
8. **Ranking sofisticado e testável:** SQL declarativo, seis faixas, proteção contra monopólio de autor. \[Alta\]

### 5.2 Limitações (o que impede de ser portal)

1. Sem editorias, tags ou seções na navegação; é um feed único. \[Alta\]
2. Home decidida por algoritmo e comunidade, sem curadoria editorial (manchete, destaques). \[Alta\]
3. Sem imagem de capa nem resumo nas listagens. \[Alta\]
4. Sem tipos de conteúdo explícitos na interface (notícia, análise, opinião, tutorial); o "Pitch:" é convenção de título. O enum `type` existe no banco, mas não é usado como gênero editorial. \[Alta\]
5. Autoria é perfil de usuário comum, sem equipe editorial, papéis ou expediente. \[Alta — `users` só tem `description`]
6. Sem fluxo de redação (rascunho, revisão, agendamento) nem registro público de correções. \[Alta — só `draft`/`published`]
7. Sem plantão, cobertura ao vivo, newsletter ou push na interface. \[Alta — `newsletter` só aparece como slug reservado em `models/validator.js:978`]
8. Modelo de receita incompatível com portal comercial: o desenho proíbe anúncio por dinheiro externo. \[Alta\]
9. Moderação feita por comunidade e moderadores, sem checagem de fatos. O FAQ apenas pede que o autor confirme as informações. \[Alta\]
10. **Sem upload de imagem:** zero rotas multipart em `pages/api`; o sanitizer do viewer só aceita `http`/`https` no `src` (`node_modules/hast-util-sanitize/lib/schema.js:17`), o que inviabiliza `data:` URI. \[Alta\]
11. **Sem sitemap XML:** só `public/robots.txt`. \[Alta\]
12. **Sem PWA funcional:** existe `manifest.json`, mas nenhum service worker. \[Alta\]
13. **Sem 2FA:** sessão por cookie, sem TOTP/WebAuthn. \[Alta\]

### 5.3 Dívida já instalada neste fork

Estes **não são roadmap** — estão quebrados ou desligados **agora**. Ordem de custo crescente.

| #   | Problema                                                                                       | Impacto                                                          | Evidência                                      | Custo                                  |
| --- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------- |
| 1   | **Rate limit desligado** — faltam `UPSTASH_REDIS_REST_URL` / `_TOKEN`                          | endpoints de escrita sem limite; abuso trivial                   | `infra/rate-limit.js:17`                       | ~1h (plano grátis Upstash)             |
| 2   | **Turnstile em modo teste** — chave `3x00000000000000000000FF` é a _always-pass_ da Cloudflare | captcha não valida nada                                          | `.env:7`                                       | ~1h                                    |
| 3   | **CSP incompleta** — só `upgrade-insecure-requests`                                            | XSS sem mitigação de header                                      | `next.config.js:67` (TODO), `Head/index.js:55` | ~1 dia                                 |
| 4   | **Busca aponta para o site errado** — CSE herdado do TabNews original                          | busca devolve conteúdo de `tabnews.com.br`, não da sua instância | `.env:5`, `SearchBox/index.js:6`               | ~1 dia (ou substituir na Fase 1)       |
| 5   | **E-mail em `localhost:1025`**                                                                 | ativação de conta e recuperação de senha falham sem container    | `.env:15-16`                                   | ~15 min                                |
| 6   | **`article:section` hardcoded `"tecnologia"`**                                                 | todo conteúdo se declara na editoria errada para o Google        | `Head/index.js:105`                            | ~15 min (depende de §Fase 0 editorias) |

---

## 6. Comparação com os grandes portais

_Coluna "portais" baseada em conhecimento geral sobre G1, UOL, Folha, CNN Brasil e BBC News Brasil; audite cada site antes de decidir. \[Média\]_

| Recurso                       | TabNews hoje                                           | Portais profissionais (padrão do mercado)                                                   |
| ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Editorias/seções              | Não há                                                 | Menu por editoria, páginas de editoria, subeditorias, tags                                  |
| Home                          | Algoritmo + votos                                      | Curada por editores: manchete, destaques, blocos por editoria                               |
| Plantão e ao vivo             | Não há                                                 | Faixa de últimas notícias, cobertura em tempo real                                          |
| Autoria                       | Perfil de usuário                                      | Assinatura (byline), expediente, perfis de repórter, colunistas                             |
| Multimídia                    | Imagens no texto (via URL externa)                     | Foto, vídeo, podcast, infográfico, galeria, transmissão ao vivo                             |
| Distribuição                  | RSS                                                    | Newsletter, push web/app, canais de mensageria, apps                                        |
| Confiança                     | Regras de comunidade                                   | Código de ética, política de correções, seção de checagem (ex.: o G1 mantém "Fato ou Fake") |
| Opinião                       | Misturada ao resto                                     | Separada e rotulada (colunas, editoriais)                                                   |
| Busca                         | Google CSE apontando para outro domínio                | Busca com filtros por editoria, data e autor                                                |
| SEO jornalístico              | Metadados básicos, sem JSON-LD, `article:section` fixo | News sitemap, dados estruturados `NewsArticle`, Google News/Discover                        |
| Monetização                   | TabCash interno                                        | Publicidade, assinatura/paywall (Folha), assinaturas e eventos                              |
| Dados e pesquisas             | Não há                                                 | Pesquisas, gráficos interativos (ex.: Datafolha), especiais                                 |
| Regionalização/personalização | Não há                                                 | Edições regionais, seguir temas e autores                                                   |

### 6.1 Diferença estrutural, não cosmética

| Capacidade                 | Portal | TabNews | Evidência                                      |
| -------------------------- | ------ | ------- | ---------------------------------------------- |
| Seções/editorias           | ✅     | ❌      | sem tabela, sem coluna                         |
| Tags                       | ✅     | ❌      | idem                                           |
| Upload de mídia            | ✅     | ❌      | 0 rotas multipart                              |
| Vídeo / ao vivo / liveblog | ✅     | ❌      | —                                              |
| Workflow editorial         | ✅     | ⚠️      | só `draft`/`published`                         |
| Versionamento / errata     | ✅     | ❌      | só `updated_at`                                |
| Relacionados / mais lidos  | ✅     | ❌      | `rankingQueries` existe, não é usado para isso |
| Busca própria              | ✅     | ❌      | CSE externo                                    |
| Sitemap XML                | ✅     | ❌      | só `robots.txt`                                |
| Newsletter                 | ✅     | ❌      | slug reservado apenas                          |
| Paywall                    | ✅     | ❌      | —                                              |
| Push / notificação in-app  | ✅     | ❌      | só e-mail                                      |
| Multi-idioma               | ✅     | ❌      | pt-BR hardcoded                                |
| PWA / offline              | ✅     | ⚠️      | manifest sem SW                                |
| 2FA                        | ✅     | ❌      | —                                              |

---

## 7. Roadmap por fases

_Esforço estimado para 1 desenvolvedor fullstack, em semanas. \[Baixa\]; use só como ordem de grandeza. A coluna "como na stack" foi enriquecida com o schema real da fonte A._

### Fase 0A — Dívida instalada (dias 1 a 7)

> Antes de qualquer feature. Nada aqui depende de decisão de produto — são consertos de itens já quebrados (§5.3). Se você começar pela fundação editorial, a dívida vira retrabalho em cima de schema novo.

| Tarefa                     | Por quê                   | Como na stack                                                 | Esforço |
| -------------------------- | ------------------------- | ------------------------------------------------------------- | ------- |
| Habilitar rate limit       | segurança de escrita      | criar Upstash Redis, preencher `UPSTASH_REDIS_REST_URL/TOKEN` | 0.1     |
| Turnstile real             | anti-bot                  | trocar `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY` + secret   | 0.1     |
| CSP                        | mitigação de XSS          | resolver o TODO em `next.config.js:67`                        | 0.5     |
| Corrigir `article:section` | SEO                       | remover hardcode em `Head/index.js:105`; depende de editorias | 0.1     |
| E-mail funcional           | ativação/recuperação      | `EMAIL_SMTP_HOST=mailcatcher.cloud`, porta `1026`             | 0.1     |
| 2FA (TOTP)                 | conta de editor vale ouro | `otpauth` + tabela `user_totp_secrets`                        | 1       |

### Fase 0B — Fundação editorial (dias 8 a 30)

| Funcionalidade                                                           | Por quê                          | Como na stack                                                                                                                                                                                             | Esforço |
| ------------------------------------------------------------------------ | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **Editorias e tags**                                                     | Navegação e SEO                  | tabelas `sections`/`tags` + `content_tags`; coluna `section_id` em `contents`; rotas `/editoria/[slug]`. Alterar CHECK de `status` já é padrão conhecido (`1654104499933`, `1713103898124`)               | 2–3     |
| **Tipo de conteúdo** (notícia, análise, opinião, tutorial, pitch) + selo | Clareza e confiança              | o enum `content_types_enum` já existe com `content\|pitch\|ad`; adicionar `'news'` é migration de 3 linhas; criar coluna `kind` para gênero editorial e componente de selo                                | 1       |
| **Imagem de capa, legenda e crédito**                                    | Cara de portal                   | colunas `hero_image_url`, `hero_image_alt`, `caption`, `credit`; upload com otimização (CDN de imagens) via URL assinada + `POST /api/v1/contents/media`. **Cuidado:** sanitizer só aceita `http`/`https` | 2       |
| **Subtítulo/linha fina e resumo**                                        | Listagens ricas                  | colunas `subtitle`, `summary` em `contents`                                                                                                                                                               | 1       |
| **Páginas institucionais**                                               | Credibilidade                    | expediente, ética, correções, privacidade, contato — páginas estáticas em `pages/`                                                                                                                        | 1       |
| **"Atualizado em" + registro de correções**                              | Transparência                    | tabela `corrections` + bloco no fim da matéria; `updated_at` já existe                                                                                                                                    | 1       |
| **SEO jornalístico**                                                     | Aparecer no Google News/Discover | **não existe JSON-LD hoje** → adicionar `NewsArticle`; `news sitemap`; canonical já existe; ajustar Core Web Vitals                                                                                       | 1–2     |
| **Consentimento de cookies e privacidade**                               | LGPD                             | banner enxuto; manter analytics sem cookies (Umami já está no projeto)                                                                                                                                    | 1       |

### Fase 1 — Operação de redação (30 a 90 dias)

| Funcionalidade                                            | Por quê               | Como na stack                                                                                                                                       | Esforço |
| --------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **Painel editorial com papéis** (repórter, editor, admin) | Equipe real           | RBAC sobre `models/user-features.js` — hoje é array plano de features (`ban:user`, `update:user:others`…), dá pra estender sem reescrever           | 3       |
| **Fluxo rascunho → revisão → agendado → publicado**       | Controle de qualidade | alterar CHECK de `status`; coluna `scheduled_at` + worker de publicação; tabela de histórico                                                        | 3       |
| **Home builder** (slots de manchete e destaques)          | Curadoria editorial   | tabela `home_slots` + front consumindo a API; **não substituir** `rankingQueries` — usar em paralelo                                                | 3       |
| **Plantão (breaking) e faixa de últimas**                 | Agilidade             | flag `is_breaking` + componente de faixa                                                                                                            | 1       |
| **Cobertura ao vivo (live blog)**                         | Eventos e esportes    | tabela `live_posts` + atualização por SWR/SSE                                                                                                       | 3       |
| **Newsletter diária**                                     | Audiência recorrente  | Resend já é dependência + `@react-email/components`; tabela `subscriptions`; job agendado                                                           | 2       |
| **Web push**                                              | Retorno de leitores   | service worker + tabela `push_subscriptions`                                                                                                        | 2       |
| **Busca melhor**                                          | Descoberta            | começar com `tsvector` + `pg_trgm` no PostgreSQL; migrar para Meilisearch/OpenSearch se crescer. Substitui o CSE que hoje aponta para outro domínio | 2       |

### Fase 2 — Audiência e receita (90 a 180 dias)

| Funcionalidade                                    | Por quê            | Como na stack                                                                         | Esforço |
| ------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------- | ------- |
| **Seguir editorias/autores e feed personalizado** | Retenção           | tabela `follows` + endpoint de feed                                                   | 3       |
| **"Leia também" e recomendações**                 | Páginas por visita | regras por `section_id`/tag + engajamento; reaproveita `rankingQueries`               | 2       |
| **Vídeo e podcast**                               | Formato            | embed de provedor externo primeiro; hospedagem própria só depois                      | 2–4     |
| **Anúncios (ad manager) com política clara**      | Receita            | slots reservados no layout; já existe `type='ad'` + `ad_tabcash_operations` como base | 2       |
| **Assinatura/paywall opcional** (Pix e cartão)    | Receita recorrente | gateway de pagamento + entitlements; usar `ad_tabcash_operations` como lastro inicial | 4       |
| **Painel de métricas editoriais**                 | Decisão            | Umami + dashboards por editoria/autor                                                 | 2       |
| **Teste A/B de títulos**                          | Cliques            | variação servida por flag                                                             | 2       |

### Fase 3 — Escala e confiança (180 dias em diante)

- **Fila de jobs** (pg-boss usa o próprio PostgreSQL; BullMQ exige Redis) para newsletter, push, geração de imagens e ingestão de feeds. _Nenhuma fila está instalada hoje._
- **CDN e cache** agressivo (ISR do Next.js) para picos de tráfego em notícia quente.
- **Ingestão de fontes** por RSS/APIs licenciadas, com deduplicação e respeito a direitos autorais (só o que a licença permitir).
- **Auditoria de acessibilidade** (WCAG 2.2 AA) e testes com leitores de tela. _Há um elogio antigo de 2022; reavaliar._
- **Observabilidade** (logs, métricas, alertas) e **rate limit** na API pública. _Rate limit existe no código, desligado (§5.3.1)._
- **App/PWA** consumindo a API existente. _`manifest.json` existe, service worker não._

### 7.1 Sequência recomendada (visão de uma linha)

```
Dívida (Fase 0A) → SEO + editorias (0B) → workflow + mídia (1) → audiência (2) → escala (3)
```

### 7.2 Por que editorias antes de mídia

`contents` já tem 15 colunas e teve 3 CHECKs alterados. Cada coluna nova em cima de workflow mal definido vira migration de refactor. Definir `section_id` + estados primeiro estabiliza o schema; mídia depois.

### 7.3 O que NÃO copiar do TabNews para o portal

O ranking por TabCoins é ótimo para comunidade e **péssimo para manchete**. Um portal precisa de pauta fixa (editor decide a capa) **e** de relevância algorítmica (abaixo).

**Solução:** manter `rankingQueries.js` para "em alta" e adicionar `is_featured` / `position` manual para a capa. Não substituir um pelo outro.

### 7.4 Risco estrutural do modelo

O enum `content_types_enum` (`content|pitch|ad`) e o sistema TabCoins assumem que tudo publicado é disputa de reputação. Jornalismo diário tem ritmo próprio — 40 matérias/dia de redação fariam o feed dos autores sumirem.

**Mitigação:** separar "notícias da redação" (fluxo próprio, sem TabCoin inicial) de "conteúdo da comunidade" (fluxo atual intacto). A coluna `type` já existe; adicionar `'news'` é uma migration de 3 linhas.

---

## 8. Modelo de dados sugerido (acréscimos)

| Item                                      | Campos / estrutura                                                                                                | Observação                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **`contents`** (colunas novas)            | `kind`, `subtitle`, `summary`, `section_id`, `hero_media_id`, `is_breaking`, `editorial_priority`, `scheduled_at` | `status` já existe; precisa de novos valores |
| **`sections`**                            | slug, nome, ordem, seção-pai                                                                                      | editorias e subeditorias                     |
| **`tags`** + **`content_tags`**           | nome, slug                                                                                                        | etiquetas                                    |
| **`media_assets`**                        | url, alt, crédito, largura, altura, mime                                                                          | upload próprio                               |
| **`revisions`**                           | snapshot do `body` antes de cada update                                                                           | histórico de edições                         |
| **`corrections`**                         | texto público, autor, data                                                                                        | correções visíveis na matéria                |
| **`roles` / `permissions`**               | repórter, editor, publisher, admin                                                                                | RBAC                                         |
| **`home_slots`**                          | `slot_key`, `content_id`, posição, expira em                                                                      | home builder                                 |
| **`live_posts`**                          | content_id, timestamp, corpo                                                                                      | blog ao vivo                                 |
| **`subscriptions`**                       | e-mail, opt-in, frequência                                                                                        | newsletter                                   |
| **`push_subscriptions`**                  | endpoint, chaves, user agent                                                                                      | web push                                     |
| **`follows`**                             | user_id, target_type, target_id                                                                                   | seguir editoria/autor                        |
| **`source_feeds`** + **`ingested_items`** | url, licença, hash de dedupe                                                                                      | ingestão automatizada                        |

---

## 9. Decisão estratégica: três caminhos

1. **Contribuir no projeto original.** Barato, mas o projeto tem uma filosofia clara (sem anúncios de fora, comunidade como curadora) e exige debate prévio em issues. Funcionalidades como home editorial, paywall e anúncios provavelmente seriam recusadas. \[Média\]
2. **Fork + camada editorial (recomendado).** Reaproveita autenticação, conteúdo, reputação, API, testes e e-mail; a licença MIT permite. Você cria o modelo editorial (seções, papéis, home builder) e decide sobre comunidade (manter TabCoins só para comentários de leitores, por exemplo). **Marca e conteúdo dos usuários do TabNews não vêm junto com o código.**
3. **Projeto novo, inspirado no TabNews.** Maior liberdade e maior custo. Só vale se o escopo (por exemplo, jornalismo regional) divergir muito do modelo de conteúdo atual.

**Minha recomendação: caminho 2, em modo "híbrido":** núcleo editorial (matérias assinadas, editorias, home curada) + área comunitária (comentários e colunas de leitores com reputação). Mantenha o **API First** para ter app, widgets e parceiros desde cedo.

---

## 10. Riscos

| Risco                                | Detalhe                                                                                                                                                 | Confiança |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **Jurídico/editorial**               | em conteúdo próprio, o veículo responde pelo que publica (difamação, direito de resposta, uso de imagem). Procure um advogado de mídia antes de lançar. | Alta      |
| **Direitos autorais**                | agregar notícias de terceiros exige licença; copiar texto integral é risco.                                                                             | Alta      |
| **LGPD**                             | cookies, newsletter e dados de leitores exigem base legal e política de privacidade.                                                                    | Alta      |
| **Credibilidade**                    | sem correções públicas e checagem, um portal novo perde confiança rápido; é mais barato definir o processo antes do que remendar depois.                | Média     |
| **Custo operacional**                | vídeo, tráfego em picos e moderação são os maiores custos; comece com embeds e cache.                                                                   | Média     |
| **Sustentabilidade**                 | audiência de portal leva tempo; planeje receita (assinatura, anúncios, patrocínio) desde o início.                                                      | Média     |
| **Uso de IA para escrever notícias** | só com revisão humana e aviso claro ao leitor.                                                                                                          | Média     |
| **Schema instável**                  | `contents` já acumula 15 colunas e 3 CHECKs alterados; cada feature nova em cima de workflow indefinido vira refactor.                                  | Alta      |
| **Conflito ranking × manchete**      | TabCoins otimiza para comunidade, não para pauta; misturar os dois quebra os dois.                                                                      | Alta      |
| **Ciclo fechado de TabCoins**        | conta nova = 0; votar custa 2; sem voto não há ganho. Em produção isso é fricção real de onboarding.                                                    | Alta      |

---

## 11. Próximos passos

### 11.1 Sugestão de 30/60/90 dias

1. **30 dias:** fork rodando local (Node 20, Docker ou Neon), **dívida da Fase 0A resolvida**, editorias, tipo de conteúdo, imagem de capa, páginas institucionais e SEO jornalístico (JSON-LD + news sitemap).
2. **60 dias:** papéis, fluxo de publicação, home builder e plantão.
3. **90 dias:** newsletter, push, busca melhor e primeiros testes com leitores reais.

### 11.2 Perguntas que definem tudo

- **Qual o nicho** (tecnologia, regional, geral)? Um portal "geral" compete com G1 e UOL; um nicho bem escolhido tem chance muito maior.
- **Quem escreve?** Equipe própria, colaboradores ou comunidade?
- **Qual a fonte de receita no primeiro ano?**
- **Haverá política editorial pública** (ética, correções, fontes)?
- **A comunidade TabCoins continua?** Se sim, em que escopo — tudo, só comentários, ou nada?
- **Qual o SLA de publicação?** Isso define se o workflow precisa de agendamento ou só de revisão.

---

## 12. Índice de evidências (código)

| Afirmação                            | Arquivo:Linha                                                           |
| ------------------------------------ | ----------------------------------------------------------------------- |
| Schema de `contents`                 | `infra/migrations/1649621949432_create-content-table.js`                |
| Enum `content \| pitch \| ad`        | `infra/migrations/1720619007506_alter-table-contents-add-type.js:2`     |
| Evolução do CHECK de `status`        | `infra/migrations/1654104499933`, `1713103898124`                       |
| Tabelas de saldo                     | `infra/migrations/1711833444337`                                        |
| Saldo = `SUM(amount)`                | `infra/migrations/1711833444337:174-178`                                |
| Voto: −2 TabCoin / +1 TabCash        | `models/balance.js:96-97`                                               |
| Bloqueio de voto com saldo negativo  | `models/balance.js:161-167`                                             |
| Voto no próprio conteúdo proibido    | `pages/api/v1/contents/[username]/[slug]/tabcoins/index.public.js:60`   |
| Limite de 3 votos/IP em 72h          | `.../tabcoins/index.public.js:155-178`                                  |
| Score do ranking                     | `queries/rankingQueries.js:49-55`                                       |
| 1 conteúdo por autor no `group_3`    | `queries/rankingQueries.js:92-100`                                      |
| Piso `tabcoins > 0` no ranking       | `queries/rankingQueries.js:58`                                          |
| Prestígio default = 0                | `models/prestige.js:56`, `:67`                                          |
| Recompensa diária (fórmula)          | `models/reward.js:65-70`                                                |
| Recompensa só via `GET /api/v1/user` | `pages/api/v1/user/index.public.js:21`                                  |
| Conta nova com 0 TabCoins            | `pages/api/v1/users/index.public.js:96`                                 |
| TabCash de anúncio = 100             | `models/content.js` (`initialTabCash`)                                  |
| Firewall PL/pgSQL                    | `infra/migrations/1715808011643`                                        |
| Bloqueio por prestígio negativo      | `models/content.js:542-548`                                             |
| Piso de esforço do body              | `models/content.js:556`                                                 |
| Busca = Google CSE                   | `pages/interface/components/SearchBox/index.js:6`                       |
| CSE herdado do TabNews               | `.env:5`                                                                |
| Rate limit exige Upstash             | `infra/rate-limit.js:17`                                                |
| Turnstile em modo teste              | `.env:7`                                                                |
| CSP pendente                         | `next.config.js:67`                                                     |
| `article:section` hardcoded          | `pages/interface/components/Head/index.js:105`                          |
| Sem JSON-LD                          | grep `ld+json\|NewsArticle\|schema.org` em `pages/`, `models/` → 0 hits |
| Thumbnail gerada do título           | `models/thumbnail.js`, `.../thumbnail/index.public.js:47`               |
| Notificações só por e-mail           | `models/notification.js`                                                |
| `newsletter` só como slug reservado  | `models/validator.js:978`                                               |
| `robots.txt` existe, sitemap não     | `public/robots.txt`                                                     |
| Manifest PWA sem service worker      | `pages/interface/components/Head/index.js:51`                           |
| `per_page` default = 30              | `models/validator.js:382`                                               |
| Sem upload multipart                 | grep `formData\|multipart\|busboy\|formidable` em `pages/api` → 0 hits  |
| Sanitizer só `http`/`https` no `src` | `node_modules/hast-util-sanitize/lib/schema.js:17`                      |
| Editor ByteMD sem plugin de upload   | `node_modules/@tabnews/ui/dist/Markdown/Markdown.js:23-33`              |
| Next 15.3.2 / React 18.3.1           | `package.json`                                                          |
| Node 20                              | `package.json` (`engines`), `.nvmrc` (`lts/iron`)                       |
| Vitest 3.1.3                         | `vitest.config.mjs`, `node_modules/vitest/package.json`                 |

---

## Fontes consultadas

**Código (fonte A):**

- `D:\portifolios\tabnews` — leitura integral de `models/`, `queries/`, `pages/`, `infra/`, `tests/`

**Web (fonte B):**

- https://www.tabnews.com.br/ (home)
- https://www.tabnews.com.br/filipedeschamps/tentando-construir-um-pedaco-de-internet-mais-massa (manifesto)
- https://www.tabnews.com.br/faq
- https://www.tabnews.com.br/status
- https://github.com/filipedeschamps/tabnews.com.br (README e estrutura)
- https://github.com/filipedeschamps/tabnews.com.br/blob/main/package.json

---

## Apêndice A — Mapa das duas fontes para este documento

| Seção deste relatório     | Fonte A                                    | Fonte B                |
| ------------------------- | ------------------------------------------ | ---------------------- |
| §1 Resumo executivo       | ✅                                         | ✅                     |
| §2 O que foi analisado    | ✅                                         | ✅                     |
| §3.1 Conceito             | —                                          | ✅                     |
| §3.2 Experiência de uso   | ✅ (confirmou ByteMD, Turnstile, 30 itens) | ✅                     |
| §3.3 Economia             | ✅ (números exatos)                        | ✅ (visão de produto)  |
| §3.4 Curadoria            | ✅ (SQL e PL/pgSQL)                        | ✅ (visão de produto)  |
| §3.5 API First            | ✅ (28 rotas)                              | ✅                     |
| §3.6 Arquitetura          | ✅ (versões corretas)                      | ✅ (diagrama)          |
| §4 Modelo de dados        | ✅                                         | —                      |
| §5.1 Pontos fortes        | ✅                                         | ✅                     |
| §5.2 Limitações           | ✅                                         | ✅                     |
| §5.3 Dívida instalada     | ✅                                         | —                      |
| §6 Comparação com portais | ✅ (evidência)                             | ✅ (tabela de mercado) |
| §7 Roadmap em fases       | ✅ (como implementar)                      | ✅ (fases e esforço)   |
| §8 Modelo sugerido        | ✅ (schema real)                           | ✅ (lista)             |
| §9 Três caminhos          | —                                          | ✅                     |
| §10 Riscos                | ✅ (técnicos)                              | ✅ (jurídicos/negócio) |
| §11 Próximos passos       | —                                          | ✅                     |
| §12 Índice de evidências  | ✅                                         | —                      |
| Fontes                    | ✅                                         | ✅                     |
