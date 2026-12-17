import PgBoss from 'pg-boss';
import snakeize from 'snakeize';

import logger from 'infra/logger.js';

// ADR-4 (`docs/prd/01-arquitetura.md`): fila no próprio PostgreSQL com
// `pg-boss` — BullMQ foi rejeitado por exigir Redis, infraestrutura nova
// para um problema que o Postgres resolve.
let bossInstance = null;
let startingPromise = null;

// Padrão de retry de todos os jobs: 3 tentativas com backoff exponencial
// (30s → 60s → 120s, teto de 10min). Um job que falha definitivamente fica
// registrado como `failed` na tabela pgboss.job e não bloqueia a fila.
const JOB_RETRY = Object.freeze({
  retryLimit: 3,
  retryDelay: 30,
  retryBackoff: true,
  retryDelayMax: 600,
});

function getConnectionConfig() {
  // Mesma precedência de `infra/database.js`: DATABASE_URL (ex.: Neon) antes
  // de POSTGRES_*, exceto em teste — a suíte derruba schemas e nunca pode
  // apontar para banco gerenciado. No formato POSTGRES_* o container local
  // não tem TLS; o `sslmode` já vem embutido na DATABASE_URL.
  const isManagedDatabase = Boolean(process.env.DATABASE_URL) && process.env.NODE_ENV !== 'test';

  if (isManagedDatabase) {
    return { connectionString: process.env.DATABASE_URL };
  }

  return {
    user: process.env.POSTGRES_USER,
    host: process.env.POSTGRES_HOST,
    database: process.env.POSTGRES_DB,
    password: process.env.POSTGRES_PASSWORD,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
  };
}

// Idempotente: a fila é criada/apontada uma vez por processo (worker ou rota
// que precise enfileirar algo). O schema `pgboss` é criado pelo `start()`.
function startQueue() {
  if (bossInstance) {
    return bossInstance;
  }

  if (startingPromise) {
    return startingPromise;
  }

  startingPromise = (async () => {
    const boss = new PgBoss(getConnectionConfig());

    boss.on('error', (error) => {
      logger.error(
        snakeize({
          message: 'Erro no ciclo da fila pg-boss.',
          error_message: error?.message,
          stack: error?.stack,
        }),
      );
    });

    await boss.start();
    bossInstance = boss;

    logger.info({ message: 'Fila pg-boss iniciada.' });
    return boss;
  })();

  return startingPromise;
}

async function enqueue(queueName, data, options = {}) {
  const boss = await startQueue();
  await boss.createQueue(queueName); // idempotente

  return boss.send(queueName, data, { ...JOB_RETRY, ...options });
}

async function stopQueue() {
  if (!bossInstance) {
    return;
  }

  const boss = bossInstance;
  bossInstance = null;
  startingPromise = null;

  // `stop` aguarda os jobs em execução terminarem (graceful shutdown).
  await boss.stop();
  logger.info({ message: 'Fila pg-boss parada.' });
}

export { JOB_RETRY, enqueue, getConnectionConfig, startQueue, stopQueue };
export default Object.freeze({ JOB_RETRY, enqueue, getConnectionConfig, startQueue, stopQueue });
