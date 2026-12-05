# DESIGN — Conjunto de documentação PRD do portal de notícias

> **Data:** 2026-12-04
> **Status:** aprovado pelo Jonathas
> **Fonte única:** `docs/relatorio-final-portal-noticias.md` (558 linhas) + código do repo
> **Próximo passo:** ~~`writing-plans`~~ → produção concluída (10/10 tarefas, `PLAN.md` executado; ver ledger `.superpowers/sdd/PLAN/progress.md`)

---

## 1. Intenção

O relatório analisa; o PRD tem que ser acionável. Um implementador abre o arquivo da fase e executa sem voltar ao relatório nem redescobrir contexto no código.

## 2. Por que esta estrutura

**Por que 8 arquivos e não 1 só:** 558 linhas de relatório × 5 fases com TRD técnico completo passaria de 1.500 linhas num arquivo só — ninguém lê, ninguém navega. Arquitetura e UX/UI são transversais às 5 fases; separar evita repetir o mesmo conteúdo 5×.

**Por que não 1 arquivo por requisito:** ~36 requisitos × (TRD + plano + auditoria) = 36 documentos. Granularidade demais, navegação pior.

## 3. Abordagens consideradas

| #   | Abordagem                                                                | Veredito                                        |
| --- | ------------------------------------------------------------------------ | ----------------------------------------------- |
| 1   | 1 arquivo por fase (com TRD + plano + auditoria dentro) + 3 transversais | **escolhida**                                   |
| 2   | 1 PRD gigante                                                            | rejeitada — ilegível, impossível de paralelizar |
| 3   | 1 arquivo por requisito                                                  | rejeitada — granularidade ruim                  |

## 4. Metas

- 8 arquivos em `docs/prd/`, cada fase autocontida
- TRD com DDL, contratos de endpoint (método/rota/payload/erro), nomes de arquivo e componente a criar, dependências novas, critérios de aceite
- UX/UI com spec + wireframes ASCII de home, matéria, editor, painel, busca
- Auditoria como checklist de aceite no fim de cada fase (preenchido quando a fase terminar)

## 5. Não-objetivos (explícitos, pra não virarem "falta a corrigir" depois)

- **Upload de imagem — URL externa apenas**, conforme decisão do Jonathas
- Escrever código — este PRD só documenta
- Alterar `docs/relatorio-final-portal-noticias.md`
- Estimativa com data (relatório marca `[Baixa]` em confiança)

## 6. Restrições

- Fonte única: relatório + código do repo — nada inventado
- Prosa em PT-BR, identificadores em inglês
- Afirmação técnica rastreável por `arquivo:linha`

## 7. Decisões do Jonathas

| Decisão                 | Escolha                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| Profundidade do TRD     | **Design técnico completo** (DDL, contratos, nomes de arquivo, dependências, critérios de aceite) |
| Formato do UX/UI        | **Spec + wireframes em texto** (ASCII/Markdown)                                                   |
| Imagem de capa/conteúdo | **URL externa apenas** — sem upload                                                               |

## 8. Impacto da decisão de imagem no relatório-fonte

A restrição de URL externa altera 3 pontos do relatório. O PRD documenta a versão corrigida:

| Onde no relatório           | Dizia                                                                          | Vira no PRD                                                                           |
| --------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Fase 0B, "Imagem de capa"   | "upload com otimização (CDN) via URL assinada + `POST /api/v1/contents/media`" | só `hero_image_url`, `hero_image_alt`, `caption`, `credit` + validação `http`/`https` |
| §8 `contents.hero_media_id` | FK pra `media_assets`                                                          | `hero_image_url text`                                                                 |
| §8 linha `media_assets`     | tabela de upload                                                               | **fora do PRD** — registrado como futuro                                              |

O §5.2 item 10 do relatório ("sem upload" listado como _limitação_) é reescrito no PRD como **não-objetivo** — sem isso, quem reler depois acha que é falta a corrigir.

Nota técnica que facilita: o sanitizer do viewer já exige `http`/`https` no `src` (`node_modules/hast-util-sanitize/lib/schema.js:17`) — URL externa passa de graça, zero trava nova.

## 9. Árvore de arquivos

```
docs/prd/
├── DESIGN.md                  ← este design, registrado
├── PLAN.md                    ← plano de produção (10 tarefas, executado)
├── verify.mjs                 ← harness de invariantes (node docs/prd/verify.mjs)
├── 00-PRD.md                  ← escopo, estado atual, personas, NÃO-objetivos, métricas
├── 01-arquitetura.md          ← mapa do sistema, schema alvo, decisões técnicas
├── 02-ux-ui.md                ← design system, componentes, páginas + wireframes
├── 03-fase-0A-divida.md       ┐
├── 04-fase-0B-fundacao.md     │
├── 05-fase-1-redacao.md       ├─ cada um: contexto + TRD + plano + auditoria
├── 06-fase-2-audiencia.md     │
└── 07-fase-3-escala.md        ┘
```

## 10. O que fica pra depois

Nada. O design cobre o conjunto inteiro — depois é escrever.
