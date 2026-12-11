import billing from 'models/billing.js';

// SEC-003: o provider `dev` concede entitlement sem pagamento — em produção
// isso precisa falhar, independentemente do payload do cliente.
describe('models/billing — createCheckout com provider dev', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env.NODE_ENV = originalEnv.NODE_ENV;
  });

  test('fora de produção, dev continua disponível (não toca no banco antes do guard)', async () => {
    process.env.NODE_ENV = 'test';

    // Provider inválido para não chegar ao banco: só queremos garantir que o
    // guard de produção não interferiu fora de produção (erro de provider).
    await expect(
      billing.createCheckout({ id: 'id' }, { plan: 'monthly', provider: 'inexistente' }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  test('em produção, provider dev é bloqueado com 503', async () => {
    process.env.NODE_ENV = 'production';

    await expect(billing.createCheckout({ id: 'id' }, { plan: 'monthly', provider: 'dev' })).rejects.toMatchObject({
      statusCode: 503,
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:DEV_PROVIDER_IN_PRODUCTION',
    });
  });
});
