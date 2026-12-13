# Auditoria de Segurança

Escopo: autenticação/autorização, exposição de rotas, dados sensíveis, dependências, headers e configuração de ambiente. Método: leitura direta + auditoria de infra/rotas com spot-check de cada achado crítico. Nenhum segredo é reproduzido neste relatório; a tabela de ambiente mostra apenas presença/ausência.

---

## 1. Inventário de ambiente (mascarado)

| Variável                                             | Papel                     | Estado no ambiente auditado                         |
| ---------------------------------------------------- | ------------------------- | --------------------------------------------------- |
| `DATABASE_URL`                                       | banco                     | presente (aponta para Neon em `.env`)               |
| `CRON_SECRET`                                        | protege rotas de job      | **ausente (comprimento 0)**                         |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | web push                  | **ausentes**                                        |
| `BILLING_WEBHOOK_SECRET`                             | webhook de cobrança       | **ausente**                                         |
| `ALERT_WEBHOOK_URL`                                  | alertas operacionais      | **ausente**                                         |
| `RATE_LIMITS`                                        | habilita limites por rota | **ausente** (limites inertes)                       |
| `UPSTASH_REDIS_REST_URL/TOKEN`                       | rate limit                | presentes                                           |
| `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY`          | captcha                   | presente, 24 caracteres (formato de chave de teste) |
| `EMAIL_SMTP_HOST`                                    | e-mail                    | `localhost` (mailcatcher)                           |

Padrão recorrente: **segurança opcional por omissão de ambiente**. Sem a variável, o sistema falha aberto (jobs) ou desligado (rate limit, push, alertas).

---

## 2. Achados

### SEC-001 — Paywall é client-side e burlável por User-Agent — CRÍTICA

- **Evidência:** `pages/interface/components/PaywallGate/index.js:6-15,47-49` — o HTML/JSON serve o texto completo; o corte acontece no cliente; `BOT_PATTERN` desativa o paywall para `googlebot`, `bingbot`, `facebookexternalhit`, etc.
- **Impacto:** o conteúdo pago está disponível para qualquer leitor que desabilite JavaScript ou troque o User-Agent. Se `kind='analysis'` for cobrado, a receita não se sustenta.
- **Mitigação imediata:** truncar no servidor (API/SSR) com base em entitlement; manter versão completa apenas para bots verificados (validação de IP reverso do bot, não UA).

### SEC-002 — Turnstile não é verificado no servidor — CRÍTICA

- **Evidência:** busca global por `siteverify`/verificação de token não retorna nenhum uso server-side; `turnstile_token` é opcional e ignorado (`models/subscription.js:9-13`; `models/validator.js:1143-1151`).
- **Impacto:** se não houver regra de edge no Cloudflare (não auditável pelo repo), cadastros e newsletter ficam sem proteção anti-bot.
- **Remediação:** validar token com a API do Turnstile em toda rota sensível ou, se a proteção for de edge, versionar/monitorar essa regra e documentá-la como controle.

### SEC-003 — Provider `dev` concede assinatura paga — CRÍTICA (condicional)

- **Evidência:** `models/billing.js:11,69-76` — único provider suportado é `dev`, que aprova o pagamento “na hora” e grava a entitlement; `/assinatura` ativa sem aviso.
- **Impacto:** se este código for implantado com o provider dev habilitado, qualquer usuário logado vira assinante sem pagar (paywall de análise liberado).
- **Remediação:** bloquear `provider='dev'` fora de `NODE_ENV=development`; exigir gateway real para produção (`MISS-014`).

### SEC-004 — `CRON_SECRET` ausente deixa rotas de job públicas — ALTA

- **Evidência:** `infra/jobs.js:9-11` (`if (!secret) return;`); ambiente sem a variável; `GET` e `POST` executam a mesma mutação (`jobs/publish-scheduled/index.public.js:12-13`; `jobs/newsletter-daily/index.public.js:12-13`).
- **Impacto:** terceiros podem disparar publicação agendada e envio de newsletter em massa (custo de e-mail, spam).
- **Remediação:** tornar o segredo obrigatório (fail-closed) em produção, restringir a POST e rate-limitar.

### SEC-005 — Cache público em endpoint autenticado — ALTA

- **Evidência:** `models/cache-control.js:34-40` (`public, s-maxage=60`); aplicado em `pages/api/v1/analytics/editorial/index.public.js:19`.
- **Impacto:** em CDN, a resposta de métricas pode ser servida para requisições sem autorização (a chave de cache não considera cookie), anulando o gate de papel.
- **Remediação:** usar `private, no-store`/`s-maxage=0` em endpoints autenticados; adicionar `privateMaxAge()` ao `cache-control`.

### SEC-006 — Scripts operacionais sem barreira de produção — ALTA

- **Evidência:** `infra/scripts/seed-database.js:6-24` conecta em `process.env.DATABASE_URL` sem guard de `NODE_ENV`; `migration:run`/`seed` leem `.env` que aponta para o Neon. Ocorrência real registrada: migrations/seed aplicados inadvertidamente no Neon (tudo aditivo, sem dano).
- **Impacto:** risco de destruição/contaminação do banco de produção por rotina local.
- **Remediação:** guard explícito (ex.: recusar host que não seja local sem `--force`), separar `.env` local de produção e exigir confirmação interativa.

### SEC-007 — Dependências com vulnerabilidades relevantes — ALTA

- **Evidência:** `npm audit --omit=dev`: **35 vulnerabilidades** (2 críticas, 17 altas, 8 moderadas, 8 baixas).
  - **Críticas:** `next <=16.3.0-preview.10` (fix: **15.5.29**, minor — RCE/DoS/bypass de middleware conhecidos no range); `cross-spawn 7.0.0-7.1.0` (injeção de comando em Windows).
  - **Altas:** `brace-expansion` (ReDoS), `browserslist` (OOM/crash), `cookie <0.7.0` (fora de limites), `dompurify`, `joi <=17.13.8` (fix 17.13.9), `js-cookie`, `lodash`/`lodash-es`, `minimatch`, `nanoid`, `node-pg-migrate` (fix 9.0.1, major), `nodemailer <=10.1.3` (fix 10.6.6, major), `picomatch`, `postcss`, `sharp`, `source-map-js`, `editorconfig`, `glob`.
- **Impacto:** superfície de ataque em produção; Next.js vulnerável é o item mais grave.
- **Remediação:** atualizar `next` para 15.5.29 (sem breaking), `joi` 17.13.9, `cookie`, `nanoid`, `lodash` imediatamente; planejar majors de `nodemailer` e `node-pg-migrate` com teste.

### SEC-008 — Rate limit inerte por configuração — MÉDIA

- **Evidência:** `infra/rate-limit.js:73,111-113` (`rateLimitPaths: []` sai antes de checar); `RATE_LIMITS` ausente; middleware fail-open em erro (`middleware.public.js:72-75`).
- **Impacto:** rotas de login, cadastro e criação de conteúdo sem limite; brute force e spam possíveis.
- **Remediação:** ativar `rateLimitPaths` em produção, fail-closed para rotas sensíveis, monitorar 429.

### SEC-009 — TOTP com segredo do cliente e armazenado em claro — MÉDIA

- **Evidência:** `pages/api/v1/users/me/totp/enable/index.public.js:42-44` (segredo vem do cliente); `models/user-totp.js:47,60-77` (armazenamento em claro); rate limit em `Map` de processo (`:14`); `disable` sem reautenticação (`user-totp.js:149-152`).
- **Impacto:** 2FA pode ser ativado com segredo fraco/conhecido; vazamento de banco expõe segredos; limite de tentativas não distribuído.
- **Remediação:** gerar segredo no servidor (rota com QR), armazenar cifrado, exigir senha para desativar, rate limit em Redis.

### SEC-010 — Reatribuição de inscrição de push entre usuários — MÉDIA

- **Evidência:** `models/push-subscription.js:48-54` — upsert por `endpoint` atualiza `user_id` de quem enviou.
- **Impacto:** usuário B pode reivindicar a inscrição de A (enviando o mesmo endpoint) e receber push destinado a A. Requer conhecer o endpoint, mas é evitável.
- **Remediação:** rejeitar conflito quando o endpoint pertence a outro usuário; exigir confirmação da subscription.

### SEC-011 — POST `/live` sem checagem de status/dono — MÉDIA

- **Status:** ✅ **Corrigido (P2.1/P2.2)** — a rota exige `type = 'news'`, status `published`/`corrected` e ser o dono ou ter `review:content` (`pages/api/v1/contents/[username]/[slug]/live/index.public.js:100-108`); cobertura em `tests/integration/api/v1/contents/[username]/[slug]/live.test.js`.
- **Evidência:** `pages/api/v1/contents/[username]/[slug]/live/index.public.js:84-89` — busca apenas por owner+slug.
- **Impacto:** revisor pode inserir posts em conteúdo rascunho/deletado de terceiros; dados inconsistentes.
- **Remediação:** exigir conteúdo `published` (ou do próprio autor) e validar vínculo do revisor.

### SEC-012 — Extração de IP confiável demais em self-host — MÉDIA

- **Evidência:** `models/ip.js:15-30` — fora do runtime serverless, confia no último elemento de `x-forwarded-for` sem validar proxy conhecido.
- **Impacto:** em deploy próprio atrás de proxy, cliente pode forjar IP e burlar rate limit/banimentos. Mitigado na produção planejada (Cloudflare + Vercel, checagem em `:6-11,47-53`).
- **Remediação:** lista de proxies confiáveis por ambiente; fail-closed quando não houver proxy conhecido.

### SEC-013 — Cookie de sessão sem `sameSite` explícito — BAIXA

- **Evidência:** `models/session.js:25-33` — `httpOnly`, `secure` e `path` definidos; `sameSite` ausente (default `Lax` nos navegadores atuais).
- **Impacto:** baixo (Lax já bloqueia POST cross-site), mas o comportamento depende do navegador.
- **Remediação:** definir `sameSite: 'lax'` explicitamente; adicionar rotação de token na troca de senha.

### SEC-014 — SW cacheia HTML autenticado — BAIXA

- **Evidência:** `public/sw.js:46-54,107-110` — navegação network-first com cache de qualquer resposta 200, sem exclusão de rotas de conta.
- **Impacto:** HTML autenticado pode ser reexibido offline/após logout no mesmo dispositivo (não entre usuários).
- **Remediação:** excluir rotas sensíveis do cache e limpar cache no logout.

### SEC-015 — Webhook de cobrança com `provider` livre e usuário 404 — BAIXA

- **Evidência:** `models/validator.js:1339` (provider string livre, validado só por comprimento); `billing.js:107` granta com o valor recebido; `billing.js:116-127` espera `undefined` mas `user.js:218-225` lança 404.
- **Impacto:** registros com provider arbitrário; comportamento de erro não previsto (404 em vez de 422). A assinatura HMAC evita falsificação.
- **Remediação:** restringir `provider` ao enum suportado; tratar usuário inexistente como erro de dados.

### SEC-016 — Gate de Cloudflare só em produção; edge não auditável — INFORMATIVA

- **Evidência:** `middleware.public.js:16` (host check apenas em produção); `models/ip.js:47-83`.
- **Impacto:** nenhum imediato; registro para o dossiê — proteções de edge (Turnstile real, bloqueio de host) dependem de configuração externa ao repo e devem ser verificadas no deploy.

---

## 3. Checklist de código (síntese)

| Item                           | Status                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| Inputs validados e sanitizados | ✅ Joi em todas as rotas; `hero_image_url` http/https; sanitização de `\u0000` em variant |
| SQL injection                  | ✅ Queries parametrizadas em todos os models lidos                                        |
| Credenciais em código          | ✅ Nenhum segredo no repo; `.env` fora do git                                             |
| Erros sem vazamento            | ✅ Handler central não expõe stack em produção; `errorLocationCode` padronizado           |
| Logs sem PII/segredos          | ⚠️ `logger` inclui contexto de requisição; revisar campos em produção                     |
| Autorização por rota           | ✅ `authorization.canRequest` consistente nas rotas editoriais                            |
| Autorização por página         | ❌ divergente da API (`BUG-016/017`)                                                      |
| Anti-bot                       | ❌ Turnstile não verificado (`SEC-002`)                                                   |
| Rate limit                     | ❌ inerte (`SEC-008`)                                                                     |
| Jobs protegidos                | ❌ fail-open (`SEC-004`)                                                                  |
| Dependências                   | ❌ 2 críticas, 17 altas (`SEC-007`)                                                       |

---

## 4. Prioridade de correção

1. **Imediato:** atualizar `next` (15.5.29) e `joi`/`cookie`/`nanoid`/`lodash` (`SEC-007`); `CRON_SECRET` obrigatório + POST-only (`SEC-004`); guard de produção nos scripts (`SEC-006`).
2. **Antes de monetizar:** paywall server-side (`SEC-001`); bloqueio do provider `dev` em produção (`SEC-003`).
3. **Antes de expor a internet:** Turnstile server-side ou regra de edge verificada (`SEC-002`); rate limit ativo (`SEC-008`).
4. **Endurecimento:** cache privado (`SEC-005`), TOTP (`SEC-009`), push (`SEC-010`), live (`SEC-011`), IP (`SEC-012`), cookie (`SEC-013`), SW (`SEC-014`), webhook (`SEC-015`).
