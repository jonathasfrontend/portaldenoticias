# Rename TabNews -> MARCO + Neon local workflow

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renomear a marca visível/API pública "TabNews" para "MARCO", remover páginas/links legados (Contato, GitHub, Museu, RSS, Sobre/footer links) e migrar o fluxo local para Neon como banco padrão do `npm run next`, mantendo Docker apenas para serviços auxiliares/testes locais isolados.

**Architecture:** Mudança em passes ordenados e reversíveis por commit: (1) contrato de marca + remetente de e-mail com fallback seguro, (2) rotas/páginas/links/RSS, (3) assets/manifest/SW/SEO, (4) env + wrapper de DB local para scripts de teste/seed, (5) docs e sweep de testes com guarda anti-regressão. Identificadores internos públicos/operacionais mudam (`@/MarcoUI`, `x-marco-signature`, `marco-*`); pacotes `@tabnews/*` e nomes de tabela/SQL históricos ficam.

**Tech Stack:** Next.js (pages router), React, Node ESM/CJS (`.mjs` wrapper), Vitest (unit/ui/integration), node-pg-migrate, nodemailer, Docker Compose (mailcatcher/umami/postgres local auxiliar), Neon/Postgres.

**Spec:** `docs/superpowers/specs/2026-12-22-rename-marco-design.md`

## Global Constraints

- Não commitar `.superpowers/**`, `memory/`, `$null`, `.env*`, credenciais ou dumps.
- Nunca exibir valores de segredos/`DATABASE_URL`; ao editar `.env*`, mascarar.
- Não rodar `npm run migration:run` / `npm run migration:seed` contra Neon sem confirmação explícita; o guard atual já bloqueia remoto.
- Não iniciar `next dev` por shell comum; usar helper `C:\Users\Jonathas\AppData\Local\Temp\opencode\p3-t8-env.mjs` quando precisar subir servidor.
- `npm run next` (dev padrão) passa a usar Neon via `.env` local. Testes de integração continuam no Postgres local isolado via wrapper.
- Commits semânticos, pequenos, locais. Não push sem OK explícito.
- Antes de cada commit: `npx eslint <arquivos tocados> --max-warnings 0` e `npx prettier --write <arquivos tocados>`.
- Validação alvo: `npx vitest run --project unit`, `--project ui`; integração só com servidor local isolado (`npm run dev` wrapper de teste) quando houver ambiente.
- Assets novos em `public/` (wordmarks M + deleções já no working tree) fazem parte da frente; não descartar. Não sobrescrever `apple-touch-icon*.png` sem confirmação (ver Handoff).

## Decisões de plano (gaps do spec §9 resolvidos)

- **Contato/canal:** sem página `/contato`, sem e-mail/domínio inventado. Institucionais usam texto neutro "responsáveis pelo projeto / canais oficiais do projeto" (sem URL nova).
- **Confirmação curta (`Content/index.js`):** mantém aviso, remove link para tabnews e tom "encarecidamente"; novo texto: "⚠ Atenção: Publicações curtas têm menor chance de qualificação. Considere adicionar contexto, fontes ou detalhes para aumentar o valor da publicação."
- **Apple-touch 180x180:** manter arquivos atuais do usuário (56x22) nesta execução; registrar no handoff a recomendação de regenerar 180x180.
- **Ícones 192/512:** gerar por script Node (`node --input-type=module`) usando `sharp` se disponível; se indisponível, gerar PNG via canvas simples com pacote já presente? (ver Task 7 - fallback: usar `npx --yes sharp-cli` não; preferir script com `node` + `zlib` puro não trivial). Plano usa script determinístico com `sharp` já instalado? Não está no package.json. Então Task 7 cria um gerador pequeno via PowerShell/.NET-less? Em Windows, usar `node` + `Jimp` não instalado. **Fallback concreto:** escrever PNGs mínimos válidos gerados por script Node com buffer PNG artesanal (RGB branco + letra M raster simples) — script salvo em `infra/scripts/generate-brand-icons.mjs`, executado uma vez, saída versionada.
- **Build de validação:** rodar `npm run build` (Next direto, lê `.env*`/Neon) só como smoke local se ambiente permitir; não usar wrapper local-db para build. Registrar resultado honesto.
- **Wrapper local DB:** `infra/scripts/with-local-db.mjs` carrega `.env`, `.env.local`, `.env.development.local` via `dotenv`/`dotenv-expand` na mesma precedência prática do projeto (base + local override), depois força `DATABASE_URL=postgres://$POSTGRES_USER:$POSTGRES_PASSWORD@$POSTGRES_HOST:$POSTGRES_PORT/$POSTGRES_DB` e `NODE_ENV` preservado; `--mailcatcher` força `EMAIL_SMTP_HOST/PORT` e `EMAIL_HTTP_HOST/PORT` para valores locais. Executa comando filho com `spawnSync` (`shell: true`, `stdio: 'inherit'`, env mesclado) e sai com o status do filho.

## File Structure

**Criar**

- `infra/scripts/with-local-db.mjs` — monta env local isolado (DB local + mailcatcher opcional) e executa comando.
- `infra/scripts/generate-brand-icons.mjs` — gera `public/icon-192.png` e `public/icon-512.png` (quadrado branco, M centralizado).
- `tests/unit/infra/brand-guard.test.js` — guarda contra volta de "TabNews/tabnews.com.br" em código/contratos públicos (allowlist explícita).

**Modificar (código)**

- `infra/email.js` — exporta `getDefaultFrom()` e usa fallback `Marco <nao-responda@marco.local>`.
- `models/activation.js`, `models/recovery.js`, `models/email-confirmation.js`, `models/notification.js`, `models/subscription.js` — subject/from MARCO.
- `models/push-subscription.js` — VAPID subject fallback.
- `models/billing.js` — header `x-marco-signature`.
- `models/user-totp.js` — issuer `Marco`.
- `models/validator.js` — username reservado `marco`.
- `models/rss.js` — título/imagem MARCO, import `@/MarcoUI`.
- `models/health.js`, `infra/database.js` — comentário/sem marca.
- `jobs/ingest-feeds.js` — User-Agent Marco.
- `infra/scripts/config-umami.js`, `infra/scripts/seed-database.js` — logs MARCO.
- `pages/interface/components/Head/index.js` — metadados MARCO.
- `pages/interface/components/Header/index.js` — wordmark MARCO.
- `pages/interface/components/Footer/index.js` — links mínimos MARCO.
- `pages/interface/components/Content/index.js` — remove link tabnews na confirmação curta + mensagens de conexão.
- `pages/interface/components/SearchBox/index.js`, `Turnstile/index.js`, `EditorialPanel/index.js`, `ConsentBanner/index.js` — strings MARCO.
- `pages/interface/index.js` (se necessário) — exporta de `MarcoUI`? (barrel já aponta `./components`; manter).
- `pages/interface/components/*` — mover pasta `TabNewsUI` -> `MarcoUI` (rename de diretório) e atualizar imports.
- `pages/404.public.js`, `pages/500.public.js` — ícone M novo + alt.
- `pages/_app.public.js` (só se houver referência), `pages/index.public.js`, `pages/[username]/index.public.js`, `pages/cadastro/**`, `pages/conta/seguranca/index.public.js`, `pages/login/index.public.js`, `pages/perfil/index.public.js`, `pages/moderacao/usuarios/[username]/index.public.js`, `pages/painel/capa/index.public.js`, `pages/status/index.public.js`, `pages/recentes/**` — strings/links MARCO.
- `pages/sobre/index.public.js`, `pages/faq/index.public.js`, `pages/termos-de-uso/index.public.js`, `pages/privacidade/index.public.js`, `pages/etica/index.public.js`, `pages/politica-de-correcoes/index.public.js`, `pages/expediente/index.public.js` — copy neutra MARCO.
- `middleware.public.js` — mensagem genérica com host dinâmico.
- `public/manifest.json`, `public/sw.js` — MARCO/cache/tag.
- `package.json` — name/description/repo/bugs/homepage/author/keywords/scripts.
- `infra/docker-compose.development.yml` — `name: marco`.
- `.env.example` — documentação split local/Neon.

**Modificar (testes)**

- `tests/unit/models/transactional/index.test.js` (+ snapshot)
- `tests/unit/models/subscription.test.js`
- `tests/unit/models/user-totp.test.js`
- `tests/unit/infra/email.test.js`
- `tests/unit/interface/components/Head/index.test.js`
- `tests/unit/interface/pages/conta-seguranca.test.js`
- `tests/unit/pages/home/index.test.js`
- `tests/integration/pages/institucionais.test.js`
- `tests/integration/api/v1/billing/webhook/post.test.js`
- `tests/integration/api/v1/fase-3.test.js`
- `tests/integration/api/v1/contents/rss/get.test.js` (snapshot/expect)
- `tests/integration/api/v1/_use-cases/*` e outros com `@tabnews.com.br`/`tabnews` onde for contrato de marca (não mexer em slugs/fixtures irrelevantes além do necessário).
- `tests/unit/styles/migration-manifest.json` (se citar TabNewsUI/rotas removidas).

**Deletar**

- `pages/contato/index.public.js`
- `pages/github/index.public.js` (se existir) / rota github (confirmado: não há page; só link)
- `pages/museu/index.public.js`, `pages/museu/evolucao-do-tabnews/index.public.js`
- `public/museu/*`, `public/brand/*` (assets legados)
- `CONTRIBUTING.md`

**Renomear (diretório)**

- `pages/interface/components/TabNewsUI/` -> `pages/interface/components/MarcoUI/`

## Review Focus

1. **Contrato de marca público** (dono: Task 10/11, teste: `tests/unit/infra/brand-guard.test.js` + `git grep`) — zero "TabNews" visível/API pública fora allowlist histórica (`@tabnews/*`, SQL/índices, changelog git).
2. **Segurança de DB** (dono: Task 8, teste: `tests/integration/infra/email.test.js` roda com wrapper; guard ainda bloqueia remoto) — `npm run next` usa Neon; scripts de teste/seed/migration não apontam para Neon por acidente.
3. **Sem canal falso** (dono: Task 6, teste: `tests/integration/pages/institucionais.test.js` + grep por `contato@|/contato|filipedeschamps/tabnews.com.br`) — nenhuma página/domínio/e-mail inventado.
4. **Identidade interna coerente** (dono: Tasks 2-5/7, testes: unit de models/head/totp/billing) — header/remetente/issuer/signature/cache/push/tag alinhados a MARCO.
5. **Regressão de rotas/SEO** (dono: Tasks 5/7/10, testes: institucionais + rss/fase-3) — rotas removidas somem do footer/sitemap/manifest; RSS/manifest/SW válidos.

## Task 1: Preparar branch de trabalho

**Files:**

- Modify: none (git only)

- [ ] **Step 1: Confirmar estado limpo da frente**

Run: `git status --short`
Expected: apenas arquivos desta frente (`public/*` modificados/deletados, `docs/superpowers/specs/2026-12-22-rename-marco-design.md`, possivelmente `docs/superpowers/plans/2026-12-22-rename-marco-neon.md` não rastreado) e `$null` ignorável. Se houver lixo estranho, parar.

- [ ] **Step 2: Criar branch**

Run: `git checkout -b rename-marco-neon`
Expected: branch criada a partir de `redesign-tailwind-ui`.

- [ ] **Step 3: Commit do spec/plan (docs de trabalho da frente)**

Run:

```bash
git add docs/superpowers/specs/2026-12-22-rename-marco-design.md docs/superpowers/plans/2026-12-22-rename-marco-neon.md
git commit -m "docs: planejar rename MARCO e fluxo Neon"
```

Expected: commit apenas com docs da frente.

## Task 2: Remetente de e-mail e contrato de marca nos models

**Files:**

- Modify: `infra/email.js`
- Modify: `models/activation.js`
- Modify: `models/recovery.js`
- Modify: `models/email-confirmation.js`
- Modify: `models/notification.js`
- Modify: `models/subscription.js`
- Test: `tests/unit/infra/email.test.js`
- Test: `tests/unit/models/subscription.test.js`

- [ ] **Step 1: Escrever teste de fallback do remetente (infra/email)**

Em `tests/unit/infra/email.test.js`, adicionar:

```js
describe('infra/email > getDefaultFrom', () => {
  let originalEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    vi.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  test('usa EMAIL_FROM quando definido', async () => {
    process.env.EMAIL_FROM = 'Marco <custom@example.com>';
    const { getDefaultFrom } = await import('infra/email');
    expect(getDefaultFrom()).toBe('Marco <custom@example.com>');
  });

  test('faz fallback seguro sem domínio real', async () => {
    delete process.env.EMAIL_FROM;
    const { getDefaultFrom } = await import('infra/email');
    expect(getDefaultFrom()).toBe('Marco <nao-responda@marco.local>');
  });
});
```

- [ ] **Step 2: Rodar teste para ver falhar**

Run: `npx vitest run --project unit tests/unit/infra/email.test.js`
Expected: FAIL (export `getDefaultFrom` inexistente).

- [ ] **Step 3: Implementar `getDefaultFrom` em `infra/email.js`**

Adicionar antes do `export default`:

```js
const DEFAULT_EMAIL_FROM = 'Marco <nao-responda@marco.local>';

export function getDefaultFrom() {
  return process.env.EMAIL_FROM || DEFAULT_EMAIL_FROM;
}
```

Manter `export default Object.freeze({ send, triggerSend });`.

- [ ] **Step 4: Atualizar `tests/unit/models/subscription.test.js` para MARCO**

Trocas mínimas:

- `from: 'TabNews <newsletter@tabnews.com.br>'` (2 ocorrências de expectativa) -> `'Marco <newsletter@marco.local>'`
- subjects: `'Resumo diário do TabNews'` -> `'Resumo diário do MARCO'`; `'Resumo semanal do TabNews'` -> `'Resumo semanal do MARCO'`; `'Confirme sua inscrição na newsletter do TabNews'` (2) -> `'Confirme sua inscrição na newsletter do MARCO'`
- manter teste de `NEWSLETTER_FROM` configurável e o `delete process.env.NEWSLETTER_FROM`.

- [ ] **Step 5: Rodar teste de subscription para ver falhar**

Run: `npx vitest run --project unit tests/unit/models/subscription.test.js`
Expected: FAIL (subjects/from antigos).

- [ ] **Step 6: Atualizar models de e-mail**

Aplicar:

```js
// models/activation.js
from: 'Marco <nao-responda@marco.local>',
subject: 'Ative seu cadastro no MARCO',

// models/recovery.js
from: 'Marco <nao-responda@marco.local>',
subject: 'Recuperação de Senha',

// models/email-confirmation.js
from: 'Marco <nao-responda@marco.local>',
subject: 'Confirme seu novo email',

// models/notification.js (3 ocorrências)
from: 'Marco <nao-responda@marco.local>',
// subjects mantêm estrutura, só marca:
subject: `"${...}" comentou em "${...}"` (sem "no TabNews"? não existe hoje) — manter subjects atuais sem "TabNews" além do que já não têm; não alterar texto desnecessário.
```

`models/subscription.js`:

```js
function getDailySubject() {
  return process.env.NEWSLETTER_DAILY_SUBJECT || 'Resumo diário do MARCO';
}

function getWeeklySubject() {
  return process.env.NEWSLETTER_WEEKLY_SUBJECT || 'Resumo semanal do MARCO';
}

function getDigestSender() {
  return process.env.NEWSLETTER_FROM || 'Marco <nao-responda@marco.local>';
}

function getConfirmationSender() {
  return process.env.NEWSLETTER_FROM || 'Marco <nao-responda@marco.local>';
}
```

E no email de confirmação da inscrição:

```js
html: '<p>Confirme sua inscrição na newsletter do MARCO.</p>',
text: 'Confirme sua inscrição na newsletter do MARCO.',
subject: 'Confirme sua inscrição na newsletter do MARCO',
```

(Manter uso de `getDigestSender()`/`getConfirmationSender()` já existente.)

- [ ] **Step 7: Rodar testes alvo**

Run: `npx vitest run --project unit tests/unit/infra/email.test.js tests/unit/models/subscription.test.js`
Expected: PASS.

- [ ] **Step 8: Lint/format + commit**

Run:

```bash
npx eslint infra/email.js models/activation.js models/recovery.js models/email-confirmation.js models/notification.js models/subscription.js tests/unit/infra/email.test.js tests/unit/models/subscription.test.js --max-warnings 0
npx prettier --write infra/email.js models/activation.js models/recovery.js models/email-confirmation.js models/notification.js models/subscription.js tests/unit/infra/email.test.js tests/unit/models/subscription.test.js
git add infra/email.js models/activation.js models/recovery.js models/email-confirmation.js models/notification.js models/subscription.js tests/unit/infra/email.test.js tests/unit/models/subscription.test.js
git commit -m "fix(email): renomear remetentes e assuntos para MARCO"
```

## Task 3: Templates transacionais e preview props

**Files:**

- Modify: `models/transactional/components/default-layout.jsx`
- Modify: `models/transactional/emails/activation.jsx`
- Modify: `models/transactional/emails/confirmation.jsx`
- Modify: `models/transactional/emails/notification.jsx`
- Modify: `models/transactional/emails/recovery.jsx`
- Modify: `models/transactional/emails/daily-digest.jsx`
- Modify: `models/transactional/emails/firewall.jsx` (só se contiver marca; revisar)
- Test: `tests/unit/models/transactional/index.test.js`
- Test: `tests/unit/models/transactional/__snapshots__/index.test.js.snap`

- [ ] **Step 1: Atualizar expectativas do teste transacional**

Em `tests/unit/models/transactional/index.test.js`, trocar:

- `https://tabnews.com.br/` -> `https://marco.local/` (todas as ocorrências de URL de exemplo)
- manter estrutura do teste.

- [ ] **Step 2: Rodar teste para ver falhar**

Run: `npx vitest run --project unit tests/unit/models/transactional/index.test.js`
Expected: FAIL (snapshot/strings antigas).

- [ ] **Step 3: Atualizar templates**

`default-layout.jsx`:

- `DefaultLayoutText` vira:
  ```js
  export const DefaultLayoutText = ({ children }) => `${children}\n\nAtenciosamente, \nEquipe MARCO`;
  ```
- footer `<Text>` idem (sem endereço físico).
- `<Img ... alt="TabNews" ... src="https://www.tabnews.com.br/favicon.png" />` -> `alt="MARCO"` e `src="/favicon.png"`? emails renderizados fora do site precisam URL absoluta; usar `https://marco.local/favicon.png` no template base é coerente com exemplos, mas o envio real usa HTML estático. Melhor usar `https://marco.local/favicon.png` como placeholder seguro (sem domínio real). Também atualizar.
- Considerar prop opcional de baseUrl não necessária; manter simples.

Emails:

- `activation.jsx`: `Clique no link abaixo para ativar seu cadastro no MARCO.`; `PreviewProps.usernameActivationUrl = 'https://marco.local/cadastro/ativar/TOKEN_ID'`.
- `confirmation.jsx`: `Uma confirmação de email foi solicitada no MARCO...`; `https://marco.local/perfil/confirmar-email/TOKEN_ID`.
- `notification.jsx`: PreviewProps `https://marco.local/user2/titulo-publicacao`.
- `recovery.jsx`: `Uma recuperação de senha foi solicitada no MARCO...`; `https://marco.local/perfil/confirmar-email/TOKEN_ID` (manter path real usado hoje).
- `daily-digest.jsx`: `Acesse sua página de Publicações para ver as novidades e escolher quais assuntos deseja receber da newsletter do MARCO.`; PreviewProps `https://marco.local/noticia`.
- `firewall.jsx`: revisar marca; se não houver, manter.

- [ ] **Step 4: Atualizar snapshot**

Run: `npx vitest run --project unit tests/unit/models/transactional/index.test.js -u`
Expected: PASS com snapshot atualizado.

- [ ] **Step 5: Revisar snapshot manualmente**

Run: `git diff -- tests/unit/models/transactional/__snapshots__/index.test.js.snap`
Expected: só mudanças de marca/URL/endereço removido.

- [ ] **Step 6: Lint/format + commit**

```bash
npx eslint models/transactional tests/unit/models/transactional/index.test.js --max-warnings 0
npx prettier --write models/transactional/components/default-layout.jsx models/transactional/emails/activation.jsx models/transactional/emails/confirmation.jsx models/transactional/emails/notification.jsx models/transactional/emails/recovery.jsx models/transactional/emails/daily-digest.jsx models/transactional/emails/firewall.jsx tests/unit/models/transactional/index.test.js tests/unit/models/transactional/__snapshots__/index.test.js.snap
git add models/transactional tests/unit/models/transactional/index.test.js tests/unit/models/transactional/__snapshots__/index.test.js.snap
git commit -m "fix(email): atualizar templates transacionais para MARCO"
```

## Task 4: Contratos internos públicos (signature, issuer, UA, push, analytics, RSS)

**Files:**

- Modify: `models/billing.js`
- Modify: `models/user-totp.js`
- Modify: `models/push-subscription.js`
- Modify: `models/validator.js`
- Modify: `models/rss.js`
- Modify: `models/health.js`
- Modify: `infra/database.js`
- Modify: `jobs/ingest-feeds.js`
- Modify: `infra/scripts/config-umami.js`
- Modify: `pages/interface/components/ConsentBanner/index.js`
- Modify: `public/sw.js`
- Test: `tests/unit/models/user-totp.test.js` (e/ou billing unit se existir)
- Test: `tests/unit/interface/components/ConsentBanner/index.test.js`
- Test: `tests/unit/interface/pages/conta-seguranca.test.js`

- [ ] **Step 1: Atualizar testes de contrato**

`tests/unit/models/user-totp.test.js`: esperar `issuer=Marco` (ou `Marco` no URI).
`tests/unit/interface/pages/conta-seguranca.test.js`: esperar `otpauth://totp/Marco:user...`.
`tests/unit/interface/components/ConsentBanner/index.test.js`: se asserta chave/localStorage, trocar para `marco-analytics-consent` (confirmar arquivo antes).

- [ ] **Step 2: Rodar testes alvo para ver falhar**

Run: `npx vitest run --project unit tests/unit/models/user-totp.test.js tests/unit/interface/pages/conta-seguranca.test.js tests/unit/interface/components/ConsentBanner/index.test.js`
Expected: FAIL.

- [ ] **Step 3: Aplicar mudanças de contrato**

- `models/billing.js`: `export const WEBHOOK_SIGNATURE_HEADER = 'x-marco-signature';`
- `models/user-totp.js`: `export const ISSUER = 'Marco';`
- `models/push-subscription.js`: fallback `'mailto:nao-responda@marco.local'`
- `models/validator.js`: lista de usernames reservados inclui `'marco'` (substituir `'tabnews'`).
- `models/rss.js`: `import { Viewer } from '@/MarcoUI';` (após rename da pasta na Task 5/7 — **atenção ordem**: executar rename da pasta antes de lint global; nesta task deixar import pronto mas só commitar junto com Task 5 quando a pasta existir) **OU** fazer rename em Task 5 antes. Para evitar janela quebrada, mover rename de `TabNewsUI -> MarcoUI` para o início da Task 5 e atualizar imports de rss nessa mesma task.
- `models/health.js`: remover menção "tabnews" no comentário.
- `infra/database.js`: remover URL de issue antiga no comentário.
- `jobs/ingest-feeds.js`: `MarcoIngestion/1.0 (+bot; atribuição obrigatória)`.
- `infra/scripts/config-umami.js`: `name: 'Marco Dev'`.
- `pages/interface/components/ConsentBanner/index.js`: `CONSENT_STORAGE_KEY = 'marco-analytics-consent'`.
- `public/sw.js`: `CACHE_VERSION = 'marco-v3'`, comentários/strings "MARCO", icon `/favicon.png` (ou manter), tag `marco-push`.

- [ ] **Step 4: Rodar testes alvo**

Run: `npx vitest run --project unit tests/unit/models/user-totp.test.js tests/unit/interface/pages/conta-seguranca.test.js tests/unit/interface/components/ConsentBanner/index.test.js`
Expected: PASS.

- [ ] **Step 5: Lint/format + commit**

Commit: `fix(core): alinhar contratos internos para MARCO` (incluir arquivos desta task, exceto mudança de import `@/MarcoUI` se dependente do rename).

## Task 5: Remover rotas/links legados e renomear TabNewsUI -> MarcoUI

**Files:**

- Rename dir: `pages/interface/components/TabNewsUI/` -> `pages/interface/components/MarcoUI/`
- Modify: imports com `@/TabNewsUI` (107 arquivos) -> `@/MarcoUI`
- Modify: `pages/interface/components/Footer/index.js`
- Modify: `pages/interface/components/Header/index.js`
- Delete: `pages/contato/index.public.js`
- Delete: `pages/museu/index.public.js`
- Delete: `pages/museu/evolucao-do-tabnews/index.public.js`
- Modify: `tests/integration/pages/institucionais.test.js`
- Modify: `tests/unit/styles/migration-manifest.json` (se necessário)

- [ ] **Step 1: Atualizar teste de institucionais (TDD de rota)**

`tests/integration/pages/institucionais.test.js`:

- remover `/contato` do array.
- asserções: não exigir `href="/contato"`/`/sobre`/`/etica`... como footer global; em vez disso validar que cada página responde 200 e contém seu próprio `<h1`/título esperado.
- sugestão:

```js
const pages = [
  { path: '/sobre', title: 'Sobre' },
  { path: '/etica', title: 'Ética' },
  { path: '/politica-de-correcoes', title: 'Política de Correções' },
  { path: '/privacidade', title: 'Privacidade' },
  { path: '/expediente', title: 'Expediente' },
  { path: '/faq', title: 'FAQ' },
  { path: '/termos-de-uso', title: 'Termos de Uso' },
];

describe.each(pages)('Página institucional: $path', ({ path, title }) => {
  it('responde 200 e renderiza o título', async () => {
    const response = await fetch(`${orchestrator.webserverUrl}${path}`);
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain(title);
  });
});
```

- [ ] **Step 2: Rodar teste (vai falhar parcialmente até remover/ajustar)**

Run: `npx vitest run --project integration tests/integration/pages/institucionais.test.js` (requer servidor; se sem servidor, validar depois). Pelo menos confirmar sintaxe com `npx eslint ...`.

- [ ] **Step 3: Renomear pasta TabNewsUI -> MarcoUI**

Run: `git mv pages/interface/components/TabNewsUI pages/interface/components/MarcoUI`

- [ ] **Step 4: Atualizar imports**

Run (PowerShell):

```powershell
$files = git ls-files '*.js' '*.jsx' '*.mjs' '*.json' | Where-Object { $_ -ne 'docs/superpowers/specs/2026-12-22-rename-marco-design.md' }
foreach ($f in $files) { (Get-Content $f -Raw).Replace('@/TabNewsUI', '@/MarcoUI').Replace('TabNewsUI', 'MarcoUI') | Set-Content $f -NoNewline -Encoding utf8 }
```

Depois revisar `git diff --stat` para garantir que não tocou histórico em `docs/prd` indevidamente (docs/prd será tratado na Task 9; se tocar, reverter os de PRD neste passo).

- [ ] **Step 5: Remover páginas e links**

- deletar `pages/contato/index.public.js`
- deletar `pages/museu/index.public.js` e `pages/museu/evolucao-do-tabnews/index.public.js`
- atualizar `Footer/index.js`:
  ```js
  const footerLinks = [
    { href: '/faq', label: 'FAQ' },
    { href: '/privacidade', label: 'Privacidade' },
    { href: '/recentes/rss', label: 'RSS' },
    { href: '/status', label: 'Status' },
    { href: '/termos-de-uso', label: 'Termos de Uso' },
  ];
  ```
  e `<span ...>MARCO</span>` (manter `CgTab` por enquanto).
- atualizar `Header/index.js`: trocar bloco Tab/News por `MARCO`.

  ```jsx
  <span className="hidden font-display text-base font-semibold tracking-tight sm:inline">MARCO</span>
  ```

  (mantém ícone `CgTab` visual; sem inventar logo novo no header.)

- [ ] **Step 6: Limpar manifest de teste de migração**

`tests/unit/styles/migration-manifest.json`: remover entradas de `/contato`, `/sobre` na lista de "não migradas" se não fizer mais sentido; atualizar `TabNewsUI` -> `MarcoUI`.

- [ ] **Step 7: Lint/format + commit**

Rodar eslint/prettier nos arquivos tocados (lista grande: usar `git diff --name-only --diff-filter=ACMR`).
Commit: `refactor(ui): renomear MarcoUI e remover rotas legadas`

## Task 6: Reescrever institucionais e mensagens sem canal falso

**Files:**

- Modify: `pages/sobre/index.public.js`
- Modify: `pages/faq/index.public.js`
- Modify: `pages/termos-de-uso/index.public.js`
- Modify: `pages/privacidade/index.public.js`
- Modify: `pages/etica/index.public.js`
- Modify: `pages/politica-de-correcoes/index.public.js`
- Modify: `pages/expediente/index.public.js`
- Modify: `pages/interface/components/Content/index.js`
- Modify: `middleware.public.js`
- Modify: `pages/[username]/index.public.js`, `pages/cadastro/index.public.js`, `pages/cadastro/recuperar/[token].public.js`, `pages/cadastro/recuperar/index.public.js`, `pages/conta/seguranca/index.public.js`, `pages/login/index.public.js`, `pages/perfil/index.public.js`, `pages/moderacao/usuarios/[username]/index.public.js`, `pages/painel/capa/index.public.js`, `pages/recentes/*/[page]/index.public.js`, `pages/interface/components/SearchBox/index.js`, `Turnstile/index.js`, `EditorialPanel/index.js`
- Test: `tests/integration/pages/institucionais.test.js`

- [ ] **Step 1: Aplicar copy neutra (sem domínio/canal inventado)**

`pages/sobre/index.public.js`:

- remover seção "## Contato" com link `/contato`.
- trocar "O TabNews é..." -> "O MARCO é..."; "comprometida" manter.
- manter política de anúncios/assinatura.

`pages/privacidade/index.public.js`:

- "o TabNews" -> "o MARCO".
- "pela página de [contato](/contato)." -> "com os responsáveis pelo projeto."

`pages/politica-de-correcoes/index.public.js`:

- "do TabNews" -> "do MARCO" (2x).
- "/contato" -> "canais oficiais do projeto".

`pages/etica/index.public.js`:

- "do TabNews" -> "do MARCO".
- "pela [página de contato](/contato)." -> "pelos canais oficiais do projeto."

`pages/expediente/index.public.js`:

- "do TabNews" -> "do MARCO".
- remover bloco com `/contato`; trocar por:

  ```md
  **Editor responsável / Redação:** informação a definir.

  **Privacidade e segurança:** solicitações são tratadas pelos responsáveis pelo projeto, conforme a Política de Privacidade e os Termos de Uso.
  ```

`pages/termos-de-uso/index.public.js`:

- "TabNews" -> "MARCO" em títulos/textos.
- "o TabNews" -> "o MARCO".
- remover e-mail/link repo antigo: "você deve entrar em contato..." -> "você deve entrar em contato com os responsáveis pelo projeto."
- "exclusivo do TabNews.com.br" -> "exclusivo do MARCO".
- remover frase da licença GPL-3 + link GitHub antigo (não inventar licença).
- "do TabNews (TabNews.com.br)" / "tabnews.com.br" -> "do MARCO".
- manter menção a "Usuário", "Termos de Uso", prazo 90 dias e proibição de scraping sem permissão.

`pages/faq/index.public.js`:

- substituir "TabNews" -> "MARCO" nas perguntas/respostas.
- remover/reescrever links para `github.com/filipedeschamps/tabnews.com.br*` e issue URLs (trocar por "repositório do projeto" sem link externo antigo; onde o link é essencial ao sentido histórico da FAQ, remover a frase).
- trocar "Nenhum repositório do Deschamps é proibido" (nome próprio) por texto neutro "Nenhum repositório externo é proibido..." ou remover referência.
- corrigir link quebrado `#publicar-tabnews` -> `#publicar-no-marco` e id correspondente.
- ids `tabnews-*` podem virar `marco-*` (atualizar hrefs internos do FAQ).
- remover pergunta "Existe alguma forma de fazer um Pitch do meu projeto?" com link para tabnews específico? (contém conteúdo específico de terceiros/tabnews; manter neutro se não citar tabnews) — substituir "TabInvest — Um TabNews..." por exemplo genérico ou remover item.
- "contribuir-tabnews": "dívida técnica" link pode apontar para repositório atual? sem URL inventada; remover link.

- [ ] **Step 2: Atualizar confirmação curta e mensagens de conexão**

`pages/interface/components/Content/index.js`:

- `title: 'Tem certeza que deseja publicar essa mensagem curta?'` (manter)
- corpo: remover `<Link ...tabnews...>leia isso antes</Link>` e trocar por:
  ```jsx
  <p>
    ⚠ Atenção: Publicações curtas têm menor chance de qualificação. Considere adicionar contexto, fontes ou detalhes
    para aumentar o valor da publicação.
  </p>
  ```
- `'Não foi possível se conectar ao TabNews...'` -> `'Não foi possível se conectar ao MARCO...'`

`middleware.public.js`:

- trocar mensagem fixa por host dinâmico:
  ```js
  return new Response(`Host não autorizado. Por favor, acesse ${webserver.host}.`, {
    status: 401,
    headers: { 'content-type': 'text/plain' },
  });
  ```

Atualizar todas as mensagens `"Não foi possível se conectar ao TabNews..."` para `"Não foi possível se conectar ao MARCO..."` nos arquivos listados.

`SearchBox/index.js`: "Buscar no TabNews" / placeholder -> "Buscar no MARCO".
`Turnstile/index.js`: "...funcionalidades do TabNews." -> "...funcionalidades do MARCO."
`EditorialPanel/index.js`: idem.
`pages/painel/capa/index.js`: textos/placeholder `tabnews` -> `marco.local`/`MARCO`.
`pages/login/index.public.js`: "Novo no TabNews?" -> "Novo no MARCO?"

- [ ] **Step 3: Lint/format + commit**

Commit: `content: reescrever institucionais e mensagens para MARCO`

## Task 7: Head, manifest, SW, páginas de erro e ícones

**Files:**

- Modify: `pages/interface/components/Head/index.js`
- Modify: `public/manifest.json`
- Modify: `public/sw.js`
- Modify: `pages/404.public.js`
- Modify: `pages/500.public.js`
- Modify: `pages/status/index.public.js`
- Modify: `pages/index.public.js` e páginas de recentes (`description`/`title` com TabNews)
- Create: `infra/scripts/generate-brand-icons.mjs`
- Modify: `public/icon-192.png`, `public/icon-512.png` (gerados)
- Test: `tests/unit/interface/components/Head/index.test.js`
- Test: `tests/unit/pages/home/index.test.js`
- Test: `tests/integration/api/v1/fase-3.test.js`

- [ ] **Step 1: Atualizar testes Head/home/fase-3**

`Head/index.test.js`:

- `title: 'TabNews'` -> `'MARCO'`
- `title: 'Página principal no TabNews'` -> `'Página principal no MARCO'` (ou conforme decisão de formato)
- `content: 'TabNews'` (og:site_name / publisher / apple-mobile-web-app-title) -> `'MARCO'`
- `rssTitle: 'TabNews'` -> `'MARCO'`; url rss mantém.
- favicon `href` espera `/favicon.png?v=...` (não depende de media query).
- remover expectativa de `media="(prefers-color-scheme: dark/light)"` para favicons diferentes se simplificar.
- ajustar mock se `useMediaQuery` deixar de ser usado.

`tests/unit/pages/home/index.test.js`: `image_alt: 'TabNews'` -> `'MARCO'`.

`tests/integration/api/v1/fase-3.test.js`: manifest `name/short_name` `MARCO`, icons `/icon-192.png`/`/icon-512.png` mantidos.

- [ ] **Step 2: Rodar testes para ver falhar**

Run: `npx vitest run --project unit tests/unit/interface/components/Head/index.test.js tests/unit/pages/home/index.test.js`
Expected: FAIL.

- [ ] **Step 3: Implementar Head**

`pages/interface/components/Head/index.js`:

- remover import/uso de `useMediaQuery` e favicons dark/light.
- `const defaultTitle = 'MARCO';`
- RSS title `MARCO`.
- `og:site_name` = `MARCO`.
- favicon único: `<link rel="icon" href={webserver.host + '/favicon.png?v=' + buildId} type="image/png" />`
- apple-touch-icon: manter `/favicon-mobile.png?v=...` (asset existe) ou `/apple-touch-icon.png` — escolher um existente; manter `/favicon-mobile.png` evita sobrescrever apple-touch do usuário.
- `apple-mobile-web-app-title` = `MARCO`.
- publisher name/logo alt = `MARCO`.
- `titleSuffix = title.endsWith(defaultTitle) ? '' : ' · MARCO';`

- [ ] **Step 4: Atualizar manifest/SW/erro/status/index**

`public/manifest.json`: `name`/`short_name` = `MARCO`, `description` = `"Portal de notícias e discussões."` (neutro, sem copiar tabnews), cores manter.

`public/sw.js`: comentário "Service worker único do MARCO"; `CACHE_VERSION = 'marco-v3'`; defaults `title: 'MARCO'`; tag `marco-push`; ícone default `/favicon.png`.

`pages/404.public.js` e `pages/500.public.js`:

- trocar imagem por `/favicon.png` (M novo) com `width={120} height={48}` ou proporcional (127x50).
- alt: `"MARCO"`.
- manter DefaultLayout/Link.

`pages/status/index.public.js`: remover seção "Contribuidores" com link/imagem `filipedeschamps/tabnews.com.br`.

`pages/index.public.js`: título `"Últimas Notícias"` ou `"MARCO"` (sem "TabNews"); `image_alt: 'MARCO'`.
Páginas `recentes/*`: descrições `"no TabNews"` -> `"no MARCO"`.

- [ ] **Step 5: Gerar ícones 192/512**

Criar `infra/scripts/generate-brand-icons.mjs` (script Node puro, sem deps novas) que escreve PNGs sólidos brancos 192x192 e 512x512 com um "M" desenhado por pixels simples? Complexo. Alternativa prática: copiar `favicon.png` redimensionado não é quadrado.

Abordagem determinística sem deps: usar `node` para gerar SVG e converter via `sharp` **se presente**; caso contrário, usar um PNG base64 fixo mínimo (quadrado branco com "M" preto) embutido no script. Como o agente pode gerar base64 conhecido, embutir constantes PNG válidas de 192 e 512 é aceitável (pequeno e versionado).

Implementação do script:

```js
import fs from 'node:fs';
import path from 'node:path';
// PNGs gerados previamente (base64) — quadrado branco com M MARCO.
const ICON_192 = '<BASE64>';
const ICON_512 = '<BASE64>';
for (const [name, b64] of [
  ['public/icon-192.png', ICON_192],
  ['public/icon-512.png', ICON_512],
]) {
  fs.writeFileSync(path.resolve(name), Buffer.from(b64, 'base64'));
  console.log('wrote', name);
}
```

(O executor deve preencher BASE64 com arquivos reais gerados localmente por canvas/PowerShell antes do commit; se não conseguir gerar, criar via `npx sharp-cli` não disponível — então usar Python Pillow se disponível.)

Passo realista:

- [ ] tentar `python -c "from PIL import Image,ImageDraw,ImageFont; print('ok')"`; se ok, gerar com Pillow (fonte Arial Bold) para 192/512.
- [ ] senão, gerar com um script node usando `satori`/`resvg`? não instalado.
- [ ] senão, fallback: redimensionar `favicon-mobile.png` para caber em canvas quadrado branco 512/192 via PowerShell System.Drawing (Windows tem .NET).

Comando PowerShell (fallback Windows):

```powershell
Add-Type -AssemblyName System.Drawing
function New-Icon($size,$out){
  $bmp = New-Object System.Drawing.Bitmap($size,$size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White)
  $src = [System.Drawing.Image]::FromFile((Resolve-Path 'public/favicon-mobile.png'))
  $ratio = [Math]::Min(($size*0.8)/$src.Width, ($size*0.45)/$src.Height)
  $w = [int]($src.Width*$ratio); $h = [int]($src.Height*$ratio)
  $x = [int](($size-$w)/2); $y = [int](($size-$h)/2)
  $g.InterpolationMode='HighQualityBicubic'
  $g.DrawImage($src,$x,$y,$w,$h)
  $bmp.Save((Resolve-Path .).Path + '\\' + $out, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $src.Dispose()
}
New-Icon 192 'public/icon-192.png'
New-Icon 512 'public/icon-512.png'
```

- [ ] **Step 6: Rodar testes alvo**

Run: `npx vitest run --project unit tests/unit/interface/components/Head/index.test.js tests/unit/pages/home/index.test.js`
Expected: PASS.

- [ ] **Step 7: Lint/format + commit**

Commit: `feat(brand): aplicar identidade MARCO em head, manifest e icones`

## Task 8: .env, Neon padrão e wrapper local de DB

**Files:**

- Modify: `.env` (local, não commitar)
- Modify: `.env.development.local` (local, não commitar) — remover `DATABASE_URL`
- Modify: `.env.production.local` (local, não commitar) — remover `DATABASE_URL`
- Modify: `.env.example` (commitar)
- Modify: `package.json`
- Modify: `infra/docker-compose.development.yml`
- Create: `infra/scripts/with-local-db.mjs`

- [ ] **Step 1: Criar `infra/scripts/with-local-db.mjs`**

```js
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import dotenv from 'dotenv';
import { expand } from 'dotenv-expand';

const root = process.cwd();
const args = process.argv.slice(2);
const mailcatcher = args.includes('--mailcatcher');
const cmdIndex = args.findIndex((a) => a === '--');
if (cmdIndex === -1 || !args[cmdIndex + 1]) {
  console.error('Uso: node infra/scripts/with-local-db.mjs [--mailcatcher] -- <comando> [args...]');
  process.exit(1);
}

for (const file of ['.env', '.env.local', '.env.development.local']) {
  const full = path.join(root, file);
  if (fs.existsSync(full)) expand(dotenv.config({ path: full, override: true }));
}

const required = ['POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_HOST', 'POSTGRES_PORT', 'POSTGRES_DB'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Variáveis locais ausentes: ${missing.join(', ')}`);
  process.exit(1);
}

const env = { ...process.env };
env.DATABASE_URL = `postgres://${process.env.POSTGRES_USER}:${process.env.POSTGRES_PASSWORD}@${process.env.POSTGRES_HOST}:${process.env.POSTGRES_PORT}/${process.env.POSTGRES_DB}`;

if (mailcatcher) {
  env.EMAIL_SMTP_HOST = process.env.EMAIL_SMTP_HOST || 'localhost';
  env.EMAIL_SMTP_PORT = process.env.EMAIL_SMTP_PORT || '1025';
  env.EMAIL_HTTP_HOST = process.env.EMAIL_HTTP_HOST || 'localhost';
  env.EMAIL_HTTP_PORT = process.env.EMAIL_HTTP_PORT || '1080';
}

const [command, ...commandArgs] = args.slice(cmdIndex + 1);
const result = spawnSync(command, commandArgs, { stdio: 'inherit', shell: true, env });
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
```

- [ ] **Step 2: Atualizar scripts no `package.json`**

Trocas:

- `"dev": "npm run services:seed && npm run next && npm run services:stop"` -> `"dev": "npm run next"` (Neon padrão; sem seed automático remoto)
- `"build:local": "npm run services:seed && next build"` -> `"build:local": "node infra/scripts/with-local-db.mjs -- npm run services:seed && node infra/scripts/with-local-db.mjs -- next build"` (ou split em dois scripts; manter simples com dois comandos) — melhor:
  - `"build:local": "node infra/scripts/with-local-db.mjs -- npm run services:up && node infra/scripts/with-local-db.mjs -- npm run migration:run && node infra/scripts/with-local-db.mjs -- npm run migration:seed && next build"` fica complexo. **Preferir** manter `services:seed` como orquestrador, mas chamá-lo sob wrapper: `"build:local": "node infra/scripts/with-local-db.mjs -- npm run services:seed && node infra/scripts/with-local-db.mjs -- next build"`
- `"start:local": "npm run services:seed && next start && npm run services:stop"` -> `"start:local": "node infra/scripts/with-local-db.mjs -- npm run services:seed && node infra/scripts/with-local-db.mjs -- next start && npm run services:stop"`
- adicionar `"test:server": "node infra/scripts/with-local-db.mjs --mailcatcher -- next dev"`
- `"concurrently"`: trocar `\"npm run next\"` por `\"npm run test:server\"`
- `"preconcurrently"` mantém `kill-port 3000 && npm run services:up`.
- `"services:seed"` mantém comandos internos; ele será executado sob wrapper nos scripts que precisam de DB local.
- manter `migration:run`/`migration:seed` crus (guard protege).

Também atualizar metadata:

- `name`: `"marco"`
- `description`: `"Portal de notícias MARCO."`
- `repository.url`: `"git+https://github.com/jonathasfrontend/portaldenoticias.git"`
- `bugs.url`: `"https://github.com/jonathasfrontend/portaldenoticias/issues"`
- `homepage`: `"https://github.com/jonathasfrontend/portaldenoticias#readme"` (sem domínio fake)
- `author`: `"Jonathas Oliveira"`
- `keywords`: `["news", "marco"]`

- [ ] **Step 3: Atualizar docker compose name**

`infra/docker-compose.development.yml`: `name: 'tabnews'` -> `name: 'marco'`.

- [ ] **Step 4: Atualizar `.env.example`**

Adicionar/bloco documentado:

```dotenv
# Banco padrão do app (Neon). Usado por `npm run next`/`npm run dev`.
DATABASE_URL=postgres://user:password@host.neon.tech/dbname?sslmode=require

# Banco local (Docker) para testes/seed/migrations locais.
# O wrapper `infra/scripts/with-local-db.mjs` monta DATABASE_URL a partir daqui.
POSTGRES_USER=local_user
POSTGRES_PASSWORD=local_password
POSTGRES_DB=tabnews
POSTGRES_HOST=localhost
POSTGRES_PORT=5433

# Email local (MailCatcher)
EMAIL_SMTP_HOST=localhost
EMAIL_SMTP_PORT=1025
EMAIL_HTTP_HOST=localhost
EMAIL_HTTP_PORT=1080
EMAIL_FROM=Marco <nao-responda@marco.local>

# Web Push (VAPID) - gere com: npx web-push generate-vapid-keys
VAPID_SUBJECT=mailto:nao-responda@marco.local
```

(Não incluir valores reais; manter placeholders.)

- [ ] **Step 5: Ajustar `.env*` locais (sem commitar)**

- `.env`: garantir presença de `POSTGRES_*` locais (5433), `EMAIL_SMTP_HOST=localhost`, `EMAIL_SMTP_PORT=1025`, `EMAIL_HTTP_HOST=localhost`, `EMAIL_HTTP_PORT=1080`, `VAPID_SUBJECT=mailto:nao-responda@marco.local`. Manter `DATABASE_URL` Neon existente. **Não imprimir valores.**
- `.env.development.local`: remover linha `DATABASE_URL=...` (manter `RATE_LIMITS`).
- `.env.production.local`: remover linha `DATABASE_URL=...` (manter o resto).
- Não tocar `.env.local`.

Comandos de edição: usar script node/python local temporário que edita por chave sem imprimir valores.

- [ ] **Step 6: Smoke do wrapper (sem tocar Neon)**

Run: `node infra/scripts/with-local-db.mjs -- node -e "console.log(process.env.DATABASE_URL.includes('localhost') || process.env.DATABASE_URL.includes('127.0.0.1'))"`
Expected: `true`.

Run: `node infra/scripts/with-local-db.mjs --mailcatcher -- node -e "console.log(process.env.EMAIL_HTTP_HOST)"`
Expected: `localhost`.

- [ ] **Step 7: Lint/format + commit (somente arquivos rastreáveis)**

```bash
npx eslint infra/scripts/with-local-db.mjs --max-warnings 0
npx prettier --write infra/scripts/with-local-db.mjs package.json infra/docker-compose.development.yml .env.example
git add infra/scripts/with-local-db.mjs package.json infra/docker-compose.development.yml .env.example
git commit -m "chore(dev): usar Neon no dev e isolar db local em wrapper"
```

## Task 9: Docs, LICENSE e limpeza final

**Files:**

- Delete: `CONTRIBUTING.md`
- Modify: `README.md`
- Modify: `LICENSE`
- Modify: `docs/prd/00-PRD.md`, `docs/prd/01-arquitetura.md`, `docs/prd/02-ux-ui.md`, `docs/prd/03-fase-0A-divida.md`, `docs/prd/04-fase-0B-fundacao.md`, `docs/prd/05-fase-1-redacao.md`, `docs/prd/06-fase-2-audiencia.md` (somente onde marca é ativa; manter `PLAN.md` histórico)
- Keep: `docs/prd/07-fase-3-escala.md` e demais históricos sem edição desnecessária.

- [ ] **Step 1: Deletar CONTRIBUTING**

Run: `git rm CONTRIBUTING.md`

- [ ] **Step 2: Reescrever README**

README novo (estrutura mínima, sem contato/domínio inventado):

- título `# MARCO`
- descrição: portal de notícias/discussões baseado no fork, mantido por Jonathas Oliveira.
- seção "Rodar localmente": pré-requisitos Node/Docker; `npm install`; copiar `.env.example` para `.env`; configurar `DATABASE_URL` (Neon) para `npm run dev`/`npm run next`; para testes locais: subir Docker (`npm run services:up`) e usar `npm test` (wrapper já isola DB local).
- seção "Scripts": `npm run dev` (next com Neon), `npm run test` (Vitest com DB local + mailcatcher), `npm run test:run` equivalente, `npm run build`.
- seção "Variáveis": apontar `.env.example`.
- seção "Licença": MIT; citar `LICENSE`.
- remover links para tabnews.com.br, wiki/milestones filipedeschamps, contributors-img, `/CONTRIBUTING.md`.

- [ ] **Step 3: Atualizar LICENSE**

Manter cabeçalho MIT e copyright original:

```
MIT License

tabnews.com.br Copyright  (C) 2021-present  Filipe Deschamps Tech Inc.
Marco Copyright (C) 2026-present Jonathas Oliveira
```

(Manter texto MIT abaixo inalterado.)

- [ ] **Step 4: Atualizar docs/prd ativos**

Aplicar substituições pontuais:

- `00-PRD.md`: "TabNews" -> "MARCO" onde descreve produto atual.
- `01-arquitetura.md`: "TabNews UI" -> "MarcoUI" (ou "MARCO UI"), manter path `D:/portifolios/tabnews`.
- `02-ux-ui.md`: `@/TabNewsUI` -> `@/MarcoUI`, "TabNews" -> "MARCO" no texto de design.
- `03-06`: trocar menções de marca ativa ("TabNews") por "MARCO" quando se referem ao produto atual; manter referências históricas de arquivo/issue só se necessário.
- NÃO editar `PLAN.md` (histórico).

- [ ] **Step 5: Lint/format docs tocados (prettier só onde aplicável)**

Run: `npx prettier --write README.md docs/prd/00-PRD.md docs/prd/01-arquitetura.md docs/prd/02-ux-ui.md docs/prd/03-fase-0A-divida.md docs/prd/04-fase-0B-fundacao.md docs/prd/05-fase-1-redacao.md docs/prd/06-fase-2-audiencia.md`

- [ ] **Step 6: Commit**

```bash
git add -A README.md LICENSE CONTRIBUTING.md docs/prd/00-PRD.md docs/prd/01-arquitetura.md docs/prd/02-ux-ui.md docs/prd/03-fase-0A-divida.md docs/prd/04-fase-0B-fundacao.md docs/prd/05-fase-1-redacao.md docs/prd/06-fase-2-audiencia.md
git commit -m "docs: atualizar marca MARCO e remover contato legado"
```

## Task 10: Sweep de testes e guarda anti-regressão

**Files:**

- Modify: testes remanescentes com marca antiga (billing, rss, fase-1, use-cases, contents fixtures)
- Create: `tests/unit/infra/brand-guard.test.js`

- [ ] **Step 1: Atualizar testes remanescentes (contrato)**

- `tests/integration/api/v1/billing/webhook/post.test.js`: header `x-marco-signature`.
- `tests/integration/api/v1/contents/rss/get.test.js`: `<title>MARCO</title>` e `<url>.../favicon-mobile.png</url>` (ou conforme Head/RSS final); atualizar snapshot se houver.
- `tests/integration/api/v1/_use-cases/email-delivery.test.js`: subject/from MARCO.
- `tests/integration/api/v1/_use-cases/registration-flow.test.js`: sender/subject MARCO.
- `tests/integration/api/v1/email-confirmation/patch.test.js`: from MARCO.
- `tests/integration/api/v1/users/[username]/patch.test.js`: from MARCO.
- `tests/integration/api/v1/fase-1.test.js`: emails `@marco.local` / sem tabnews.
- `tests/integration/api/v1/contents/**` fixtures `https://www.tabnews.com.br/` -> `https://marco.local/` (somente strings de fixture; não semântica).
- Qualquer outro teste listado por grep de `TabNews`/`tabnews.com.br` fora allowlist.

- [ ] **Step 2: Criar guarda de marca**

`tests/unit/infra/brand-guard.test.js`:

```js
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const allow = ['LICENSE', 'docs/prd/PLAN.md', 'package-lock.json', 'docs/superpowers/', '.git/'];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = full.replace(root + path.sep, '').replaceAll('\\', '/');
    if (allow.some((a) => rel.startsWith(a) || rel === a)) continue;
    if (entry.isDirectory()) {
      if (['node_modules', '.next', '.git', '.swc'].includes(entry.name)) continue;
      out.push(...walk(full));
    } else if (/\.(js|jsx|mjs|ts|tsx|json|md|yml|yaml|svg|html)$/.test(entry.name)) {
      out.push(rel);
    }
  }
  return out;
}

describe('brand guard', () => {
  test('não contém TabNews/tabnews.com.br fora da allowlist', () => {
    const offenders = [];
    for (const rel of walk(root)) {
      if (rel === 'tests/unit/infra/brand-guard.test.js') continue;
      const text = fs.readFileSync(path.join(root, rel), 'utf8');
      const stripped = text.replace(/@tabnews\/[a-z0-9-]+/g, '').replace(/filipedeschamps\/tabnews\.com\.br/g, '');
      if (/tabnews\.com\.br|TabNews/i.test(stripped)) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });
});
```

(Ajustar allowlist se houver falso positivo legítimo; preferir corrigir fonte.)

- [ ] **Step 3: Rodar guarda e unit/ui**

Run: `npx vitest run --project unit tests/unit/infra/brand-guard.test.js`
Expected: PASS (ou lista de offenders para corrigir).

Run: `npx vitest run --project unit`
Run: `npx vitest run --project ui`
Expected: PASS.

- [ ] **Step 4: Commit**

Commit: `test: atualizar contratos de marca e adicionar guarda MARCO`

## Task 11: Validação final e evidência

**Files:**

- None (validação)

- [ ] **Step 1: Grep de sanity**

Run: `git grep -n "tabnews\\.com\\.br\\|TabNews" -- ':!LICENSE' ':!docs/prd/PLAN.md' ':!package-lock.json' ':!docs/superpowers/*'`
Expected: sem saída (ou apenas allowlist justificada).

- [ ] **Step 2: Lint/prettier check rápido**

Run: `npx eslint . --max-warnings 0` (se custo alto, ao menos arquivos tocados já lintados por task)
Run: `npx prettier --check .` (opcional; pelo menos arquivos tocados).

- [ ] **Step 3: Testes**

Run: `npx vitest run --project unit`
Run: `npx vitest run --project ui`
Expected: PASS.

- [ ] **Step 4: Build smoke (Neon)**

Run: `npm run build`
Expected: build completa ou falha apenas por env externo conhecido; registrar honestamente. Não usar wrapper local-db.

- [ ] **Step 5: Integração (se ambiente pronto)**

Pré-condição: `npm run services:up` e servidor de teste isolado.
Run: `npm run test` (usa wrapper novo via `test:server` no concurrently) **ou** subir manualmente `npm run test:server` + `npx vitest run --project integration`.
Expected: sem regressões novas de marca; falhas pré-existentes (hydration/OOM) reportadas separadamente.

- [ ] **Step 6: Commit final de ajuste (se houver)**

Só se validação exigir ajuste pequeno.

## Self-Review

- **Spec coverage:** Passes 1-5 do spec cobertos (Tasks 2-4 marca/contratos; Task 5 rotas/links; Task 6 copy; Task 7 assets/head/manifest/sw; Task 8 env/Neon/scripts; Task 9 docs; Task 10-11 testes/validação). §9 gaps cobertos (copy neutra, confirm curta, wrapper, apple-touch decisão, build smoke Neon, ícones via script/PowerShell).
- **Type/consistency:** `getDefaultFrom()` exportado nomeado; default export de `infra/email.js` preservado. `WEBHOOK_SIGNATURE_HEADER` muda para `x-marco-signature` e testes atualizados. `TabNewsUI` -> `MarcoUI` com rename + replace global. Scripts `test:server`/`concurrently`/`services:seed` coerentes.
- **Riscos residuais:** geração de ícones pode exigir PowerShell/.NET; se falhar, parar e pedir caminho alternativo. Integração pode herdar falhas pré-existentes (mailcatcher/OOM/hydration) — reportar separado. Não tocar `.env*` secretos além de remover `DATABASE_URL` local nos dois arquivos locais e adicionar chaves não secretas no `.env`.

## Execution Handoff

Plan salvo em `docs/superpowers/plans/2026-12-22-rename-marco-neon.md`.

**Pergunta obrigatória antes de executar:** método de execução?

1. **Subagent-driven (recomendado)** — task por task com review rápido entre tasks, menor drift.
2. **Native/inline** — executo aqui em sequência com checkpoints.

**Pergunta de asset:** manter `public/apple-touch-icon*.png` atuais (56x22, do usuário) ou regenerar 180x180 quadrados com o M? Recomendação: manter agora, regenerar depois.

Após aprovação do plano + escolha do método:

- criar branch `rename-marco-neon` (Task 1) se ainda não existir;
- usar `superpowers:subagent-driven-development` (opção 1) ou `superpowers:executing-plans` (opção 2);
- não retomar frente de hydration/integração antiga sem pedido.
