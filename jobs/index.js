import healthCheck from 'jobs/health-check.js';
import ingestFeeds from 'jobs/ingest-feeds.js';
import editorial from 'models/editorial.js';
import pushSubscription from 'models/push-subscription.js';
import subscription from 'models/subscription.js';

// Definição central dos jobs recorrentes (ADR-4). Cada entrada é registrada
// pelo worker (`infra/worker.js`) com um schedule cron no pg-boss — os jobs
// sobrevivem a restart do processo porque o estado mora no Postgres.
// Timezone configurável por `JOBS_TZ`; crons individuais por variável própria.
const timezone = process.env.JOBS_TZ ?? 'America/Sao_Paulo';

const jobDefinitions = [
  {
    name: 'publish-scheduled',
    description: 'Publica conteúdos com status scheduled cujo horário chegou.',
    cron: process.env.PUBLISH_SCHEDULED_CRON ?? '* * * * *',
    tz: timezone,
    handler: () => {
      return editorial.publishScheduled().then((publishedContentIds) => ({ published: publishedContentIds }));
    },
  },
  {
    name: 'newsletter-daily',
    description: 'Envia o digest diário para assinantes de newsletter confirmados.',
    cron: process.env.NEWSLETTER_DAILY_CRON ?? '0 12 * * *',
    tz: timezone,
    handler: () => {
      return subscription.sendDigest();
    },
  },
  {
    name: 'ingest-feeds',
    description: 'Ingestão de fontes externas: busca feeds RSS/Atom habilitados e deduplica por hash.',
    cron: process.env.INGEST_FEEDS_CRON ?? '*/15 * * * *',
    tz: timezone,
    handler: () => {
      return ingestFeeds();
    },
  },
  {
    name: 'health-check',
    description: 'Verifica banco, fila parada e jobs que esgotaram retries; alerta via webhook.',
    cron: process.env.HEALTH_CHECK_CRON ?? '*/5 * * * *',
    tz: timezone,
    handler: () => {
      return healthCheck();
    },
  },
];

// Jobs sob demanda (sem cron): enfileirados em runtime por rotas/operadores.
// Semântica at-least-once registrada no ADR-9 (spec §10.1).
const queueDefinitions = [
  {
    name: 'push-broadcast',
    description: 'Envia broadcast de web push em lotes com concorrência limitada (at-least-once).',
    handler: (data) => {
      return pushSubscription.sendToAll(data);
    },
  },
];

export default Object.freeze({ jobDefinitions, queueDefinitions, timezone });
export { jobDefinitions, queueDefinitions, timezone };
