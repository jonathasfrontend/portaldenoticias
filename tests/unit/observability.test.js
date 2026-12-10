import alerts from 'infra/alerts.js';
import { createErrorRateMonitor } from 'infra/error-rate-monitor.js';
import { evaluateQueueHealth } from 'jobs/health-check.js';

const { sendAlert } = alerts;

describe('alerta por webhook (Fase 3, Item 5)', () => {
  const originalWebhook = process.env.ALERT_WEBHOOK_URL;

  afterEach(() => {
    if (originalWebhook === undefined) {
      delete process.env.ALERT_WEBHOOK_URL;
    } else {
      process.env.ALERT_WEBHOOK_URL = originalWebhook;
    }
  });

  test('sem ALERT_WEBHOOK_URL não chama a rede e registra a limitação', async () => {
    delete process.env.ALERT_WEBHOOK_URL;

    const fetchImpl = vi.fn();
    const result = await sendAlert({ message: 'teste' }, { fetchImpl });

    expect(result).toStrictEqual({ sent: false, reason: 'webhook_not_configured' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test('com webhook configurado envia payload JSON', async () => {
    process.env.ALERT_WEBHOOK_URL = 'https://alerts.example.com/hook';

    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const result = await sendAlert(
      { level: 'critical', message: 'Banco fora', context: { database: 'unhealthy' } },
      { fetchImpl },
    );

    expect(result).toStrictEqual({ sent: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const [url, options] = fetchImpl.mock.calls[0];
    const payload = JSON.parse(options.body);

    expect(url).toBe('https://alerts.example.com/hook');
    expect(options.method).toBe('POST');
    expect(payload).toMatchObject({
      level: 'critical',
      message: 'Banco fora',
      context: { database: 'unhealthy' },
    });
  });

  test('falha do webhook não lança erro', async () => {
    process.env.ALERT_WEBHOOK_URL = 'https://alerts.example.com/hook';

    const fetchImpl = vi.fn().mockRejectedValue(new Error('rede fora'));
    const result = await sendAlert({ message: 'teste' }, { fetchImpl });

    expect(result).toMatchObject({ sent: false, reason: 'webhook_error' });
  });
});

describe('monitor de taxa 5xx (Fase 3, Item 5)', () => {
  test('dispara quando razão de 5xx passa de 1% e respeita cooldown', () => {
    const monitor = createErrorRateMonitor({
      windowMs: 60_000,
      minSamples: 4,
      threshold: 0.01,
      cooldownMs: 5 * 60_000,
    });

    expect(monitor.record(200, 0)).toMatchObject({ alert: false, total: 1 });
    expect(monitor.record(200, 1)).toMatchObject({ alert: false, total: 2 });
    expect(monitor.record(200, 2)).toMatchObject({ alert: false, total: 3 });
    expect(monitor.record(500, 3)).toMatchObject({ alert: true, total: 4, errors: 1 });

    // Segunda detecção dentro do cooldown não envia outro alerta.
    expect(monitor.record(500, 4)).toMatchObject({ alert: false, coolingDown: true });
  });

  test('janela expirada zera contadores', () => {
    const monitor = createErrorRateMonitor({
      windowMs: 60_000,
      minSamples: 2,
      threshold: 0.01,
      cooldownMs: 1,
    });

    monitor.record(500, 0);
    expect(monitor.record(500, 1)).toMatchObject({ alert: true, total: 2, errors: 2 });

    // 61s depois: janela nova, sem herdar o erro anterior.
    expect(monitor.record(200, 61_000)).toMatchObject({ alert: false, total: 1, errors: 0 });
  });
});

describe('thresholds do health check (Fase 3, Item 5)', () => {
  test('fila vazia é saudável', () => {
    expect(evaluateQueueHealth({ stalledActive: 0, stalePending: 0, recentFailed: 0 })).toMatchObject({
      status: 'healthy',
      problems: [],
    });
  });

  test('job ativo travado é problema', () => {
    const health = evaluateQueueHealth({ stalledActive: 1, stalePending: 0, recentFailed: 0 });

    expect(health.status).toBe('unhealthy');
    expect(health.problems.join(' ')).toContain('ativo');
  });

  test('acúmulo de jobs pendentes é problema', () => {
    const health = evaluateQueueHealth({ stalledActive: 0, stalePending: 10, recentFailed: 0 });

    expect(health.status).toBe('unhealthy');
    expect(health.problems.join(' ')).toContain('pendente');
  });

  test('job que esgotou retries é problema', () => {
    const health = evaluateQueueHealth({ stalledActive: 0, stalePending: 0, recentFailed: 2 });

    expect(health.status).toBe('unhealthy');
    expect(health.problems.join(' ')).toContain('falharam');
  });
});
