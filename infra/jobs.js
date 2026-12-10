import { ForbiddenError } from 'errors';

// Rotas HTTP de job (Fase 3): o agendamento recorrente agora vive no worker
// `pg-boss` (`jobs/index.js` + `infra/worker.js`). Estas rotas permanecem como
// gatilho manual/fallback (ADR-4) e continuam protegidas por `CRON_SECRET`.
export function assertCronSecret(request) {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    return;
  }

  if (request.headers['x-cron-secret'] !== secret) {
    throw new ForbiddenError({
      message: 'O segredo do job está ausente ou incorreto.',
      action: 'Envie o header "x-cron-secret" com o valor configurado.',
      errorLocationCode: 'INFRA:JOBS:ASSERT_CRON_SECRET:INVALID_SECRET',
    });
  }
}
