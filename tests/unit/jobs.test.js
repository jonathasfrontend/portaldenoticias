import { getConnectionConfig, JOB_RETRY } from 'infra/queue.js';
import { jobDefinitions, queueDefinitions, timezone } from 'jobs/index.js';

// Fase 3, Item 1 — a fila é configurada em código; aqui garantimos os
// invariantes que o worker (`infra/worker.js`) depende: nomes únicos, cron
// válido, handler executável e retry documentado (3 tentativas, backoff).
describe('fila pg-boss — definições de job', () => {
  test('todo job tem nome único, cron e handler', () => {
    const names = new Set();

    for (const jobDefinition of jobDefinitions) {
      expect(typeof jobDefinition.name).toBe('string');
      expect(jobDefinition.name.length).toBeGreaterThan(0);
      expect(names.has(jobDefinition.name)).toBe(false);
      names.add(jobDefinition.name);

      // Formato cron de 5 campos (o pg-boss aceita apenas este formato).
      expect(jobDefinition.cron.trim().split(/\s+/)).toHaveLength(5);
      expect(jobDefinition.tz).toBe(timezone);
      expect(typeof jobDefinition.handler).toBe('function');
    }
  });

  test('newsletter e publicação agendada saíram do cron externo para a fila', () => {
    const names = jobDefinitions.map((job) => job.name);

    expect(names).toContain('newsletter-daily');
    expect(names).toContain('publish-scheduled');
    expect(names).toContain('ingest-feeds');
  });

  test('retry padrão é 3 tentativas com backoff exponencial', () => {
    expect(JOB_RETRY).toMatchObject({
      retryLimit: 3,
      retryDelay: 30,
      retryBackoff: true,
      retryDelayMax: 600,
    });
  });
});

describe('fila pg-boss — definições sob demanda', () => {
  test('push-broadcast existe, tem handler e não colide com jobs cron', () => {
    const queueNames = queueDefinitions.map((definition) => definition.name);
    const jobNames = jobDefinitions.map((definition) => definition.name);

    expect(queueNames).toContain('push-broadcast');

    const broadcast = queueDefinitions.find((definition) => definition.name === 'push-broadcast');

    expect(typeof broadcast.handler).toBe('function');

    for (const name of queueNames) {
      expect(jobNames).not.toContain(name);
    }
  });
});

describe('fila pg-boss — conexão', () => {
  test('em teste nunca usa DATABASE_URL (banco gerenciado)', () => {
    const originalDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://user:password@managed.example.com:5432/db';

    try {
      const configuration = getConnectionConfig();

      expect(configuration.connectionString).toBeUndefined();
      expect(configuration.host).toBe(process.env.POSTGRES_HOST);
    } finally {
      if (originalDatabaseUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = originalDatabaseUrl;
      }
    }
  });

  test('fora de teste, DATABASE_URL tem precedência', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalDatabaseUrl = process.env.DATABASE_URL;
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://user:password@managed.example.com:5432/db';

    try {
      const configuration = getConnectionConfig();

      expect(configuration.connectionString).toBe(process.env.DATABASE_URL);
    } finally {
      process.env.NODE_ENV = originalNodeEnv;

      if (originalDatabaseUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = originalDatabaseUrl;
      }
    }
  });
});
