import snakeize from 'snakeize';

import alerts from 'infra/alerts.js';
import database from 'infra/database.js';
import logger from 'infra/logger.js';

// Fase 3, Item 5 — health check agendado (pg-boss, a cada 5min). Cobre os
// sinais que o provedor de uptime não vê: banco inacessível, fila parada
// (job ativo travado) e job que esgotou os retries. A taxa de 5xx é monitorada
// em `infra/error-rate-monitor.js`, no processo web.
const STALLED_ACTIVE_MINUTES = 10;
const STALE_PENDING_MINUTES = 30;
const STALE_PENDING_THRESHOLD = 10;
const RECENT_FAILED_MINUTES = 15;

function evaluateQueueHealth({ stalledActive, stalePending, recentFailed }) {
  const problems = [];

  if (stalledActive > 0) {
    problems.push(`${stalledActive} job(s) ativo(s) há mais de ${STALLED_ACTIVE_MINUTES}min.`);
  }

  if (stalePending >= STALE_PENDING_THRESHOLD) {
    problems.push(`${stalePending} job(s) pendente(s) há mais de ${STALE_PENDING_MINUTES}min.`);
  }

  if (recentFailed > 0) {
    problems.push(`${recentFailed} job(s) falharam definitivamente nos últimos ${RECENT_FAILED_MINUTES}min.`);
  }

  return {
    status: problems.length ? 'unhealthy' : 'healthy',
    problems,
    stalled_active: stalledActive,
    stale_pending: stalePending,
    recent_failed: recentFailed,
  };
}

async function checkDatabase() {
  try {
    await database.query('SELECT 1;');
    return { status: 'healthy' };
  } catch (error) {
    return { status: 'unhealthy', error_message: error?.message };
  }
}

async function checkQueue() {
  const schemaResult = await database.query("SELECT to_regclass('pgboss.job') AS queue_table;");

  if (!schemaResult.rows[0]?.queue_table) {
    return { status: 'unavailable' };
  }

  const countsResult = await database.query(`
    SELECT
      count(*) FILTER (
        WHERE state = 'active' AND started_on < now() - interval '${STALLED_ACTIVE_MINUTES} minutes'
      )::int AS stalled_active,
      count(*) FILTER (
        WHERE state IN ('created', 'retry') AND created_on < now() - interval '${STALE_PENDING_MINUTES} minutes'
      )::int AS stale_pending,
      count(*) FILTER (
        WHERE state = 'failed' AND completed_on > now() - interval '${RECENT_FAILED_MINUTES} minutes'
      )::int AS recent_failed
    FROM
      pgboss.job
    ;`);

  const counts = countsResult.rows[0];

  return evaluateQueueHealth({
    stalledActive: counts.stalled_active,
    stalePending: counts.stale_pending,
    recentFailed: counts.recent_failed,
  });
}

async function healthCheck() {
  const databaseHealth = await checkDatabase();
  let queueHealth;

  try {
    queueHealth = await checkQueue();
  } catch (error) {
    queueHealth = { status: 'unhealthy', error_message: error?.message };
  }

  const findings = {
    database: databaseHealth,
    queue: queueHealth,
  };

  if (databaseHealth.status !== 'healthy') {
    await alerts.sendAlert({
      level: 'critical',
      message: 'Banco de dados inacessível no health check.',
      context: { database: databaseHealth },
    });
  }

  if (queueHealth.status === 'unhealthy') {
    await alerts.sendAlert({
      level: 'error',
      message: 'Fila de jobs com sinal de problema.',
      context: { queue: queueHealth },
    });
  }

  logger.info(snakeize({ message: 'Health check executado.', findings }));

  return findings;
}

export default healthCheck;
export { evaluateQueueHealth };
