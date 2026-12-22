# PRD — Portal de Notícias Profissional

> **Projeto:** fork de `filipedeschamps/tabnews.com.br` em `D:\portifolios\tabnews` > **Data:** 2026-12-05
> **Fonte:** `docs/relatorio-final-portal-noticias.md` (558 linhas) — análise do código e do produto
> **Confiança:** alta nas constatações de código (`arquivo:linha`); média nos prazos (ordem de grandeza, `[Baixa]` no relatório)

---

## 1. Visão e resumo executivo

O MARCO **não é um portal de notícias no sentido jornalístico**: é uma comunidade (um fórum moderno) para quem trabalha com tecnologia, em que os próprios usuários publicam, comentam e avaliam.

Os diferenciais atuais são o sistema de reputação (TabCoins), o desenho **API First** e a regra de não vender anúncios por dinheiro externo — o único espaço de anúncio hoje são as "publicações patrocinadas", pagas com a moeda interna (TabCash).

Tecnicamente é uma aplicação **Next.js 15.3.2 + React 18.3.1 + PostgreSQL 18**, licença MIT, com testes automatizados (Vitest 3.1.3) e boa disciplina de engenharia.

Para virar um portal profissional faltam camadas inteiras: editorias, home curada por editores, autoria e equipe, multimídia, plantão/ao vivo, newsletter e push, política de correções, SEO jornalístico (Google News/Discover) e modelo de receita.

**Dívida já instalada:** seis recursos de segurança/SEO estão quebrados ou desligados neste fork **hoje** — rate limit, Turnstile, CSP, busca, e-mail e `article:section` (relatório §5.3). Não é roadmap, é conserto (§6, Fase 0A). _Reconciliação:_ a **busca** (Google CSE apontando para o site errado) é consertada na **Fase 1** com busca própria; a **Fase 0A** cobre os outros cinco + **2FA** (§7 Fase 0A).

**Recomendação:** não tentar empurrar essas mudanças para o projeto original — a filosofia dele contraria parte delas. Usar o MARCO como base (fork do TabNews, permitido pela MIT) e construir uma **camada editorial** por cima, preservando o que ele tem de melhor: API First, reputação e simplicidade (§9 do relatório).

---

## 2. Estado atual

### 2.1 Modelo de dados

13 tabelas, 25 migrations. A central é `contents` (`infra/migrations/1649621949432_create-content-table.js`):

```
contents (15 colunas)
├── id (uuid), parent_id, owner_id, path (uuid[])
├── slug (≤256), title (≤256), body (≤20000, markdown)
├── status: draft | published | deleted | firewall
├── type:   content | pitch | ad
├── source_url (≤2000)
├── published_at, created_at, updated_at, deleted_at
└── UNIQUE (owner_id, slug) parcial (deleted_at IS NULL)
```

Três tabelas de saldo (`infra/migrations/1711833444337`): `user_tabcoin_operations`, `user_tabcash_operations`, `content_tabcoin_operations`. Saldo é sempre `SUM(amount)`.

### 2.2 O que não existe no schema

Nenhuma coluna ou tabela para: **categoria/editoria, tag, imagem de capa, mídia, autoria secundária, local, idioma, histórico de versão, agendamento, destaque editorial, breaking news, liveblog, newsletter, push, follow**.

### 2.3 O que existe e funciona bem

API First com 28 rotas em `pages/api/v1`; ranking em SQL puro — fórmula `score` em `queries/rankingQueries.js:49-55`, 6 faixas de corte em `:63-156`; firewall automatizado por PL/pgSQL com revisão humana; auditoria imutável em `events.metadata jsonb`; suíte de 48 arquivos de teste; RSS; thumbnails OG geradas do título (`models/thumbnail.js`).

---

## 3. Personas

| Persona                | Quem                              | O que precisa                                                     | O que este PRD muda pra ela                                                                                              |
| ---------------------- | --------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Leitor**             | visitante anônimo ou logado       | achar notícia boa rápido, entender de que se trata, voltar amanhã | editorias na navegação, capa com imagem, linha fina, "mais lidos", busca própria, newsletter                             |
| **Autor / comunidade** | usuário atual da comunidade       | publicar, comentar, ganhar reputação                              | **nada muda** — o fluxo comunitário com TabCoins permanece intacto                                                       |
| **Redação**            | repórter, editor, chefe de edição | escrever, revisar, agendar, publicar, corrigir                    | papéis (RBAC), workflow `draft → in_review → scheduled → published → corrected`, home builder, plantão, painel editorial |
| **Admin**              | dono do portal                    | controlar acesso, medir, monetizar                                | 2FA, métricas por editoria/autor, slots de anúncio, paywall (futuro)                                                     |

---

## 4. Objetivos

### 4.1 Sequência (relatório §7.1)

```
Dívida (Fase 0A) → SEO + editorias (0B) → workflow + mídia (1) → audiência (2) → escala (3)
```

### 4.2 Janelas (relatório §7, confiança `[Baixa]` — ordem de grandeza, não prazo)

| Fase | Janela      | Foco                                                |
| ---- | ----------- | --------------------------------------------------- |
| 0A   | dias 1–7    | consertar o que já está quebrado                    |
| 0B   | dias 8–30   | fundação editorial: editorias, tipo, capa, SEO      |
| 1    | 30–90 dias  | operação de redação: papéis, workflow, home builder |
| 2    | 90–180 dias | audiência e receita: follows, relacionados, ads     |
| 3    | 180+ dias   | escala: fila de jobs, CDN, ingestão, acessibilidade |

### 4.3 Horizonte 30 / 60 / 90 (relatório §11.1)

1. **30 dias:** fork rodando, dívida da Fase 0A resolvida, editorias, tipo de conteúdo, imagem de capa, páginas institucionais, SEO jornalístico.
2. **60 dias:** papéis, fluxo de publicação, home builder, plantão.
3. **90 dias:** newsletter, push, busca melhor, primeiros testes com leitores reais.

---

## 5. NÃO-objetivos

Fora de escopo **nesta** rodada. São decisões, não pendências — não devem virar "falta a corrigir" numa releitura.

| #   | Não-objetivo                       | Decisão                                                                                                                                                                                                                                                                                                                     | Onde isso aparece                |
| --- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1   | **Upload de imagem**               | **URL externa apenas.** A capa usa `hero_image_url` (text) validada como `http`/`https`. Não haverá endpoint de upload, nem armazenamento próprio, nem CDN de imagens. O sanitizer do viewer já exige `http`/`https` no `src` (`node_modules/hast-util-sanitize/lib/schema.js:17`), então URL externa passa sem trava nova. | Fase 0B, TRD de "Imagem de capa" |
| 2   | **Tabela `media_assets`**          | Registrada como **futuro** no `01-arquitetura.md` §3. Não é criada nesta rodada.                                                                                                                                                                                                                                            | `01-arquitetura.md` §3           |
| 3   | **App nativo** (iOS/Android)       | Não faz parte. O consumidor é web.                                                                                                                                                                                                                                                                                          | Fase 3 (PWA opcional)            |
| 4   | **Paywall na Fase 0 ou 1**         | Só entra na Fase 2, com gateway de pagamento.                                                                                                                                                                                                                                                                               | Fase 2                           |
| 5   | **Multi-idioma**                   | pt-BR hardcoded. BBC PT+EN é referência, não escopo.                                                                                                                                                                                                                                                                        | Fase 3+                          |
| 6   | **Checagem de fatos automatizada** | Moderação segue humana.                                                                                                                                                                                                                                                                                                     | —                                |
| 7   | **Contribuir no projeto original** | Caminho 2 do relatório §9: fork + camada editorial.                                                                                                                                                                                                                                                                         | —                                |

---

## 6. Requisitos por fase

Índice — cada fase é um documento autocontido com `Contexto`, `TRD` (DDL + contratos + arquivos + dependências + critérios de aceite), `Plano` e `Auditoria`.

| Fase                        | Documento                                          | Itens | Esforço relativo (somas)  |
| --------------------------- | -------------------------------------------------- | ----- | ------------------------- |
| **0A — Dívida instalada**   | [`03-fase-0A-divida.md`](03-fase-0A-divida.md)     | 6     | 1.9                       |
| **0B — Fundação editorial** | [`04-fase-0B-fundacao.md`](04-fase-0B-fundacao.md) | 8     | 10–12                     |
| **1 — Operação de redação** | [`05-fase-1-redacao.md`](05-fase-1-redacao.md)     | 8     | 19                        |
| **2 — Audiência e receita** | [`06-fase-2-audiencia.md`](06-fase-2-audiencia.md) | 7     | 17–19                     |
| **3 — Escala e confiança**  | [`07-fase-3-escala.md`](07-fase-3-escala.md)       | 6     | não estimado no relatório |

**Documentos transversais:** [`01-arquitetura.md`](01-arquitetura.md) (schema alvo, ADRs, dependências) · [`02-ux-ui.md`](02-ux-ui.md) (design system, componentes, wireframes)

### 6.1 Resumo dos itens por fase

**0A (6):** rate limit · Turnstile real · CSP · `article:section` · e-mail funcional · 2FA (TOTP)

**0B (8):** editorias e tags · tipo de conteúdo + selo · **imagem de capa por URL externa** · subtítulo e resumo · páginas institucionais · "Atualizado em" + correções · SEO jornalístico (JSON-LD + news sitemap) · consentimento de cookies

**1 (8):** painel editorial com papéis · fluxo rascunho→revisão→agendado→publicado · home builder · plantão (breaking) · live blog · newsletter diária · web push · busca própria

**2 (7):** seguir editorias/autores · "leia também" · vídeo e podcast · anúncios (ad manager) · assinatura/paywall · painel de métricas · teste A/B de títulos

**3 (6):** fila de jobs · CDN e cache · ingestão de fontes · auditoria de acessibilidade · observabilidade · app/PWA

---

## 7. Métricas de sucesso

Uma por fase — observável no fim da fase, não especulativa.

| Fase   | Métrica                                                                                                                                         | Como verificar                                    |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **0A** | todos os endpoints de escrita sob rate limit ativo; Turnstile rejeita token inválido; CSP visível em cabeçalho de resposta                      | `curl -I` + requisição repetida → 429             |
| **0B** | matéria publicada exibe capa por URL externa; `NewsArticle` passa no Rich Results Test; `/sitemap.xml` retorna 200 com `lastmod`                | Google Rich Results Test + `curl -I /sitemap.xml` |
| **1**  | um repórter publica do rascunho ao ar sem ajuda de admin; notícia da redação **não** disputa "Relevantes" por TabCoin; agendada publica sozinha | fluxo completo em painel + inspeção do feed       |
| **2**  | leitor segue uma editoria e vê no feed; newsletter tem opt-in registrado; paywall não bloqueia Googlebot                                        | `GET /api/v1/feed` + `robots.txt`                 |
| **3**  | fila roda sem intervenção manual; Lighthouse ≥ 90 em perf/a11y/best-practices/SEO                                                               | relatório Lighthouse + log de jobs                |

---

## 8. Riscos

| Risco                           | Detalhe                                                                                                                                                                                    | Confiança |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| **Jurídico/editorial**          | em conteúdo próprio, o veículo responde pelo que publica (difamação, direito de resposta, uso de imagem). Advogado de mídia antes de lançar.                                               | Alta      |
| **Direitos autorais**           | agregar notícias de terceiros exige licença; copiar texto integral é risco.                                                                                                                | Alta      |
| **LGPD**                        | cookies, newsletter e dados de leitores exigem base legal e política de privacidade.                                                                                                       | Alta      |
| **Credibilidade**               | sem correções públicas e checagem, um portal novo perde confiança rápido.                                                                                                                  | Média     |
| **Custo operacional**           | vídeo, picos de tráfego e moderação são os maiores custos.                                                                                                                                 | Média     |
| **Sustentabilidade**            | audiência de portal leva tempo; planejar receita desde o início.                                                                                                                           | Média     |
| **Uso de IA para escrever**     | só com revisão humana e aviso claro ao leitor.                                                                                                                                             | Média     |
| **Schema instável**             | `contents` já acumula 15 colunas e 3 CHECKs alterados; cada feature nova em cima de workflow indefinido vira refactor.                                                                     | Alta      |
| **Conflito ranking × manchete** | TabCoins otimiza para comunidade, não para pauta; misturar os dois quebra os dois. Mitigação: manter `rankingQueries.js` para "em alta" **e** `is_featured`/`position` manual para a capa. | Alta      |
| **Ciclo fechado de TabCoins**   | conta nova = 0; votar custa 2; sem voto não há ganho. Fricção real de onboarding para a comunidade.                                                                                        | Alta      |

---

## 9. Relacionados

| Documento                                                                        | Papel                                                                           |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [`../relatorio-final-portal-noticias.md`](../relatorio-final-portal-noticias.md) | análise de origem — 558 linhas, 12 seções, índice de evidências `arquivo:linha` |
| [`DESIGN.md`](DESIGN.md)                                                         | decisões de processo deste conjunto documental                                  |
| [`PLAN.md`](PLAN.md)                                                             | plano de produção dos 8 documentos                                              |
| [`01-arquitetura.md`](01-arquitetura.md)                                         | schema alvo, ADRs, dependências por fase                                        |
| [`02-ux-ui.md`](02-ux-ui.md)                                                     | design system, componentes, wireframes                                          |
