import { ForbiddenError } from 'errors';

// Rotas HTTP de job (Fase 3): o agendamento recorrente agora vive no worker
// `pg-boss` (`jobs/index.js` + `infra/worker.js`). Estas rotas permanecem como
// gatilho manual/fallback (ADR-4) e continuam protegidas por `CRON_SECRET`.
export function assertCronSecret(request) {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    // Fail-open somente fora de produção: desenvolvimento e testes não
    // configuram o segredo. Em produção a rota sem `CRON_SECRET` é uma
    // superfície pública de disparo de jobs (SEC-004 da auditoria).
    if (process.env.NODE_ENV !== 'production') {
      return;
    }

    throw new ForbiddenError({
      message: 'O segredo do job não está configurado neste ambiente.',
      action: 'Defina a variável de ambiente "CRON_SECRET" antes de expor as rotas de job em produção.',
      errorLocationCode: 'INFRA:JOBS:ASSERT_CRON_SECRET:SECRET_NOT_CONFIGURED',
    });
  }

  if (request.headers['x-cron-secret'] !== secret) {
    throw new ForbiddenError({
      message: 'O segredo do job está ausente ou incorreto.',
      action: 'Envie o header "x-cron-secret" com o valor configurado.',
      errorLocationCode: 'INFRA:JOBS:ASSERT_CRON_SECRET:INVALID_SECRET',
    });
  }
}
