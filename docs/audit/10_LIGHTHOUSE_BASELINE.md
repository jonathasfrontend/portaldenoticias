# 10 — Baseline de Lighthouse

> **Status no P3:** medição de **fechamento do gate do Bloco 3** (Task 6, 2026-12-18) registrada abaixo.
> Números consistentes com o Bloco 2 — sem regressão de Performance (home 81/99; matéria 78 mobile;
> desktop da matéria 97, dentro da variação de execução vs. 98 do Bloco 2).

## Pós-P3 — gate final do Bloco 3 (última medição executada)

- **Data da medição:** 2026-12-18T20:11:08.203Z (horário local: 18/12/2026, 17:11:08)
- **Build:** git `f429ceb` (branch `fase-2`), build de produção servido por `next start`
- **Ferramenta:** lighthouse@13.8.0 + chrome-launcher@1.2.3 (API programática)
- **Navegador:** `C:\Program Files\Google\Chrome\Application\chrome.exe` — Google Chrome 159.0.8154.108
- **URLs medidas:** home `/` e matéria `/admin/analise-premium-de-smoke-do-gate-do-bloco-3`

### Resultados (0–100)

| URL                                                  | Preset  | Performance | Acessibilidade | Best Practices | SEO |
| ---------------------------------------------------- | ------- | ----------- | -------------- | -------------- | --- |
| `/`                                                  | mobile  | 81          | 100            | 92             | 100 |
| `/`                                                  | desktop | 99          | 100            | 92             | 100 |
| `/admin/analise-premium-de-smoke-do-gate-do-bloco-3` | mobile  | 78          | 100            | 92             | 100 |
| `/admin/analise-premium-de-smoke-do-gate-do-bloco-3` | desktop | 97          | 100            | 92             | 100 |

### Comparação com o Bloco 2 (mesma máquina)

| URL     | Preset  | Pós-Bloco 2 | Gate Bloco 3 | Δ   |
| ------- | ------- | ----------- | ------------ | --- |
| `/`     | mobile  | 81          | 81           | 0   |
| `/`     | desktop | 99          | 99           | 0   |
| matéria | mobile  | 78          | 78           | 0   |
| matéria | desktop | 98          | 97           | −1  |

- **Critério do plano (≥ 90 mobile e desktop; desktop ≥ 90 obrigatório):** desktop atinge 99/97. Mobile
  **não** atingiu 90 (81 home, 78 matéria) — números reais registrados sem inflar, como previsto no plano.

### Causas remanescentes medidas (mobile, gate Bloco 3)

- **TBT:** 749 ms (home) / 950 ms (matéria); `mainthread-work-breakdown` 2,1–2,5 s e `bootup-time`
  1,3–1,4 s. Causa dominante: execução do bundle compartilhado `_app` (barrel `@/MARCOUI` +
  React/Primer) no hidratar.
- **JS não usado:** 216 KiB (home) / 191 KiB (matéria), quase todo no chunk
  `_app-8d7bc7a699927fe0.js` (barrel). Estável vs. Bloco 2 (213/191 KiB no
  `_app-40db951d96302910.js`).
- **CLS:** 0,000 em ambas (HeroCard com `aspect-ratio: 16/9` e ConsentBanner no HTML estático —
  `PERF-005`/banner SSR efetivos). LCP/FCP/SI 1,4 s.
- Cortes vigentes (aplicados no Bloco 2): Turnstile lazy (sem script da Cloudflare no load), banner no SSR,
  `react-confetti` fora do chunk compartilhado, `recharts`/`vis-network` async por rota.
- Próximos culpados candidatos (insumo para triage, fora do escopo do P3): code-split do barrel
  `@/MARCOUI` (import direto por componente) e redução do custo de hidratação do Editor/Markdown.

## Pós-P3 — Bloco 2 (medição intermediária, referência)

- **Data da medição:** 2026-12-18T01:56:42.473Z (horário local: 17/12/2026, 22:56:42)
- **Build:** git `a2995ef` (branch `fase-2`), build de produção servido por `next start`
- **URLs medidas:** home `/` e matéria `/admin/materia-de-smoke-do-gate-do-bloco-2`

| URL                                          | Preset  | Performance | Acessibilidade | Best Practices | SEO |
| -------------------------------------------- | ------- | ----------- | -------------- | -------------- | --- |
| `/`                                          | mobile  | 81          | 97             | 92             | 100 |
| `/`                                          | desktop | 99          | 97             | 92             | 100 |
| `/admin/materia-de-smoke-do-gate-do-bloco-2` | mobile  | 78          | 100            | 92             | 100 |
| `/admin/materia-de-smoke-do-gate-do-bloco-2` | desktop | 98          | 100            | 92             | 100 |

- **TBT Bloco 2:** 750 ms (home) / 960 ms (matéria); JS não usado 213/191 KiB; CLS 0,00.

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
