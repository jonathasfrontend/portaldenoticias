import database from 'infra/database.js';
import { enqueue, JOB_RETRY, startQueue, stopQueue } from 'infra/queue.js';

// Fase 3, Item 1 — critérios de aceite da fila: o job sobrevive ao restart do
// processo (estado no Postgres) e o retry fica registrado no job. O teste usa
// um banco local porque `infra/queue.js` ignora DATABASE_URL quando
// NODE_ENV=test (mesma proteção de `infra/database.js`).
beforeAll(async () => {
  await database.query('DROP SCHEMA IF EXISTS pgboss CASCADE;');
});

afterAll(async () => {
  await stopQueue();
  await database.query('DROP SCHEMA IF EXISTS pgboss CASCADE;');
});

describe('fila pg-boss', () => {
  test('job enviado antes do restart é consumido depois', async () => {
    const queueName = 'test-queue-persistence';
    const payload = { message: 'sobrevive ao restart', sentAt: Date.now() };

    const firstBoss = await startQueue();
    await firstBoss.createQueue(queueName);
    const jobId = await firstBoss.send(queueName, payload, JOB_RETRY);

    expect(jobId).toBeTruthy();

    const storedJob = await database.query({
      text: 'SELECT retry_limit, retry_delay, state FROM pgboss.job WHERE id = $1;',
      values: [jobId],
    });

    expect(storedJob.rows[0]).toMatchObject({
      retry_limit: JOB_RETRY.retryLimit,
      retry_delay: JOB_RETRY.retryDelay,
      state: 'created',
    });

    // Simula restart: desliga a instância que enviou e sobe uma nova.
    await stopQueue();

    const secondBoss = await startQueue();
    await secondBoss.createQueue(queueName);

    const received = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Job não foi consumido após o restart.')), 20_000);

      secondBoss
        .work(queueName, { batchSize: 1 }, (jobs) => {
          clearTimeout(timeout);
          resolve(jobs[0]);
        })
        .catch(reject);
    });

    const job = await received;

    expect(job.id).toBe(jobId);
    expect(job.data).toStrictEqual(payload);
  }, 30_000);
});

describe('enqueue (jobs sob demanda)', () => {
  test('cria fila se não existir e envia com retry padrão', async () => {
    const queueName = 'test-queue-enqueue';
    const jobId = await enqueue(queueName, { hello: 'world' });

    expect(jobId).toBeTruthy();

    const stored = await database.query({
      text: 'SELECT retry_limit, retry_backoff, state FROM pgboss.job WHERE id = $1;',
      values: [jobId],
    });

    expect(stored.rows[0]).toMatchObject({
      retry_limit: JOB_RETRY.retryLimit,
      retry_backoff: true,
      state: 'created',
    });
  });
});
