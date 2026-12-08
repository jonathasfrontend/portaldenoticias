import { ForbiddenError } from 'errors';

// Rotas de job são chamadas por um cron externo (ADR-4: sem fila).
// Quando `CRON_SECRET` está configurada, o header `x-cron-secret` é exigido.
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
