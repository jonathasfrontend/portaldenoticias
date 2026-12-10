import healthCheck from 'jobs/health-check.js';
import ingestFeeds from 'jobs/ingest-feeds.js';
import content from 'models/content.js';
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
      return content.publishScheduled().then((publishedContentIds) => ({ published: publishedContentIds }));
    },
  },
  {
    name: 'newsletter-daily',
    description: 'Envia o digest diário para assinantes de newsletter confirmados.',
    cron: process.env.NEWSLETTER_DAILY_CRON ?? '0 12 * * *',
    tz: timezone,
    handler: () => {
      return subscription.sendDailyDigest();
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

export default Object.freeze({ jobDefinitions, timezone });
export { jobDefinitions, timezone };
