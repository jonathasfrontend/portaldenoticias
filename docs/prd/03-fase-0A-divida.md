# Fase 0A — Dívida instalada

> **Papel:** consertar o que já está quebrado neste fork antes de qualquer feature.
> **Fonte:** `../relatorio-final-portal-noticias.md` §7 Fase 0A (6 itens) + §5.3
> **Janela:** dias 1–7 · **Esforço total:** 1.9

---

## Contexto

Seis recursos de segurança/SEO estão **quebrados ou desligados agora** — não são roadmap (relatório §5.3 + §7 Fase 0A). Nenhum depende de decisão de produto. Começar pela fundação editorial (Fase 0B) transforma essa dívida em retrabalho em cima de schema novo.

**Reconciliação das duas listas do relatório:** §5.3 lista _busca_ como dívida e não lista 2FA; §7 Fase 0A lista 2FA e não lista busca. Este PRD adota a §7 (a busca — Google CSE apontando para o site errado — é consertada na **Fase 1**, item 8 de `05-fase-1-redacao.md`, com busca própria).

| #   | Problema                                                                                                                                             | Impacto                                   | Evidência                                          | Esforço |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------- | ------- |
| 1   | Rate limit desligado — faltam `UPSTASH_REDIS_REST_URL`/`_TOKEN` **e** `RATE_LIMITS` (o default `rateLimitPaths: []` deixa todas as rotas sem limite) | endpoints de escrita sem limite           | `infra/rate-limit.js:17`, `infra/rate-limit.js:66` | 0.1     |
| 2   | Turnstile em modo teste — chave always-pass da Cloudflare (`NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY`)                                              | captcha não valida nada                   | `.env:11`                                          | 0.1     |
| 3   | CSP incompleta — só `upgrade-insecure-requests`                                                                                                      | XSS sem mitigação                         | `next.config.js:67` (TODO), `Head/index.js:55`     | 0.5     |
| 4   | `article:section` hardcoded `"tecnologia"`                                                                                                           | Google recebe editoria errada             | `Head/index.js:105`                                | 0.1     |
| 5   | E-mail em `localhost:1025` (`EMAIL_SMTP_HOST`/`EMAIL_SMTP_PORT`)                                                                                     | ativação/recuperação falham sem container | `.env:12-13`                                       | 0.1     |
| 6   | Sem 2FA                                                                                                                                              | conta de editor/admin é alvo              | — (não existe)                                     | 1       |

---

## TRD

### Item 1 — Rate limit ativo

- **Arquivos:** criar conta Upstash (plano grátis); preencher `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` em `.env.local` (nunca em `.env`, que é rastreado). `infra/rate-limit.js:17` já lê as variáveis.
- **Configuração obrigatória:** `infra/rate-limit.js:66` define `rateLimitPaths: []` e `:104-106` retorna **sem limite** para qualquer rota que não case com o prefixo — preencher só o Upstash **não ativa nada**. Configurar em `.env.local`: `RATE_LIMITS='{"rateLimitPaths":["/api/v1"]}'` (JSON mesclado sobre o default em `:100-101`; os limites por rota do `defaultLimits` — ex.: `POST /api/v1/contents` = 50/30min em `:75-78` — já vêm de graça).
- **Dependências novas:** serviço Upstash Redis (externo, sem pacote npm).
- **Critérios de aceite:** com `RATE_LIMITS` + Upstash preenchidos, a **51ª** requisição a `POST /api/v1/contents` em 30min retorna `429` (limite real: 50/30min, `infra/rate-limit.js:75-78`); `GET /api/v1/status` responde dentro do limite `general` (1000/5min); sem as variáveis, o comportamento atual (silenciosamente sem limite) é documentado como known-issue.

### Item 2 — Turnstile real

- **Arquivos:** gerar par de chaves em dash.cloudflare.com; `NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY` em `.env.local`. Componente `pages/interface/components/Turnstile/index.js` — sem código novo.
- **Dependências novas:** conta Cloudflare Turnstile (gratuita).
- **Critérios de aceite:** cadastro com token do modo teste é **rejeitado**; token válido passa; submit sem token retorna erro de validação.

### Item 3 — CSP

- **Arquivos:** `next.config.js:67` — resolver o TODO e emitir `Content-Security-Policy` via `headers()`; `pages/interface/components/Head/index.js:55` — revisar meta existente.
- **Contratos:** header `Content-Security-Policy` em toda resposta HTML.
- **Critérios de aceite:** `curl -I http://localhost:3000/` mostra o header; site carrega sem console error de CSP bloqueado; `script-src` não contém `'unsafe-eval'` em produção.

### Item 4 — `article:section`

- **Arquivos:** `Head/index.js:105` — remover o hardcode `"tecnologia"`.
- **Sequência:** em 0A, passar a emitir a tag só quando o conteúdo tiver `section_id` (coluna existe a partir da Fase 0B); até lá, omitir a tag em vez de mentir. Fiação completa é da Fase 0B.
- **Critérios de aceite:** nenhuma página declara `article:section=tecnologia` sem ser de tecnologia; com editoria ativa, a tag reflete `sections.slug`.

### Item 5 — E-mail funcional

- **Arquivos:** `EMAIL_SMTP_HOST`, `EMAIL_SMTP_PORT`, `EMAIL_SMTP_USER`, `EMAIL_SMTP_PASS` em `.env`/`.env.local` apontando para o MailCatcher do compose (`mailcatcher.cloud:1026`) em dev; em produção, provedor real (Resend já é dependência — `infra/email.js`).
- **Critérios de aceite:** `POST /api/v1/sessions` (forgot password) dispara e-mail visível no MailCatcher; link de ativação confirma a conta.

### Item 6 — 2FA (TOTP)

- **DDL:**

```sql
CREATE TABLE user_totp_secrets (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret TEXT NOT NULL,
  enabled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

- **Contratos de endpoint:**
  | Método | Rota | Corpo | Sucesso |
  |---|---|---|---|
  | `POST` | `/api/v1/users/me/totp/enable` | `{ secret, code }` | `200` — ativa e retorna `otpauth://` URI pra QR |
  | `POST` | `/api/v1/users/me/totp/verify` | `{ code }` | `200` se válido |
  | `POST` | `/api/v1/users/me/totp/disable` | `{ code }` | `200` — exige código atual |
- **Arquivos:** `models/user-totp.js` (novo), rotas `pages/api/v1/users/me/totp/enable/index.public.js`, `.../verify/index.public.js`, `.../disable/index.public.js` (novas — **obrigatório o sufixo `index.public.js`**: `next.config.js:7` fixa `pageExtensions: ['public.js', 'workaround.js']` e arquivo fora do padrão não vira rota), migration `infra/migrations/<ts>_create-user-totp-secrets-table.js`, `models/validator.js` (schema do código de 6 dígitos).
- **Dependências novas:** `otpauth` (TOTP RFC 6238, sem nativo).
- **Critérios de aceite:** submeter `POST` sem token retorna `401`; código errado retorna `401` e não bloqueia a conta por menos de 3 tentativas; login com 2FA ativo exige código; desativar exige código válido; segredos nunca aparecem em log ou resposta após ativação.

---

## Plano

Ordem por custo crescente — itens 1, 2, 4, 5 são configuração; 3 exige testes de header; 6 é código novo.

| #   | Tarefa                         | Esforço |
| --- | ------------------------------ | ------- |
| 1   | Habilitar rate limit (Upstash) | 0.1     |
| 2   | Turnstile real                 | 0.1     |
| 3   | CSP (`next.config.js:67`)      | 0.5     |
| 4   | Corrigir `article:section`     | 0.1     |
| 5   | E-mail funcional               | 0.1     |
| 6   | 2FA (TOTP)                     | 1       |
|     | **Total**                      | **1.9** |

---

## Auditoria

Preencher ao implementar. Evidência = comando rodado + saída, ou `arquivo:linha`.

| Item                                           | Evidência | Status |
| ---------------------------------------------- | --------- | ------ |
| 1. Rate limit ativo                            |           | ⬜     |
| 2. Turnstile rejeita token inválido            |           | ⬜     |
| 3. CSP no header                               |           | ⬜     |
| 4. `article:section` correto                   |           | ⬜     |
| 5. E-mail de ativação recebido                 |           | ⬜     |
| 6. 2FA completo (enable/verify/disable)        |           | ⬜     |
| Global: rate limit em produção (429 observado) |           | ⬜     |
| Global: Turnstile rejeição em produção         |           | ⬜     |
| Global: `curl -I` mostrando CSP em produção    |           | ⬜     |
