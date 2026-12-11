import { assertCronSecret } from 'infra/jobs.js';

// SEC-004: em produção, rotas de job sem `CRON_SECRET` configurado devem
// falhar fechado (403), nunca abrir a superfície pública de disparo.
describe('assertCronSecret — fail-closed em produção', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env.CRON_SECRET = originalEnv.CRON_SECRET;
    process.env.NODE_ENV = originalEnv.NODE_ENV;
  });

  test('fora de produção, sem segredo, a rota continua aberta (dev/testes)', () => {
    process.env.NODE_ENV = 'test';
    delete process.env.CRON_SECRET;

    expect(() => assertCronSecret({ headers: {} })).not.toThrow();
  });

  test('em produção, sem segredo configurado, lança erro (fail-closed)', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.CRON_SECRET;

    expect(() => assertCronSecret({ headers: {} })).toThrow(/segredo do job não está configurado/i);
  });

  test('em produção, segredo errado lança erro', () => {
    process.env.NODE_ENV = 'production';
    process.env.CRON_SECRET = 'segredo-correto';

    expect(() => assertCronSecret({ headers: { 'x-cron-secret': 'errado' } })).toThrow(
      /segredo do job está ausente ou incorreto/i,
    );
  });

  test('em produção, segredo correto passa', () => {
    process.env.NODE_ENV = 'production';
    process.env.CRON_SECRET = 'segredo-correto';

    expect(() => assertCronSecret({ headers: { 'x-cron-secret': 'segredo-correto' } })).not.toThrow();
  });
});
