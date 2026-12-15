# P2.3 — Paywall server-side, 2FA e endurecimentos — Design

**Data:** 2026-12-13
**Status:** aguardando aprovação do Jonathas (hard gate do brainstorming)
**Fases anteriores:** P0, P1, P2.1 e P2.2 concluídas e no remoto (`fase-2` em `5a32c65`)

---

## 1. Intenção e por quê

A P2 fechou os recursos editoriais, mas deixou três buracos que impedem o portal de se dizer pronto para público real:

1. **O paywall é decorativo.** A matéria premium é gerada estática com o `body` inteiro no HTML e a API pública devolve o texto completo — `authorization.filterOutput` só remove `body` de conteúdo não publicado. O corte existe apenas no `PaywallGate`, no navegador, depois que o texto já chegou. Qualquer `curl` lê a matéria inteira. Não há proteção alguma: nem de bot, nem de leitor.
2. **O 2FA é instável e incompleto.** O segredo é escolhido pelo cliente, fica em claro no banco, o rate limit vive num `Map` de processo (morre no restart, não vale entre instâncias) e a tela de login não tem campo para o código — quem ativa 2FA hoje **fica trancado fora da conta**, porque a API exige o código e a UI não oferece onde digitá-lo.
3. **Sobraram endurecimentos de segurança e duplicações** catalogados (SEC-010..015, ARCH-005/006) que não são features, mas dívida operacional.

O Jonathas aprovou o modelo **B** para o paywall: corte no servidor na geração estática + fetch autenticado do restante. Mantém a estrutura de portal de notícias (notícia aberta, análise premium), mantém ISR/CDN e faz o paywall valer algo.

## 2. Objetivos

- Texto premium **nunca** sai do servidor para quem não tem direito (HTML público, API pública, listas, feed).
- Assinante lê a matéria inteira; anônimo vê preview + CTA; Google recebe o preview com JSON-LD correto (`isAccessibleForFree: false`).
- 2FA gerado no servidor, cifrado em repouso, com senha exigida para ativar/desativar, rate limit persistente, campo de código no login e tela de gestão.
- SEC-010, SEC-012, SEC-013, SEC-014, SEC-015 fechados; SEC-011 conferido como já corrigido.
- ARCH-005 consolidado (5 páginas de "Recentes" → um helper) e ARCH-006 limpo (remover o que é comprovadamente morto).
- Lighthouse baseline medido e registrado (sem meta de otimização nesta fase).

## 3. Não-objetivos

- Paywall metered (contador de artigos por leitor) — fica para depois; o modelo é freemium por conteúdo (`kind === 'analysis'`).
- Gateway de pagamento real; o billing continua com provider `dev` + webhook HMAC.
- Rate limit distribuído via Upstash para 2FA — o projeto não tem Upstash em dev; usamos o Postgres.
- Otimização de performance (metas Lighthouse ≥ 90) — P3.
- Trocar ISR por SSR em qualquer página.

## 4. Anti-objetivos (falha mesmo se funcionar)

- Paywall que quebra ISR, cache CDN ou causa layout shift visível para o assinante.
- 2FA que tranca usuário fora da conta (regressão do bug atual).
- Truncamento aplicado a conteúdo que não é premium (notícia, comentário, anúncio).
- Qualquer migration destrutiva (drop de coluna/tabela, delete de dados de usuário).

## 5. Restrições

- Host de desenvolvimento tem 8 GB: validar com `$env:NEXT_BUILD_CPUS='1'; npm run build` + `next start`; nunca `next dev` durante a implementação.
- Integração roda em 3 blocos, com `next start` entre eles; a suíte **zera o banco local** (`dropAllTables`), então rodar o seed depois.
- Segredos sempre em `.env*`; nada de chave em código, log ou resposta. `TOTP_ENCRYPTION_KEY` nunca ecoada.
- `core.autocrlf=true`: eslint/prettier antes de commitar; warnings CRLF são benignos.
- Migrations no Neon só com confirmação explícita do Jonathas.

## 6. Abordagens consideradas (paywall)

| Opção                                                     | O que é                                                                              | Trade-off                                                                                                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A — manter client-side**                                | Estado atual; corte só no navegador                                                  | Zero trabalho, SEO máximo, **proteção zero**. Paywall decorativo; API e HTML vazam. Só faz sentido se assinatura for simbólica.                  |
| **B — corte no servidor + fetch autenticado (escolhida)** | `getStaticProps` e API entregam preview; assinante busca o resto em rota autenticada | Proteção real, ISR/CDN preservados. Google indexa preview (mitigado com `isAccessibleForFree: false` + `hasPart`). Assinante tem um fetch extra. |
| **C — `getServerSideProps` por sessão**                   | HTML completo só para quem tem entitlement, renderizado por request                  | Proteção real, mas mata ISR/CDN: toda visita vira query no Postgres. Pior custo/benefício para portal de notícia.                                |

**Decisão do Jonathas:** B.

## 7. Decisões do Jonathas

- Modelo de paywall: **B** (corte no servidor, fetch autenticado).
- **Recuperação de 2FA: opção A** — códigos de recuperação de uso único entram no escopo.
- Push da P2.2 autorizado e executado (`1800707..5a32c65`).
- P2.3 inclui paywall, 2FA, SEC-010..015, ARCH-005/006 e Lighthouse baseline.

## 8. Meus calls (o Jonathas pode corrigir)

- **Preview:** 3 parágrafos (mesmo valor do `PaywallGate` atual).
- **Listas:** preview para todo mundo, inclusive assinante — listas são cards/teasers; propagar entitlement aos ~21 call sites custa consulta por request e perde cache CDN sem ganho de leitura.
- **2FA:** cifra AES-256-GCM com `TOTP_ENCRYPTION_KEY`; rate limit de código no Postgres; senha exigida no setup e no disable; tela em `/conta/seguranca`.
- **QR:** adicionar a dependência `qrcode` (render client-side do `otpauth://`).
- **Lighthouse:** apenas baseline medido e documentado; metas ficam na P3.
- **ARCH-006:** remover apenas `follow.isFollowing` e `search.defaultPerPage` (grep confirma zero chamadores); `revision.findAllByContentId` **fica** — é usado pela rota `/revisions` e pelo painel editorial.
- **Logout:** limpa cache SWR, descarta o cache do service worker e navega para `/login`.

---

## 9. Desenho — Bloco 1: paywall server-side (SEC-001)

### 9.1 `models/paywall.js` (novo)

API pura, sem I/O:

```js
const PREVIEW_PARAGRAPHS = 3;

isPremiumContent(content); // !content.parent_id && content.kind === 'analysis'
// && ['published','corrected'].includes(content.status)
truncateBody(body, (paragraphs = PREVIEW_PARAGRAPHS)); // split /\n{2,}/, slice, join
hasFullAccess(user, content, { hasActiveEntitlement }); // dono || review:content || entitlement
```

`hasFullAccess` não importa `authorization` (evita ciclo): usa `user.features?.includes('review:content')`.

### 9.2 `models/authorization.js`

`filterOutput(user, feature, output, options = {})` ganha o 4º parâmetro `{ hasActiveEntitlement = false }`.

- Em `read:content`: **depois** do `validator(clonedOutput, { content: 'required' })`, se `paywall.isPremiumContent(output)` e `!paywall.hasFullAccess(user, output, options)`:
  - `filteredOutputValues.body = paywall.truncateBody(filteredOutputValues.body)`
  - `filteredOutputValues.is_premium = true`
- Em `read:content:list`: por item, mesma lógica; `is_premium` só existe quando truncado. **Atualização da execução (Task 8, aprovada em review):** em itens de lista onde o `body` foi excluído pelos `attributes` (home-slots, etc.), o truncamento não se aplica, mas `is_premium` **é** marcado — o cliente precisa saber que o item é premium mesmo sem corpo, e o guard `typeof body === 'string'` evita `TypeError` no `truncateBody(undefined)`. Não "corrigir" isso de volta.
- `is_premium` é adicionado **após** o validator (o schema não precisa mudar) e sobrevive ao `JSON.parse(JSON.stringify())` final.

Regra de listas: **preview para todo mundo** (anônimo ou assinante). Lista é card, não leitura; não se propaga entitlement aos call sites de `read:content:list`. O assinante lê a matéria inteira na página de detalhe.

Efeito colateral desejado: `pages/recentes/pagina` e `pages/pagina` (Relevantes) hoje **não** excluem `body` e passam a entregar só o preview de analysis. Home, busca e as demais listas que já excluem `body` não mudam.

### 9.3 Rotas

- `GET /api/v1/contents/[username]/[slug]` (`index.public.js`):
  - Substituir `user.createAnonymous()` por um **inject tolerante**: tenta `injectAnonymousOrUser`; se a sessão for inválida/expirada, limpa o cookie e cai para anônimo em vez de 401. Leitura pública nunca pode falhar por cookie velho.
  - Se houver usuário autenticado: `entitlement.findActiveByUserId(user.id)` → `hasActiveEntitlement`.
  - Cache: usuário resolvido (autenticado) → `noCache`; anônimo → `swrMaxAge(10)`.
  - `filterOutput(user, 'read:content', contentFound, { hasActiveEntitlement })`.
- **Nova** `GET /api/v1/contents/[username]/[slug]/full` (`full/index.public.js`):
  - `injectAnonymousOrUser` + `cacheControl.noCache`.
  - 404 se não estiver `published`/`corrected`.
  - Autoriza: dono do conteúdo **ou** `review:content` **ou** entitlement ativo. Senão 403.
  - Resposta: `{ body }` (texto integral).
- Páginas estáticas (`getStaticProps`): continuam anônimas; passam `hasActiveEntitlement: false` (default) — o corte no HTML é garantido.

### 9.4 UI

- `pages/interface/components/Content/index.js`: `PaywallGate` recebe `isPremium={contentObject.is_premium === true}` e `fullBodyUrl={`/api/v1/contents/${owner_username}/${slug}/full`}`.
- `pages/interface/components/PaywallGate/index.js`:
  - Remove `BOT_PATTERN`/`isBotUserAgent` e a dependência de `window.navigator` (não há mais o que esconder de bot).
  - Se `isPremium` e acesso: SWR no `fullBodyUrl`; renderiza `data.body.body` quando chegar; enquanto carrega, renderiza o preview (sem salto de layout; sem spinner bloqueante).
  - Se `isPremium` e sem acesso: preview + CTA (mantém o visual atual), com `className="paywall"` no bloco do CTA.
  - Sem acesso ao endpoint (401/403): trata como sem entitlement.

### 9.5 SEO / JSON-LD

- `pages/[username]/[slug]/index.public.js`: no `getStaticProps`, calcular `isPremium` via `paywall.isPremiumContent(secureContentFound)` e passar em `contentMetadata`.
- `pages/interface/components/Head/index.js`: quando `metadata.isAccessibleForFree === false`:
  - `isAccessibleForFree: false`
  - `hasPart: { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.paywall' }`
- `hasPart` só entra quando há paywall (não em notícia/comentário).

### 9.6 Testes do bloco

- Unit `paywall`: `isPremiumContent` (analysis publicado vs draft vs news vs comentário), `truncateBody` (menos que N blocos, mais que N, body não-string), `hasFullAccess`.
- Unit `authorization`: `read:content` trunca analysis publicado para anônimo; não trunca para dono; não trunca com entitlement; `read:content:list` trunca por item.
- Integração: GET público devolve `body` truncado + `is_premium: true`; GET com sessão de assinante ativo devolve completo; GET `/full` — 200 com entitlement, 403 sem, 404 para draft; listas não vazam (assert no `body` de analysis).

---

## 10. Desenho — Bloco 2: 2FA hardening + tela (SEC-009, MISS-010)

### 10.1 Migration `1766xxxxxx_add_totp_hardening.js`

Aditiva:

```sql
ALTER TABLE user_totp_secrets
  ADD COLUMN failed_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN last_failed_at timestamptz;
```

Sem tocar em `secret` (o envelope versionado vai no valor).

### 10.2 Cifra em repouso

- `TOTP_ENCRYPTION_KEY`: base64 de 32 bytes. `infra/crypto.js` (novo) expõe `encryptTotpSecret`/`decryptTotpSecret` com AES-256-GCM. **Atualização da execução (Task 12):** o plano aprovado usa `infra/totp-crypto.js` com `encryptSecret`/`decryptSecret`/`hashRecoveryCode`/`normalizeRecoveryCode` — os nomes do plano prevalecem sobre os deste documento.
- Envelope: `v1.<iv_base64>.<tag_base64>.<ciphertext_base64>`.
- Decifra aceita valor legado sem prefixo `v1.` (base32 em claro). **Recifragem preguiçosa:** após um `verify` bem-sucedido com segredo legado e chave presente, o modelo regrava o valor cifrado. Sem chave configurada: `setup`/`enable` lançam `ServiceError` com ação clara; `verify` de legado continua funcionando (sem recifrar).
- `.env.example` ganha a variável; `tests/setup.js` define chave fixa de teste.

### 10.3 `models/user-totp.js`

- `createSetup({ userId, username })` — gera segredo, grava `secret` cifrado com `enabled_at = NULL` (só se não houver linha habilitada; senão `ConflictError` 409), retorna `{ secret, uri }` (segredo em claro **uma vez**).
- `enable({ userId, code })` — lê segredo pendente (`enabled_at IS NULL`), valida código, grava `enabled_at = now()`. Sem segredo vindo do cliente.
- `verify({ userId, code })` — decifra, valida, aplica rate limit persistente.
- `disable({ userId, code })` — exige código válido; apaga a linha.
- `getStatus({ userId })` → `{ enabled, recovery_codes_remaining }`.
- `generateRecoveryCodes({ userId })` → apaga antigos, gera 8, grava HMAC, retorna os códigos em claro (uma vez).
- `verifyRecoveryCode({ userId, code })` → normaliza, compara HMAC, consome o código usado em transação.
- Rate limit: `failed_attempts` + `last_failed_at`, incremento atômico no `UPDATE`; janela 5 min; 3 tentativas → `TooManyRequestsError`; sucesso zera. Vale para TOTP e para código de recuperação. Substitui o `Map` de processo. **Precisão da execução (Task 13):** as falhas 1–3 devolvem `UnauthorizedError` (o usuário ainda pode tentar); a chamada seguinte, com `failed_attempts >= 3` dentro da janela de 5 min, devolve `TooManyRequestsError` sem validar o código nem incrementar. Janela expirada zera implicitamente (primeira falha volta a 1).

### 10.4 Rotas

- **Nova** `POST /api/v1/users/me/totp/setup` — body `{ password }`; valida senha (`user.findOneById` + `authentication.comparePasswords`); 200 `{ secret, uri }`.
- `POST /api/v1/users/me/totp/enable` — body `{ code }` (contrato novo; a rota existente ainda exige `secret` e devolve `uri` até a Task 14 trocá-la — o branch fica com a integração de 2FA vermelha entre T13 e T14, por desenho).
- `POST /api/v1/users/me/totp/disable` — body `{ password, code }`.
- **Nova** `GET /api/v1/users/me/totp` — `{ enabled, recovery_codes_remaining }`.
- Todas: `noCache`, autenticado obrigatório, erros com `errorLocationCode` próprio.
- **Senha nos fluxos de 2FA:** `setup` e `disable` aplicam limitador de tentativas por usuário (`infra/attempt-limiter.js`, novo): Upstash quando configurado, `Map` de processo como fallback local; janela 5 min, 5 falhas → 429. Rate limit do código TOTP continua no Postgres.

### 10.5 Login com código

- `pages/api/v1/sessions/index.public.js` já valida o código e devolve `TOTP_CODE_REQUIRED`/`TOTP_CODE_INVALID` (o `error_location_code` vai no JSON).
- `pages/login/index.public.js`: ao receber 401 com `error_location_code` terminando em `TOTP_CODE_REQUIRED` ou `TOTP_CODE_INVALID`, exibe campo “Código de 6 dígitos” (inputMode numérico, maxLength 6) e reenvia com `code`. Erro de código inválido mantém o campo visível. **Precisão da execução (Task 16):** como o login também aceita código de recuperação `XXXX-XXXX` (§10.7, decisão A), o campo é um só — label **“Código de verificação”**, `maxLength` 9, `inputMode` textual com `autoComplete="one-time-code"`. O snippet do plano com “6 dígitos”/maxLength 6 ficou obsoleto.

### 10.6 Tela `/conta/seguranca`

- Nova página client (`pages/conta/seguranca/index.public.js`), `DefaultLayout`, guarda de login client-side (redirect `/login?redirect=/conta/seguranca`).
- Estados: carregando → `GET /api/v1/users/me/totp`; desativado (fluxo de ativação); ativado (status + botão desativar).
- Ativação: senha → `setup` → QR (`qrcode` → data URL) + segredo copiável → código → `enable` → sucesso.
- Desativação: senha + código → `disable`.
- Entrada no menu do usuário (`pages/interface/components/UserHeader`): link “Segurança”.
- Acessibilidade: labels explícitos, `aria-live` para o status, foco no primeiro campo ao abrir cada etapa.

### 10.7 Códigos de recuperação (decisão do Jonathas: **A — no escopo**)

Fechar o 2FA sem caminho de recuperação deixa o usuário sem conta se perder o autenticador. Entra no escopo:

- **Migration** `1766xxxxxx_add_totp_recovery_codes.js` (aditiva): tabela `user_totp_recovery_codes` (`id uuid pk default gen_random_uuid()`, `user_id uuid not null references users(id) on delete cascade`, `code_hash text not null`, `used_at timestamptz`, `created_at timestamptz not null default now()`), índice em `user_id`.
- **Geração no `enable`:** 8 códigos de uso único, formato `XXXX-XXXX`, alfabeto Crockford (32 símbolos, sem `I/L/O/U`), ~50 bits cada. Devolvidos **uma vez** na resposta do `enable` junto com o status.
- **Armazenamento:** HMAC-SHA256 do código normalizado (maiúsculo, sem hífen) com `TOTP_ENCRYPTION_KEY` como chave. Não usar bcrypt: custo 14 no serverless × 8 códigos estouraria o tempo da request, e a entropia de 50 bits torna HMAC adequado.
- **Login:** campo `code` aceita TOTP (6 dígitos) **ou** código de recuperação (`XXXX-XXXX`). Código de recuperação válido e não usado cria a sessão e marca `used_at` na mesma transação. Código já usado ou inválido entra no mesmo contador de falhas.
- **Reconfiguração:** novo `enable` apaga os códigos antigos e gera um conjunto novo. `disable` apaga todos.
- **Status:** `GET /api/v1/users/me/totp` passa a devolver `{ enabled, recovery_codes_remaining }`.
- **UI:** a tela `/conta/seguranca` exibe os 8 códigos uma única vez após o `enable`, com botão de copiar e aviso explícito de que não serão mostrados de novo; o estado “ativado” mostra quantos códigos restam.
- **Testes:** unit da geração/normalização/HMAC; integração do `enable` devolvendo 8 códigos, login com código de recuperação (sucesso uma vez, falha na segunda), `disable` limpando a tabela.

---

## 11. Desenho — Bloco 3: endurecimentos SEC-010..015

| ID      | Correção                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Arquivos                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| SEC-010 | Upsert de push por `endpoint` só atualiza quando `user_id` é o mesmo (`WHERE push_subscriptions.user_id = EXCLUDED.user_id`); 0 linhas → `ConflictError` 409                                                                                                                                                                                                                                                                                                              | `models/push-subscription.js`                                                                       |
| SEC-011 | **Já corrigido** na P2.1/P2.2 (exige `type = 'news'`, status publicado/corrigido e dono ou `review:content`). Só conferir cobertura e marcar fechado no catálogo                                                                                                                                                                                                                                                                                                          | `pages/api/v1/contents/[username]/[slug]/live/index.public.js`, `docs/audit/03_CATALOGO_DE_BUGS.md` |
| SEC-012 | `TRUSTED_PROXIES` (CSV de CIDRs). Fora de serverless, só confiar em `x-forwarded-for` quando o peer (`socket.remoteAddress`) estiver na lista; senão usar o peer. Em serverless, mantém Vercel/Cloudflare. Lista vazia = não confiar no header (fail-closed)                                                                                                                                                                                                              | `models/ip.js`, `.env.example`                                                                      |
| SEC-013 | `sameSite: 'lax'` explícito no cookie de sessão (set e clear)                                                                                                                                                                                                                                                                                                                                                                                                             | `models/session.js`                                                                                 |
| SEC-014 | Prefixos de navegação nunca cacheados: `/api/`, `/login`, `/cadastro`, `/painel`, `/conta`, `/perfil`, `/assinatura`, `/recuperar-senha`, `/mudar-senha`. Logout envia `postMessage({ type: 'CLEAR_CACHE' })`; SW apaga `RUNTIME_CACHE`. O `logout` do `useUser` também limpa o cache SWR (`mutate(() => true, undefined, { revalidate: false })`) e navega para `/login` — hoje ele só apaga o `localStorage`, então o texto premium já carregado continua na tela/cache | `public/sw.js`, `pages/interface/hooks/useUser/index.js`                                            |
| SEC-015 | `provider` com enum fechado (`stripe`, `pagarme`, `dev`); `dev` só fora de produção. Usuário inexistente no webhook já retorna 422                                                                                                                                                                                                                                                                                                                                        | `models/validator.js`, `models/billing.js`                                                          |

Fora deste bloco: SEC-008 (rate limit precisa de env de produção) e SEC-003 (provider dev em produção) são configuração de deploy, não código.

---

## 12. Desenho — Bloco 4: ARCH-005/006

### 12.1 ARCH-005 — consolidar "Recentes"

Novo `queries/recentQueries.js`:

```js
getRecentPageProps({ strategy, where, attributes, basePath, revalidate, redirectRevalidate });
```

Responsabilidades: validar `page`/`per_page`, chamar `content.findWithStrategy`, redirecionar página vazia para a última válida, `filterOutput('read:content:list')`, sortear anúncio, montar `{ adFound, contentListFound, pagination }`.

Páginas reescritas sobre o helper (comportamento idêntico, `revalidate` e `metadata` preservados): `pages/recentes/pagina/[page]`, `recentes/todos/[page]`, `recentes/comentarios/[page]`, `recentes/classificados/[page]`, `pages/pagina/[page]`.

### 12.2 ARCH-006 — remover morto

Verificado por grep: `revision.findAllByContentId` **tem** chamador (`/api/v1/contents/[username]/[slug]/revisions` + painel editorial) — fica. Remover apenas:

- `follow.isFollowing` (definição + export; nenhum chamador).
- `search.defaultPerPage` (definição + export; nenhum chamador).

Remover também os testes correspondentes. `userTotp.generateSecret/buildUri` passam a ser usados pelo bloco 2. `section.create`/`tag.create`, `LiveBlogFeed` e `NewsletterForm` já têm uso após a P2.2.

---

## 13. Desenho — Bloco 5: Lighthouse baseline

- Script `npm run lighthouse` (`infra/scripts/lighthouse-baseline.mjs` ou `.sh`): roda Lighthouse contra `http://localhost:3000` em `/` e numa matéria publicada, preset mobile e desktop, salva JSON em `docs/audit/lighthouse/` e gera `docs/audit/10_LIGHTHOUSE_BASELINE.md` com as notas e os 3 maiores problemas por categoria.
- Requer Chrome/Edge local (`CHROME_PATH`); se ausente, o script falha com mensagem clara. Sem metas de correção nesta fase.
- Executado depois do build final (o servidor de teste precisa estar de pé).

---

## 14. Ordem de execução e validação

1. Bloco 3 (SEC) — pequeno, baixo risco.
2. Bloco 1 (paywall) — maior impacto, com testes de integração.
3. Bloco 2 (2FA) — migration + UI nova.
4. Bloco 4 (ARCH) — refactor com testes existentes como rede.
5. Bloco 5 (Lighthouse) — último, sobre o build final.

Gate por bloco: `npm run lint`, unit, ui, integração nos 3 blocos, build. Gate final: build + smoke (`/`, `/busca`, `/painel`, `/painel/editorias`, `/conta/seguranca`, matéria premium, `/status`).

Migration no Neon: só depois do gate final e com confirmação explícita do Jonathas. Duas migrations, ambas aditivas: `add_totp_hardening` (colunas `failed_attempts`/`last_failed_at`) e `add_totp_recovery_codes` (tabela nova).

## 15. Riscos e mitigação

| Risco                                                           | Mitigação                                                                                              |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| SEO: Googlebot indexa preview                                   | JSON-LD `isAccessibleForFree: false` + `hasPart`; título/subtítulo/lead completos                      |
| Assinante vê preview antes do texto completo                    | Renderizar preview durante o fetch (sem skeleton/layout shift), substituição no lugar                  |
| Testes antigos esperando `body` completo em analysis            | Atualizar fixtures; novos casos explícitos                                                             |
| `qrcode` como dependência nova                                  | Lib pequena, sem pós-install, usada só na tela de segurança                                            |
| Cifra sem chave configurada                                     | `ServiceError` com ação clara; legado continua verificável                                             |
| Cookie sem `sameSite` em sessões antigas                        | Novo atributo aplicado no próximo login/renew                                                          |
| `TRUSTED_PROXIES` mal configurado em self-host                  | Fail-closed (ignora header) e documentação no `.env.example`                                           |
| Usuário fecha a tela antes de guardar os códigos de recuperação | Aviso explícito antes do `enable`, botão de copiar, e o estado “ativado” mostra quantos códigos restam |
| Suíte de integração zera o banco local                          | Rodar seed ao final da validação                                                                       |

## 16. Deixado para o builder

- Nomes finais de funções/rotas auxiliares e organização interna dos testes.
- Texto exato de mensagens de erro e da tela de segurança (seguir o padrão do projeto).
- Escolha do parser/relatório do Lighthouse e formatação do baseline.
- Estratégia de cache do fetch do `/full` no cliente (SWR com `revalidateOnFocus: false` é o default proposto).
