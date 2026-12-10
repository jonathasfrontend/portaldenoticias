import alerts from 'infra/alerts.js';

// Fase 3, Item 5 — alerta de taxa de erro 5xx. A janela é deslizante de 60s:
// com pelo menos 20 requisições, razão de 5xx acima de 1% dispara o webhook
// (com cooldown de 5min para não inundar o canal). Cada instância monitora a
// si mesma; em serverless a cobertura agregada continua no provedor.
const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MIN_SAMPLES = 20;
const DEFAULT_THRESHOLD = 0.01;
const DEFAULT_COOLDOWN_MS = 5 * 60_000;

function createErrorRateMonitor({
  windowMs = DEFAULT_WINDOW_MS,
  minSamples = DEFAULT_MIN_SAMPLES,
  threshold = DEFAULT_THRESHOLD,
  cooldownMs = DEFAULT_COOLDOWN_MS,
} = {}) {
  let windowStartedAt = null;
  let total = 0;
  let errors = 0;
  let lastAlertAt = null;

  function reset(now) {
    windowStartedAt = now;
    total = 0;
    errors = 0;
  }

  function record(statusCode, now = Date.now()) {
    if (windowStartedAt === null || now - windowStartedAt >= windowMs) {
      reset(now);
    }

    total += 1;

    if (statusCode >= 500) {
      errors += 1;
    }

    const ratio = total > 0 ? errors / total : 0;

    if (total < minSamples || ratio <= threshold) {
      return { alert: false, total, errors, ratio };
    }

    if (lastAlertAt !== null && now - lastAlertAt < cooldownMs) {
      return { alert: false, total, errors, ratio, coolingDown: true };
    }

    lastAlertAt = now;

    return { alert: true, total, errors, ratio };
  }

  return { record, reset };
}

const monitor = createErrorRateMonitor();

// Fire-and-forget no `finish` da resposta: o webhook não pode atrasar o
// encerramento da requisição e nenhuma falha pode escapar para o cliente.
async function recordResponse(statusCode) {
  const result = monitor.record(statusCode);

  if (!result.alert) {
    return result;
  }

  await alerts.sendAlert({
    level: 'error',
    message: 'Taxa de 5xx acima de 1% na janela de 60s.',
    context: {
      total_requests: result.total,
      error_requests: result.errors,
      error_ratio: Number(result.ratio.toFixed(4)),
    },
  });

  return result;
}

export default Object.freeze({ recordResponse });
export { createErrorRateMonitor, recordResponse };
