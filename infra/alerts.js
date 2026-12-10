import snakeize from 'snakeize';

import logger from 'infra/logger.js';

// Fase 3, Item 5 — alerta operacional. Um único ponto de saída para webhook
// (Slack/Discord/genérico): sem `ALERT_WEBHOOK_URL` o alerta vira log de
// warning e o processo segue. Falha de webhook nunca derruba job ou request.
async function sendAlert(alert, { fetchImpl = globalThis.fetch } = {}) {
  const timestamp = new Date().toISOString();
  const payload = {
    level: alert.level ?? 'error',
    message: alert.message,
    context: alert.context ?? {},
    timestamp,
    // Slack lê `text`; Discord lê `content`. Campos extras são ignorados.
    text: `[${alert.level ?? 'error'}] ${alert.message}`,
    content: `[${alert.level ?? 'error'}] ${alert.message}`,
  };

  const webhookUrl = process.env.ALERT_WEBHOOK_URL;

  if (!webhookUrl) {
    logger.warn(
      snakeize({
        message: 'Alerta sem ALERT_WEBHOOK_URL configurada; registrado apenas em log.',
        alert_message: alert.message,
        alert_context: alert.context,
      }),
    );

    return { sent: false, reason: 'webhook_not_configured' };
  }

  try {
    const response = await fetchImpl(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      logger.warn(
        snakeize({
          message: 'Webhook de alerta respondeu com status não-ok.',
          status_code: response.status,
          alert_message: alert.message,
        }),
      );

      return { sent: false, reason: 'webhook_not_ok', statusCode: response.status };
    }

    return { sent: true };
  } catch (error) {
    logger.error(
      snakeize({
        message: 'Falha ao enviar alerta para o webhook.',
        error_message: error?.message,
        alert_message: alert.message,
      }),
    );

    return { sent: false, reason: 'webhook_error' };
  }
}

export default Object.freeze({ sendAlert });
