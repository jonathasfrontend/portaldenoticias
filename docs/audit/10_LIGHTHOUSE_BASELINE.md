# 10 — Baseline de Lighthouse

> **Status no P3 — Bloco 3 (docs):** esta etapa não rodou Lighthouse. Os números finais do gate
> do P3 (nova medição via `npm run lighthouse` na Task 6 de fechamento) serão registrados aqui.
> A referência vigente segue sendo a medição do Bloco 2 abaixo.

## Pós-P3 — Bloco 2 (última medição executada)

- **Data da medição:** 2026-12-18T01:56:42.473Z (horário local: 17/12/2026, 22:56:42)
- **Build:** git `a2995ef` (branch `fase-2`), build de produção servido por `next start`
- **Ferramenta:** lighthouse@13.8.0 + chrome-launcher@1.2.3 (API programática)
- **Navegador:** `C:\Program Files\Google\Chrome\Application\chrome.exe` — Google Chrome 159.0.8154.59
- **URLs medidas:** home `/` e matéria `/admin/materia-de-smoke-do-gate-do-bloco-2`

### Resultados (0–100)

| URL                                          | Preset  | Performance | Acessibilidade | Best Practices | SEO |
| -------------------------------------------- | ------- | ----------- | -------------- | -------------- | --- |
| `/`                                          | mobile  | 81          | 97             | 92             | 100 |
| `/`                                          | desktop | 99          | 97             | 92             | 100 |
| `/admin/materia-de-smoke-do-gate-do-bloco-2` | mobile  | 78          | 100            | 92             | 100 |
| `/admin/materia-de-smoke-do-gate-do-bloco-2` | desktop | 98          | 100            | 92             | 100 |

### Comparação com o baseline pré-P3 (mesma máquina, git `d4776bf`)

| URL     | Preset  | Baseline | Pós-Bloco 2 | Δ   |
| ------- | ------- | -------- | ----------- | --- |
| `/`     | mobile  | 58       | 81          | +23 |
| `/`     | desktop | 95       | 99          | +4  |
| matéria | mobile  | 78       | 78          | 0   |
| matéria | desktop | 95       | 98          | +3  |

- **Critério do plano (≥ 90 mobile e desktop; desktop ≥ 90 obrigatório):** desktop atinge 99/98. Mobile
  **não** atingiu 90 (81 home, 78 matéria) — números reais registrados sem inflar, como previsto no plano.

### Causas remanescentes medidas (mobile)

- **TBT:** 750 ms (home) / 960 ms (matéria); `mainthread-work-breakdown` 2,1–2,2 s e `bootup-time`
  1,2–1,4 s. Causa dominante: execução do bundle compartilhado `_app` (453 kB, barrel `@/TabNewsUI` +
  React/Primer) no hidratar.
- **JS não usado:** 213 KiB (home) / 191 KiB (matéria), quase todo no chunk
  `_app-40db951d96302910.js` (barrel). Reduziu de 242 KiB (baseline) com a saída do `react-confetti`
  (Task 10), mas o grosso do barrel segue compartilhado por todas as rotas.
- **CLS:** 0,00 em ambas (HeroCard com `aspect-ratio: 16/9` e ConsentBanner no HTML estático —
  `PERF-005`/banner SSR efetivos). LCP/FCP/SI 1,4 s (score 1).
- Cortes aplicados no Bloco 2: Turnstile lazy (sem script da Cloudflare no load), banner no SSR,
  `react-confetti` fora do chunk compartilhado, `recharts`/`vis-network` async por rota
  (`/status` −252 kB e `/painel/metricas` −105 kB de First Load JS).
- Próximos culpados candidatos (fora do escopo do Bloco 2, insumo para triage): code-split do barrel
  `@/TabNewsUI` (import direto por componente) e redução do custo de hidratação do Editor/Markdown.

## Baseline pré-P3 (referência histórica)

- **Data da medição:** 2026-12-15T02:31:17.858Z (horário local: 14/12/2026, 23:31:17)
- **Build:** git `d4776bf` (branch `fase-2`)
- **URLs medidas:** home `/` e matéria `/lhbaseline/baseline-de-performance-lighthouse`

| URL                                              | Preset  | Performance | Acessibilidade | Best Practices | SEO |
| ------------------------------------------------ | ------- | ----------- | -------------- | -------------- | --- |
| `/`                                              | mobile  | 58          | 100            | 92             | 100 |
| `/`                                              | desktop | 95          | 100            | 92             | 100 |
| `/lhbaseline/baseline-de-performance-lighthouse` | mobile  | 78          | 100            | 92             | 100 |
| `/lhbaseline/baseline-de-performance-lighthouse` | desktop | 95          | 100            | 92             | 100 |

Observações do baseline original: LCP 6,0 s e TBT 830 ms na home mobile, JS não usado 242 KiB
(desktop 95 nas duas rotas).

## Observações (válidas para ambas as medições)

- **Throttling simulado** (método padrão `simulate` do Lighthouse): no preset mobile são emulados um dispositivo
  412×823 (DPR 1.75), rede lenta e CPU reduzida; no preset desktop são usados os valores padrão do próprio
  Lighthouse (desktop-config: RTT 40 ms, 10 Mbps, CPU ×1, janela 1350×940).
- **Máquina local (Windows, ~8 GB RAM)** com o próprio servidor Next.js rodando na mesma máquina: **os números
  são específicos desta máquina**, do Chrome instalado e do build medido. Não são comparáveis entre máquinas,
  CI ou produção.
- **Baseline sem metas (design §8):** este documento registra o ponto de partida para detectar regressões
  grandes entre medições futuras no mesmo ambiente; não define metas de score.
- Uma única execução por URL × preset, sem repetições. Cada execução sobe um Chrome headless próprio
  (`--headless=new`) via chrome-launcher.
- Matéria obtida do banco local (container `postgres-dev`, primeira raiz publicada).
- Relatórios completos (LHR) em `docs/audit/lighthouse/<slug>.json`.
