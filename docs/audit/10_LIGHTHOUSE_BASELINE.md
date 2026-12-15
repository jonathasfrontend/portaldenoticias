# 10 — Baseline de Lighthouse

- **Data da medição:** 2026-12-15T02:31:17.858Z (horário local: 14/12/2026, 23:31:17)
- **Build:** git `d4776bf` (branch `fase-2`), build de produção servido por `next start`
- **Ferramenta:** lighthouse@13.8.0 + chrome-launcher@1.2.3 (API programática)
- **Navegador:** `C:\Program Files\Google\Chrome\Application\chrome.exe` — Google Chrome 158.0.8127.108
- **URLs medidas:** home `/` e matéria `/lhbaseline/baseline-de-performance-lighthouse`

## Resultados (0–100)

| URL                                              | Preset  | Performance | Acessibilidade | Best Practices | SEO |
| ------------------------------------------------ | ------- | ----------- | -------------- | -------------- | --- |
| `/`                                              | mobile  | 58          | 100            | 92             | 100 |
| `/`                                              | desktop | 95          | 100            | 92             | 100 |
| `/lhbaseline/baseline-de-performance-lighthouse` | mobile  | 78          | 100            | 92             | 100 |
| `/lhbaseline/baseline-de-performance-lighthouse` | desktop | 95          | 100            | 92             | 100 |

## Observações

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
