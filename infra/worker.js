import snakeize from 'snakeize';

import logger from 'infra/logger.js';
import { JOB_RETRY, startQueue, stopQueue } from 'infra/queue.js';
import { jobDefinitions, queueDefinitions } from 'jobs/index.js';

// Processo separado do web server: consome a fila pg-boss, executa os jobs
// recorrentes e registra log por job (jobId + status + duração).
// Subir com `npm run worker` — o env é carregado e os imports do projeto são
// resolvidos por `infra/worker-register.mjs` (roda antes deste módulo).
const boss = await startQueue();

function createWorkHandler(definition) {
  return async (jobs) => {
    for (const job of jobs) {
      const startedAt = Date.now();

      try {
        const result = await definition.handler(job.data);

        logger.info({
          message: 'Job concluído.',
          payload: {
            job_id: job.id,
            job_name: job.name,
            duration_ms: Date.now() - startedAt,
            status: 'completed',
            result,
          },
        });
      } catch (error) {
        // Rejeitar deixa o pg-boss marcar o job como failed e aplicar o retry
        // com backoff; os demais jobs da fila seguem independentes.
        logger.error(
          snakeize({
            message: 'Job falhou.',
            job_id: job.id,
            job_name: job.name,
            duration_ms: Date.now() - startedAt,
            status: 'failed',
            error_message: error?.message,
            error_location_code: error?.errorLocationCode,
            stack: error?.stack,
          }),
        );

        throw error;
      }
    }
  };
}

for (const jobDefinition of jobDefinitions) {
  // Idempotente: cria a fila se não existir (o `work` da v10 exige fila).
  await boss.createQueue(jobDefinition.name);

  // Idempotente por nome: recriar o schedule no boot atualiza o cron sem
  // duplicar agendamento.
  await boss.schedule(jobDefinition.name, jobDefinition.cron, jobDefinition.data ?? {}, {
    tz: jobDefinition.tz,
    ...JOB_RETRY,
  });

  await boss.work(jobDefinition.name, { batchSize: 1 }, createWorkHandler(jobDefinition));

  logger.info({
    message: 'Job registrado na fila.',
    payload: { job_name: jobDefinition.name, cron: jobDefinition.cron, tz: jobDefinition.tz },
  });
}

// Filas sob demanda: sem schedule; o job é enfileirado em runtime (ex.: rota
// de broadcast de push). Mesmo handler/log de sucesso e falha dos jobs cron.
for (const queueDefinition of queueDefinitions) {
  await boss.createQueue(queueDefinition.name);
  await boss.work(queueDefinition.name, { batchSize: 1 }, createWorkHandler(queueDefinition));

  logger.info({
    message: 'Fila sob demanda registrada.',
    payload: { queue_name: queueDefinition.name },
  });
}

async function shutdown(signal) {
  logger.info({ message: `Recebido ${signal}; parando worker.` });
  await stopQueue();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
