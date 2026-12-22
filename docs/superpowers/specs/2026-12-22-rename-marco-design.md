# Rename TabNews → MARCO + Neon como banco padrão do dev

**Data:** 2026-12-22
**Status:** design proposto (aguardando aprovação)
**Branch de execução:** `rename-marco-neon` (a partir de `redesign-tailwind-ui` @ `7d12151`)

## 1. Intenção e por quê

O projeto nasceu como fork do TabNews (`filipedeschamps/tabnews.com.br`) e virou um portal de notícias sobre tecnologia. O usuário quer que a marca **TabNews** desapareça do produto: nenhuma referência à marca antiga em páginas, metadata, e-mails, manifest, service worker, pacote, infra local, docs vivas ou links para o repositório/domínio originais (que não existem mais). O nome do produto passa a ser **Marco** (wordmark exibido como `Marco`; arquivos/identificadores em minúsculo: `marco`).

Junto disso, o ambiente local hoje é híbrido: `.env` aponta para **Neon** (`DATABASE_URL`), mas `.env.development.local` sobrescreve `DATABASE_URL=""` e força o `npm run next` a tentar Postgres local via `POSTGRES_*` — que nem existe mais no `.env`. O resultado é que o caminho de dev quebrou. Decisão: **Neon é o banco padrão do dev** (`npm run next`), **Docker/Postgres local fica só para testes** (o orchestrator roda `drop schema public cascade`, então nunca pode apontar para Neon).

O usuário também foi explícito: **não existe nenhum canal de contato e nenhum domínio real**. Portanto: página `/contato` removida por completo, nenhuma menção a "página de contato"/e-mail de contato em lugar nenhum, nenhum domínio inventado (`marco.local` é placeholder de dev), nenhum titular inventado em Termos/Privacidade.

## 2. Objetivos

- Remover a marca **TabNews** de tudo que o usuário vê ou que define o produto: páginas, componentes, metadata/SEO/JSON-LD, manifest, service worker, e-mails transacionais e newsletter, RSS, package.json, Docker/infra local, docs vivas.
- Remover as páginas e assets que só existiam pela marca antiga: `/contato`, `/sobre`, `/museu` (e `evolucao-do-tabnews`), `public/museu/`, `public/brand/`, `CONTRIBUTING.md`, links externos `filipedeschamps/*` (Footer, FAQ, Status, README).
- Deixar `npm run dev` / `npm run next` usando **Neon** (via `DATABASE_URL` do `.env`) sem tocar em migrations (Neon já tem 46/46 migrations aplicadas).
- Manter os testes existentes verdes (unit, ui, integração sem novas falhas vs. baseline) e adicionar guarda de regressão da marca.
- Gerar os ícones PWA que o usuário removeu (`icon-192.png`, `icon-512.png`) a partir do novo logo M, para o manifest continuar instalável.

## 3. Não-objetivos / anti-objetivos

- **Não** renomear `TabCoins`/`TabCash` (moedas do domínio, ~1.800 hits em schema/API/migrations; frente separada).
- **Não** substituir pacotes npm `@tabnews/*` (`@tabnews/forms`, `@tabnews/helpers`, `@tabnews/config`, `@tabnews/infra`, `@tabnews/ui` em devDeps) — são pacotes externos; imports ficam.
- **Não** remover a rota `/feed` ("Meu feed" é feature) nem `/recentes/rss`, `/rss`, `/rss.xml` (RSS real continua; só o link "RSS" do Footer sai).
- **Não** reescrever histórico: `docs/superpowers/**`, `docs/audit/**`, `docs/relatorio-*.md` ficam como registro datado. `LICENSE` mantém o copyright MIT original e ganha linha MARCO.
- **Não** criar domínio, DNS, e-mail real, deploy ou provedor de contato.
- **Não** rodar `migration:run`/`migration:seed` contra Neon; não alterar schema/migrations.
- **Não** corrigir os problemas pendentes de outra frente (hydration `#418/#423`, flakes de e-mail da integração) — só não piorar.
- **Não** renomear o diretório local do repo (`D:\portifolios\tabnews` continua sendo o path).

## 4. Restrições

- PT-BR, código real, sem pseudocódigo; validar antes de declarar pronto.
- Nunca rodar `next dev` via shell comum — usar o helper `C:\Users\Jonathas\AppData\Local\Temp\opencode\p3-t8-env.mjs`.
- Nunca imprimir/reproduzir segredos; edições em `.env*` sem exibir valores.
- Testes de integração sempre contra Postgres local (Docker `postgres-dev`, porta 5433); `infra/database.js` ignora `DATABASE_URL` quando `NODE_ENV=test` — invariante mantida.
- Commits semânticos locais; **não fazer push sem OK explícito**.
- Nunca commitar `.superpowers/**`, `.env*`, `memory/`.
- Antes de cada commit: `npx prettier --write <arquivos>` e `npx eslint <arquivos> --max-warnings 0` (pre-commit lint-staged também roda).
- Mudanças do usuário em `public/` (novos assets M + deleções) estão no working tree e fazem parte desta frente — não descartar.

## 5. Abordagens consideradas

### A — Branch única `rename-marco-neon`, passes ordenados com commits semânticos (escolhida pelo usuário)

Um único branch com passes temáticos, cada um com seus commits: marca/e-mails → rotas/páginas/RSS → assets → env/Neon/scripts → docs → testes/validação. Vantagens: um único ponto de rollback, revisão por commits temáticos, sem merges encadeados. Custo: commits intermediários deixam testes vermelhos até o passe de testes; aceitável porque o branch só é integrado no final.

### B — Vários branches/PRs por área

Um branch por passe, merge em cadeia. Revisão mais granular, mas cada PR depende do anterior, mais overhead e mais estados intermediários quebrados. Descartada: repo solo, sem revisão externa.

### C — Commit único big-bang

Tudo em um commit. Rápido, mas impossível revisar, rollback grosseiro e alto risco de perder detalhe. Descartada.

**Escolha:** A.

## 6. Decisões já tomadas (não reabrir)

### Marca e textos

- Nome exibido: **Marco** (título, wordmark, e-mails). Identificadores técnicos em minúsculo: `marco`.
- Sem domínio real: placeholders `https://marco.local` em exemplos/previews; runtime continua usando `webserver.host` (env); remetentes via `EMAIL_FROM`/`NEWSLETTER_FROM` com fallback `Marco <nao-responda@marco.local>`; VAPID fallback `mailto:nao-responda@marco.local`.
- Sem contato: `/contato` deletada; nenhuma frase com "página de contato" ou e-mail de contato em Ética, Expediente, Privacidade, Política de Correções, Termos de Uso, FAQ. Endereço físico (`Rua Antônio da Veiga...`) sai do layout de e-mail.
- Termos/Privacidade: sem domínio e sem titular inventado (não citar `Filipe Deschamps Tech Inc.` nem inventar empresa; reescrever a cláusula de propriedade de forma neutra).
- `TabCoins`/`TabCash` ficam. `@tabnews/*` ficam.
- Identificadores internos que mudam:
  - `@/TabNewsUI` → `@/MarcoUI` (pasta `pages/interface/components/TabNewsUI` → `MarcoUI`).
  - `x-tabnews-signature` → `x-marco-signature` (`models/billing.js`).
  - Username reservado `'tabnews'` → `'marco'` (`models/validator.js`).
  - `CONSENT_STORAGE_KEY`: `'tabnews-analytics-consent'` → `'marco-analytics-consent'`.
  - `CACHE_VERSION`: `'tabnews-v3'` → `'marco-v3'`; push tag `tabnews-push` → `marco-push`.
  - `ISSUER` TOTP `'TabNews'` → `'Marco'`.
  - User-Agent `TabNewsIngestion/1.0` → `MarcoIngestion/1.0`.
  - `package.json` name `marco`; repository/bugs/homepage → `jonathasfrontend/portaldenoticias`.
- Páginas removidas: `/contato`, `/sobre`, `/museu/**` (inclui `/museu/evolucao-do-tabnews`), assets `public/museu/`, `public/brand/`, `CONTRIBUTING.md`.
- Footer: remove links Contato, GitHub, Museu, RSS, Sobre. Mantém Correções, Ética, Expediente, FAQ, Privacidade, Status, Termos de Uso.
- 404/500 usam o M novo (sem `public/brand/bot-*.svg`).
- `Head` usa favicon único `/favicon.png` (os `favicon-dark.png`/`favicon-light.png` foram deletados pelo usuário); JSON-LD publisher `Marco`, logo `/favicon.png`.
- Manifest `name`/`short_name` = `Marco`, ícones `icon-192.png`/`icon-512.png` regenerados do M.

### Neon vs Docker

- `.env` (local, untracked): mantém `DATABASE_URL` Neon; recebe de volta os `POSTGRES_*` locais (Docker 5433) para testes/orchestrator/compose; `VAPID_SUBJECT` atualizado para `mailto:nao-responda@marco.local`.
- `.env.development.local`: remover `DATABASE_URL` (deixa `RATE_LIMITS`).
- `.env.production.local`: remover `DATABASE_URL` (deixa `EMAIL_*` mailcatcher + `RATE_LIMITS`).
- `.env.example`: documenta o split (runtime = `DATABASE_URL` Neon; testes = `POSTGRES_*` Docker), `EMAIL_FROM`, `NEWSLETTER_FROM`, `VAPID_SUBJECT` novos.
- `npm run dev` deixa de rodar `services:seed`/`services:stop` → `"dev": "npm run next"`. `npm run test` continua subindo Docker (`preconcurrently`).
- Neon já tem 46/46 migrations; nada a aplicar.

## 7. Design por passe

### Passe 1 — Marca em código, modelos, e-mails e textos

**1.1 `@/TabNewsUI` → `@/MarcoUI`**

- `git mv pages/interface/components/TabNewsUI pages/interface/components/MarcoUI`.
- Trocar imports/mocks `@/TabNewsUI` → `@/MarcoUI` em `pages/**`, `models/**`, `tests/**` (113 arquivos, inclui docs vivas `docs/prd/02-ux-ui.md`; **não** tocar `docs/audit/**`, `docs/superpowers/**`).
- `tests/unit/styles/migration-manifest.json`: path `pages/interface/components/TabNewsUI/icons/index.js` → `MarcoUI`.
- Não tocar em `@tabnews/*`.

**1.2 `models/transactional/**`\*\*

- `components/default-layout.jsx`: "Equipe TabNews" → "Equipe Marco" (texto e JSX); remover linha de endereço `Rua Antônio da Veiga, 495, Blumenau, SC, 89012-500`; `<Img src="https://marco.local/favicon.png" ... alt="Marco" />`.
- `emails/*.jsx`: "TabNews" → "Marco" em textos/previewText; `PreviewProps` com URLs `https://tabnews.com.br/...` → `https://marco.local/...`.

**1.3 Modelos e envio**

- Remetente: adicionar helper em `infra/email.js` (export nomeado, ex.: `getEmailFrom()` ou `DEFAULT_EMAIL_FROM`) retornando `process.env.EMAIL_FROM || 'Marco <nao-responda@marco.local>'`; usar em `models/activation.js`, `models/email-confirmation.js`, `models/notification.js` (3 ocorrências), `models/recovery.js`.
- `models/activation.js`: subject `Ative seu cadastro no Marco`.
- `models/subscription.js`: assuntos `Resumo diário do Marco` / `Resumo semanal do Marco`; `from: process.env.NEWSLETTER_FROM ?? 'Marco <nao-responda@marco.local>'` (2x); textos/subject de confirmação "newsletter do Marco".
- `models/push-subscription.js`: fallback `mailto:nao-responda@marco.local`.
- `models/billing.js`: header `x-marco-signature`.
- `models/user-totp.js`: `ISSUER = 'Marco'`.
- `models/validator.js`: `'tabnews'` → `'marco'` na lista de reservados.
- `models/rss.js`: `title: 'Marco'`.
- `jobs/ingest-feeds.js`: `USER_AGENT = 'MarcoIngestion/1.0 (+bot; atribuição obrigatória)'`.
- `models/health.js:50`: comentário neutro (sem "tabnews").
- `infra/database.js:40`: remover a linha de comentário com a URL do issue antigo (manter a explicação técnica).

**1.4 Componentes (`pages/interface/components/**`)\*\*

- `Footer/index.js`: remove links Contato/GitHub/Museu/RSS/Sobre; texto da marca `TabNews` → `Marco`; mantém ícone `CgTab`.
- `Header/index.js`: wordmark `<span>Tab</span><span>News</span>` → `Marco` (mantendo classes; sugestão: `Marco` com destaque de cor opcional, sem inventar "M" isolado).
- `Head/index.js`: título default `Marco: Conteúdos para quem trabalha com Programação e Tecnologia`; favicon único `/favicon.png` (remover `useMediaQuery`/`systemTheme` e import órfão); `<link rel="alternate" ... title="Marco: Recentes">`; `og:site_name` `Marco`; `apple-mobile-web-app-title` `Marco`; JSON-LD publisher `Marco` + logo `${webserverHost}/favicon.png`; sufixo `<title>` `` `${title} · Marco` ``.
- `SearchBox/index.js`: `aria-label` e `DialogTitle` → `Buscar no Marco`.
- `Turnstile/index.js`: texto `do Marco`.
- `ConsentBanner/index.js`: `CONSENT_STORAGE_KEY = 'marco-analytics-consent'`.
- `Content/index.js`: linha ~373 — remover link `filipedeschamps/tentando-construir...`; reescrever a confirmação de publicação curta sem link (texto neutro sobre conteúdo com valor concreto); linha ~507 erro `ao Marco`.
- `EditorialPanel/index.js`: erro `ao Marco`.

**1.5 Páginas — strings de marca e erros**

- Mensagens "Não foi possível se conectar ao TabNews" → "ao Marco" em: `pages/[username]/index.public.js:233`, `pages/cadastro/index.public.js:80`, `pages/cadastro/recuperar/[token].public.js:76`, `pages/cadastro/recuperar/index.public.js:105`, `pages/conta/seguranca/index.public.js:13`, `pages/login/index.public.js:115`, `pages/perfil/index.public.js:172`, `pages/painel/capa/index.public.js:117,150` (variante "conectar ao TabNews").
- `pages/index.public.js`: title `Marco: notícias e análises de tecnologia`; `image_alt: 'Marco'`.
- `pages/login/index.public.js:162`: `Novo no Marco?`.
- `pages/moderacao/usuarios/[page]/index.public.js:68,73`: `Lista de usuários do Marco.`.
- `pages/recentes/classificados|comentarios|pagina|todos/[page]/index.public.js`: descriptions → Marco.
- `pages/painel/capa/index.public.js:76,200`: exemplo/placeholder `https://marco.local/autor/slug`.
- `pages/status/index.public.js:181-184`: remover bloco de contribuidores (`contributors-img` + link `filipedeschamps`); manter o resto.
- `middleware.public.js:18`: mensagem sem domínio fixo — usar `webserver.host` (já importado no arquivo): `` `Host não autorizado. Por favor, acesse ${webserver.host}.` ``.

**1.6 Páginas institucionais e remoções**

- Deletar: `pages/contato/index.public.js`, `pages/sobre/index.public.js`, `pages/museu/**`, `public/museu/`, `CONTRIBUTING.md`.
- `pages/faq/index.public.js`: reescrever removendo links `github.com/filipedeschamps/**` (issues, PRs, security advisories, deployments, CONTRIBUTING), a pergunta "Como posso fazer testes no site do TabNews?" e canais de contato; manter conceitos (TabCoins, TabCash, regras de conteúdo, relevância, qualidade) com nome Marco; ids/âncoras `tabnews` → `marco` e links internos coerentes.
- `pages/termos-de-uso/index.public.js`: marca Marco; remover e-mail `contato@tabnews.com.br` (cláusula de segurança reescrita sem canal), links do repo original/PR no changelog, menção a `Filipe Deschamps Tech Inc.` e domínio; cláusula de propriedade neutra sem titular inventado; manter numeração/estrutura.
- `pages/privacidade/index.public.js`: marca Marco; seção "Seus direitos" sem `/contato` (ex.: solicitação pelos recursos da própria conta; exclusão da conta remove dados pessoais preservando histórico público conforme Termos).
- `pages/politica-de-correcoes/index.public.js`: marca Marco; "Como pedir uma correção" sem `/contato` (campo de correção para autores e editores).
- `pages/etica/index.public.js`: marca Marco; "Denúncias" sem `/contato` (campo de correção na matéria / fluxo editorial interno, sem inventar canal).
- `pages/expediente/index.public.js`: marca Marco; "Como falar com o expediente" sem `/contato`, sem e-mail e sem link de Termos para segurança; manter apenas campos internos (correção na matéria; privacidade conforme Política de Privacidade).
- Conferir que não sobrou `href="/contato"`, `href="/sobre"`, `href="/museu"` em nenhum arquivo.

**1.7 Config, assets-texto e infra**

- `package.json`: `name: "marco"`, description coerente com portal de notícias, `repository.url` `git+https://github.com/jonathasfrontend/portaldenoticias.git`, `bugs.url` `https://github.com/jonathasfrontend/portaldenoticias/issues`, `homepage` do repo novo (sem domínio inventado). Sincronizar `package-lock.json` (name nos 2 lugares; sem mudar árvore de deps).
- `public/manifest.json`: `name`/`short_name` `Marco`.
- `public/sw.js`: comentário inicial, `CACHE_VERSION = 'marco-v3'`, títulos push `Marco` (2x), tag `marco-push`.
- `.env.example`: `VAPID_SUBJECT="mailto:nao-responda@marco.local"`, `NEWSLETTER_FROM="Marco <nao-responda@marco.local>"`, adicionar `EMAIL_FROM="Marco <nao-responda@marco.local>"`, comentário curto do split `DATABASE_URL` (runtime/Neon) vs `POSTGRES_*` (testes/Docker).
- `infra/docker-compose.development.yml`: `name: 'marco'`.
- `infra/provisioning/**/*.tf`: `profile`/`db_name` `"tabnews"` → `"marco"`.
- `infra/scripts/config-umami.js`: `Marco Dev`; `infra/scripts/seed-database.js`: log `Marco`.

### Passe 2 — Assets (logo M)

- Carregar as mudanças já presentes em `public/` (novos `favicon.png`, `favicon.ico`, `favicon-mobile.png`, `apple-touch-icon*.png`, `default-image-share.png`; deleções de `favicon-dark/light/svg`, `icon-192/512`, `.well-known/security.txt`) no commit deste passe.
- Gerar `public/icon-192.png` (192×192) e `public/icon-512.png` (512×512) a partir do M (`favicon-mobile.png`/`favicon.png`): canvas quadrado **branco** (`#ffffff`), M centralizado ocupando ~80% da largura, PNG RGBA. Motivo: o M é largo (~2.5:1) e o teste de PWA exige PNG quadrado 192/512 (lê largura/altura do IHDR). Ferramenta: `System.Drawing` no PowerShell ou script node; validar dimensões/PNG.
- **Builder call (recomendado):** regenerar `apple-touch-icon.png` e `apple-touch-icon-precomposed.png` em 180×180 quadrado branco com o M centralizado (os atuais são 56×22 transparentes, fora do padrão iOS). Se preferir não tocar nos arquivos do usuário, manter como estão e registrar.
- `pages/404.public.js` e `pages/500.public.js`: trocar imports `public/brand/bot-*.svg` por `next/image` apontando para `/favicon-mobile.png` (520×205, ex.: altura ~64–100) ou `/favicon.png`; `alt="Marco"`; ajustar layout (largura maior que o bot quadrado, manter divisor e código 404/500).
- Deletar `public/brand/` (42 SVGs antigos) após remover os usos.
- `public/museu/` já deletado no passe 1.

### Passe 3 — Neon como banco padrão do dev; Docker só testes

- `.env` (local, untracked, sem imprimir valores): adicionar `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_HOST`, `POSTGRES_PORT` locais do Docker (mesmos defaults do `.env.example`/container `postgres-dev`, porta 5433) e `EMAIL_SMTP_HOST=localhost`, `EMAIL_SMTP_PORT=1025`, `EMAIL_HTTP_HOST=localhost`, `EMAIL_HTTP_PORT=1080` (MailCatcher) — necessário para `vitest` (`dotenv.config()` lê `.env`), orchestrator, `docker compose` (interpolação de portas/credenciais) e `npm run test`. Manter `DATABASE_URL` Neon. Atualizar `VAPID_SUBJECT=mailto:nao-responda@marco.local`.
- `.env.development.local`: remover a linha `DATABASE_URL` (manter `RATE_LIMITS`).
- `.env.production.local`: remover a linha `DATABASE_URL` (manter `EMAIL_*` do mailcatcher e `RATE_LIMITS`).
- **Servidor de teste nunca pode falar com Neon.** Sem `DATABASE_URL` em `.env.development.local`, `next dev` leria o Neon do `.env` enquanto o Vitest/orchestrator (`NODE_ENV=test`) dropa e popula o Docker local — mismatch e risco de escrita no Neon. Solução: script portátil `infra/scripts/with-local-db.mjs` que lê `.env` (dotenv), monta `postgresql://user:pass@host:port/db` a partir de `POSTGRES_*` e executa um comando com esse `DATABASE_URL` local no env (o `@next/env` não sobrescreve variável já presente no processo). Flag `--mailcatcher` também força `EMAIL_SMTP_HOST=localhost`, `EMAIL_SMTP_PORT=1025`, `EMAIL_USER=mailcatcher`, `EMAIL_PASSWORD=mailcatcher` (o servidor de teste envia para o MailCatcher, não para o Resend do `.env`).
  - Novo script `"test:server": "node infra/scripts/with-local-db.mjs --mailcatcher next dev"`.
  - `"concurrently"` passa a usar `"npm run test:server"` no lugar de `"npm run next"` (Vitest continua em `NODE_ENV=test`, lendo `POSTGRES_*`/`EMAIL_HTTP_*` do `.env`). Assim `npm run test` segue funcional e 100% local.
- `package.json`: `"dev": "npm run next"` (sem `services:seed`/`services:stop`). `"next": "next dev"` continua sendo o caminho Neon do dev.
- Scripts legados de banco local deixam de estar quebrados: `services:seed` roda `migration:run`/`migration:seed` via `with-local-db.mjs` (o `guard-local-db.js` aceita host local; `seed-database.js` conecta no local); `build:local` e `start:local` idem para o `next build`/`next start` local. `migration:run`/`migration:seed` crus continuam lendo o `.env` (Neon) e sendo bloqueados pelo guard — comportamento intencional.
- Sem mudança de código em `infra/database.js`: `isManagedDatabase = Boolean(DATABASE_URL) && NODE_ENV !== 'test'` já dá o split desejado (runtime dev → Neon; teste → `POSTGRES_*` Docker; servidor de teste → `DATABASE_URL` local via wrapper).
- Dev sem entrega de e-mail: `npm run dev` não sobe MailCatcher e o `.env` usa Resend (`EMAIL_USER=resend`), mas o remetente fallback `marco.local` não é verificável — sem domínio real, e-mail transacional em dev não entrega. Documentar no README (testes usam MailCatcher local; produção configura domínio/`EMAIL_FROM`).
- Validação: subir `next dev` pelo helper e checar `/api/v1/status` com banco saudável (Neon, `neondb`), sem rodar migrations. **Nunca** apontar `POSTGRES_*` para Neon.
- Risco aceito e documentado no README: `npm run build`/`npm start` (NODE_ENV=production) agora usam Neon (antes usavam Postgres local); o build consulta o banco em getStaticProps.

### Passe 4 — Docs

- `README.md`: reescrever para MARCO — o que é (portal de notícias e discussões sobre tecnologia), stack, setup:
  - dependências globais (Node, Docker para testes, Neon como banco de dev via `DATABASE_URL`);
  - `.env` a partir de `.env.example` (Neon `DATABASE_URL` para dev; `POSTGRES_*` Docker só testes);
  - `npm run dev`/`npm run next` sobem com Neon; `npm run test` sobe containers e roda contra Postgres local;
  - comandos de teste por projeto (`--project unit|ui|integration`; integração exige servidor em `:3000`);
  - scripts principais;
  - API pública (mantém nota de uso respeitando Termos de Uso, sem link para domínio antigo);
  - remover "Formas de contribuir", links para `CONTRIBUTING.md`, GitHub/wiki/milestones/contributors antigos;
  - licença MIT (base open source; ver `LICENSE`).
- `docs/prd/*` (docs vivas): produto → Marco; remover domínio/repo antigos onde aparecem como produto (`x-tabnews-signature` → `x-marco-signature`, `tabnews-analytics-consent` → `marco-analytics-consent`, referências a busca "do tabnews.com.br" → busca local); **manter** path `D:\portifolios\tabnews` e registros históricos de `PLAN.md` (comandos/commits passados); `node docs/prd/verify.mjs` deve continuar `ALL PASS`.
- Históricos intactos: `docs/superpowers/**`, `docs/audit/**`, `docs/relatorio-*.md`.
- `LICENSE`: manter as duas linhas atuais (MIT + copyright original) e adicionar linha de copyright do MARCO (ex.: `Marco Copyright (C) 2026-present Jonathas Oliveira`).
- Commitar este design doc (`docs/superpowers/specs/2026-12-22-rename-marco-design.md`).

### Passe 5 — Testes, guarda de marca e validação

**Atualizar expectativas/fixtures:**

- `tests/unit/styles/migration-manifest.json`: remover `pages/contato/index.public.js`, `pages/sobre/index.public.js`, `pages/museu/index.public.js`, `pages/museu/evolucao-do-tabnews/index.public.js`; path `TabNewsUI` → `MarcoUI`.
- `tests/unit/models/transactional/index.test.js` + snapshot: URLs `https://marco.local/...`; regenerar snapshot (`npx vitest run --project unit tests/unit/models/transactional -u`); conferir "Equipe Marco", ausência do endereço, `Img` `marco.local`.
- `tests/unit/models/subscription.test.js`: assuntos `Resumo diário/semanal do Marco`; cobrir fallback de remetente `Marco <nao-responda@marco.local>` quando `NEWSLETTER_FROM` ausente.
- `tests/unit/models/user-totp.test.js`: `issuer=Marco`.
- `tests/unit/interface/pages/conta-seguranca.test.js`: `otpauth://totp/Marco:user?...`.
- `tests/unit/pages/home/index.test.js`: `image_alt: 'Marco'`.
- `tests/unit/interface/components/Head/index.test.js`: host mock `https://marco.local` + URLs esperadas; mocks `@/MarcoUI`.
- Todos os testes com `@/TabNewsUI` → `@/MarcoUI` (mesma troca global do passe 1).
- `tests/integration/pages/institucionais.test.js`: rotas sem `/sobre` e `/contato`; remover assert `href="/sobre"`; adicionar asserts: `/contato`, `/sobre`, `/museu` respondem 404; Footer sem links removidos e com links mantidos.
- `tests/integration/api/v1/fase-3.test.js`: manifest `name`/`short_name` `Marco`.
- `tests/integration/api/v1/contents/rss/get.test.js`: `<title>Marco</title>` (canal e imagem).
- `tests/integration/api/v1/_use-cases/email-delivery.test.js`: subject `Ative seu cadastro no Marco`.
- `tests/integration/api/v1/_use-cases/registration-flow.test.js`: sender `<nao-responda@marco.local>`, subject novo.
- `tests/integration/api/v1/email-confirmation/patch.test.js`: sender `<nao-responda@marco.local>`.
- `tests/integration/api/v1/users/[username]/patch.test.js`: sender `<nao-responda@marco.local>`.
- `tests/integration/api/v1/billing/webhook/post.test.js`: `'x-marco-signature'`.
- `tests/integration/api/v1/fase-1.test.js`: e-mails `@tabnews.com.br` → `@marco.local`.
- Testes de contents (`post.test.js`, `[username]/[slug]/patch.test.js`, `get.test.js`, `root/get.test.js`): `source_url` com `tabnews.com.br` → `marco.local` (ex.: `https://marco.local/`, `http://www.marco.local/`, `https://marco.local/museu`); `post.test.js` ~1146: title `Marco`, slug `marco`, source_url `http://www.marco.local/`; ~1183: title `Marco: Onde Tudo Começou`, slug `marco-onde-tudo-comecou`; `#:~:text=TabNews,-Status` → `#:~:text=Marco,-Status`.
- Unit de remetente/email: garantir que testes de integração que esperam fallback não sejam afetados por `EMAIL_FROM` ambiente (limpar `process.env.EMAIL_FROM` em setup/beforeEach se necessário).

**Nova guarda de regressão da marca:**

- Teste unitário novo (ex.: `tests/unit/brand-guard.test.js`) varrendo `pages/`, `models/`, `infra/`, `jobs/`, `public/` (extensões `.js/.jsx/.json/.tf/.yml/.html/.css`) e falhando se encontrar `tabnews` (case-insensitive) fora da allowlist `@tabnews/` (imports de pacotes) — e falhando se encontrar `filipedeschamps` ou `tabnews.com.br`. Exceções explícitas: nenhuma em `pages/models/infra/jobs/public`; se `infra` tiver `@tabnews/` imports, allowlist cobre. Não varrer `docs/**`, `tests/**`, `LICENSE`, `package-lock.json` (nome de pacote `@tabnews/*` pode aparecer no lock).

**Validação final (obrigatória antes de "pronto"):**

1. `npx prettier --write` + `npx eslint <arquivos> --max-warnings 0` nos arquivos tocados (e `npm run lint` se viável).
2. `npx vitest run --project unit` → verde.
3. `npx vitest run --project ui` → verde.
4. Integração: `npm run test` (sobe Docker, servidor local via `test:server` + Vitest em `NODE_ENV=test`) ou servidor `:3000` pelo helper (`p3-t8-env.mjs start` com `P3_EMAIL_LOCAL=1`); rodar ao menos os arquivos afetados (institucionais, rss, fase-1, fase-3, email-delivery, registration-flow, email-confirmation, users patch, billing webhook, contents post/patch/get/root, styles/migration-guard). Conferir que o servidor de teste conecta no Postgres local (nunca Neon). Comparar com baseline conhecido (falhas pré-existentes de hydration `#418/#423` e flakes de mailcatcher não são regressão desta frente; qualquer falha nova é).
5. `npm run build` **contra Neon** (caminho aceito de produção: `.env` + `.env.production.local` sem `DATABASE_URL` → Neon; não usar o modo `build` do helper, que força `DATABASE_URL` local) → sucesso; `npm run verify:inline-scripts` → passa.
6. `node docs/prd/verify.mjs` → `ALL PASS`.
7. Smoke pelo helper: `/api/v1/status` healthy (Neon `neondb`), `/` 200, `/contato` `/sobre` `/museu` 404, `/recentes/rss` título `Marco`, `/manifest.json` `Marco` + ícones 192/512 existindo como PNG.
8. `git grep -i "tabnews"` nos caminhos de código: só `@tabnews/`; `git grep -i "filipedeschamps"` em `pages/models/infra/jobs/public` → zero.
9. Testar os caminhos locais: `npm run services:seed` (Docker local, guard passa) e `npm run test` (servidor de teste no Postgres local + MailCatcher, sem tocar Neon).

## 8. Riscos e mitigação

| Risco                                                                                        | Mitigação                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CONSENT_STORAGE_KEY` novo reseta consentimento de analytics em navegadores existentes       | Aceito (sem produção ainda); documentado.                                                                                                                                                             |
| `x-marco-signature` quebra webhook externo configurado com header antigo                     | Nenhum consumidor real; provider dev/testes atualizados juntos.                                                                                                                                       |
| Remover `DATABASE_URL` de `.env.production.local` faz `npm run build`/`start` usarem Neon    | Decisão aprovada; documentar no README e `.env.example`; build só lê dados.                                                                                                                           |
| Testes de integração rodam `drop schema`                                                     | Invariante: `NODE_ENV=test` ignora `DATABASE_URL` e usa `POSTGRES_*` Docker; nunca apontar `POSTGRES_*` para Neon.                                                                                    |
| `marco.local` não resolve                                                                    | É placeholder de dev/exemplos; runtime usa `webserver.host` e envs de remetente; sem domínio real por decisão do usuário.                                                                             |
| Favicon único `/favicon.png` (M escuro em fundo transparente) perde contraste em tema escuro | Aceito até existir variante dark; o usuário deletou as versões dark/light antigas.                                                                                                                    |
| Ícone PWA quadrado a partir de logo largo (~2.5:1) pode ficar pequeno                        | Canvas branco com M centralizado a ~80% da largura; validar visualmente 192/512.                                                                                                                      |
| Falhas pré-existentes da integração (hydration `#418/#423`, mailcatcher) mascaram regressão  | Rodar arquivos afetados e comparar com baseline; registrar o que falhou e por quê.                                                                                                                    |
| `npm run test` com `next dev` lendo Neon enquanto testes usam Docker                         | `test:server` (`with-local-db.mjs --mailcatcher`) força `DATABASE_URL` local no processo do servidor; validar em `/api/v1/status` do servidor de teste que o banco é local antes de rodar integração. |
| Dev sem e-mail entregável (Resend rejeita `marco.local`)                                     | Sem domínio real por decisão do usuário; README explica que testes usam MailCatcher e produção configura domínio/`EMAIL_FROM`.                                                                        |
| `package-lock.json` dessincronizado                                                          | Atualizar só `name` (2 lugares) ou `npm install --package-lock-only --ignore-scripts`; conferir diff sem mudança de deps.                                                                             |
| Assets do usuário em `public/` não commitados                                                | Incluir no passe 2 antes de qualquer limpeza de `public/brand`.                                                                                                                                       |

## 9. Deixado para o builder

- Copy final das seções reescritas de FAQ, Termos de Uso, Privacidade, Política de Correções, Ética e Expediente — PT-BR, preservando sentido legal/editorial, sem inventar titular, domínio ou canal de contato.
- Texto novo da confirmação de publicação curta em `Content/index.js` (sem link externo).
- Ferramenta/script de geração dos PNGs 192/512 (e, se fizer o call recomendado, 180×180 do apple-touch).
- Ajuste visual fino de 404/500 com o logo M largo.
- Granularidade e ordem exata dos commits semânticos dentro de cada passe.
- Decidir se `docs/prd/PLAN.md` mantém comandos/commits históricos (recomendado: manter; atualizar só prosa de produto).
- Limpar `process.env.EMAIL_FROM` em testes que dependem do fallback, se necessário.
- Implementação exata de `infra/scripts/with-local-db.mjs` (parsing do `.env` com dotenv, defaults iguais ao `.env.example`, `spawnSync` com `shell: true` e `stdio: 'inherit'`, propagação do exit code).
- Como validar o build contra Neon sem o override do helper (rodar `npm run build` direto com `NEXT_BUILD_CPUS=1` ou adicionar flag no helper fora do repo).

## 10. Critérios de aceite

- Nenhuma ocorrência de `tabnews`/`TabNews`/`filipedeschamps` em `pages/`, `models/`, `infra/`, `jobs/`, `public/` fora de imports `@tabnews/*` (guarda automatizada passando).
- `/contato`, `/sobre`, `/museu` retornam 404; Footer sem Contato/GitHub/Museu/RSS/Sobre; nenhuma página cita canal de contato, domínio antigo ou titular antigo.
- E-mails transacionais e newsletter com marca Marco, sem endereço físico, sem domínio antigo; remetente configurável por `EMAIL_FROM`/`NEWSLETTER_FROM` com fallback `Marco <nao-responda@marco.local>`.
- RSS com título `Marco`; manifest `Marco` com ícones 192/512 PNG válidos; service worker `marco-v3`; `Head` com título/sufixo/OG/JSON-LD Marco e favicon `/favicon.png`.
- `npm run dev`/`npm run next` usam Neon (`DATABASE_URL` do `.env`) sem rodar seed/migrations; testes usam Postgres local via `POSTGRES_*` no `.env`; `npm run test` mantém servidor e Vitest no Postgres local (nunca Neon) e MailCatcher local.
- Unit e UI verdes; integração sem falhas novas vs. baseline; build passa; `docs/prd/verify.mjs` ALL PASS; smoke em `/api/v1/status` healthy.
- Commits semânticos no branch `rename-marco-neon`; nada de push; nada de `.env*`/`.superpowers/**`/`memory/` commitados.
