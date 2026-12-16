import { createCheckoutSession } from 'infra/stripe.js';
import billing from 'models/billing.js';
import entitlement from 'models/entitlement.js';

vi.mock('models/entitlement.js', () => ({
  default: {
    findActiveByUserId: vi.fn().mockResolvedValue(null),
    grant: vi.fn().mockResolvedValue({ entitlement: { id: 'ent_1' }, duplicated: false }),
    revokeByProviderRef: vi.fn(),
    revokeWithTombstone: vi.fn(),
  },
}));

vi.mock('infra/stripe.js', () => {
  // Mesma instância no `default` e nos named exports: o consumo pode ser por
  // qualquer uma das formas (`billing.js` usa named imports).
  const stripeMock = {
    createCheckoutSession: vi.fn().mockResolvedValue({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/x' }),
    resolveApiBaseUrl: vi.fn(() => 'https://api.stripe.com'),
    verifyWebhookSignature: vi.fn(),
    signWebhookPayload: vi.fn(),
    retrieveSubscription: vi.fn(),
    retrieveInvoice: vi.fn(),
  };

  return { default: stripeMock, ...stripeMock };
});

vi.mock('models/user.js', () => ({
  default: {
    findOneById: vi.fn(),
  },
}));

vi.mock('infra/logger.js', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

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

describe('models/billing — createCheckout com provider stripe', () => {
  const user = { id: '9c3d1a2b-0000-4000-8000-000000000001' };

  afterEach(() => {
    vi.clearAllMocks();
    delete process.env.BILLING_PROVIDER;
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PRICE_MONTHLY;
    delete process.env.STRIPE_PRICE_ANNUAL;
  });

  test('BILLING_PROVIDER=stripe sem body usa stripe e não concede entitlement', async () => {
    process.env.BILLING_PROVIDER = 'stripe';
    process.env.STRIPE_SECRET_KEY = 'sk_test';
    process.env.STRIPE_PRICE_MONTHLY = 'price_m';

    const checkout = await billing.createCheckout(user, { plan: 'monthly' });

    expect(checkout).toStrictEqual({
      provider: 'stripe',
      plan: 'monthly',
      provider_ref: 'cs_test_1',
      checkout_url: 'https://checkout.stripe.com/c/pay/x',
    });
    expect(entitlement.grant).not.toHaveBeenCalled();
    expect(createCheckoutSession).toHaveBeenCalledTimes(1);

    const args = createCheckoutSession.mock.calls[0][0];
    expect(args.priceId).toBe('price_m');
    expect(args.idempotencyKey).toBe(`checkout:${user.id}:monthly:${new Date().toISOString().slice(0, 10)}`);
    expect(args.successUrl).toContain('/assinatura?checkout=sucesso');
    expect(args.cancelUrl).toContain('/assinatura?checkout=cancelado');
  });

  test('body provider vence BILLING_PROVIDER', async () => {
    process.env.BILLING_PROVIDER = 'stripe';
    process.env.NODE_ENV = 'test';
    await billing.createCheckout(user, { plan: 'monthly', provider: 'dev' });
    expect(entitlement.grant).toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  test('stripe sem chave/price → 503 citando as variáveis', async () => {
    await expect(billing.createCheckout(user, { plan: 'monthly', provider: 'stripe' })).rejects.toMatchObject({
      statusCode: 503,
      action: expect.stringContaining('STRIPE_SECRET_KEY'),
    });

    process.env.STRIPE_SECRET_KEY = 'sk_test';
    await expect(billing.createCheckout(user, { plan: 'annual', provider: 'stripe' })).rejects.toMatchObject({
      statusCode: 503,
      action: expect.stringContaining('STRIPE_PRICE_ANNUAL'),
    });
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  test('entitlement ativa → 409 antes de chamar o gateway (dev e stripe)', async () => {
    entitlement.findActiveByUserId.mockResolvedValueOnce({ id: 'ent_ativa' });

    await expect(billing.createCheckout(user, { plan: 'monthly', provider: 'stripe' })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(createCheckoutSession).not.toHaveBeenCalled();

    // O `mockResolvedValueOnce` acima já foi consumido pela chamada stripe;
    // o guard 409 precisa valer também no ramo dev.
    entitlement.findActiveByUserId.mockResolvedValueOnce({ id: 'ent_ativa' });
    process.env.NODE_ENV = 'test';
    await expect(billing.createCheckout(user, { plan: 'monthly', provider: 'dev' })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(entitlement.grant).not.toHaveBeenCalled();
  });

  test('provider não suportado (body ou BILLING_PROVIDER) → 422 PROVIDER_NOT_SUPPORTED', async () => {
    process.env.NODE_ENV = 'test';

    await expect(billing.createCheckout(user, { plan: 'monthly', provider: 'pix' })).rejects.toMatchObject({
      statusCode: 422,
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:PROVIDER_NOT_SUPPORTED',
    });

    // A resolução via ambiente passa pelo mesmo gate de provider (ruling #5).
    process.env.BILLING_PROVIDER = 'pix';
    await expect(billing.createCheckout(user, { plan: 'monthly' })).rejects.toMatchObject({
      statusCode: 422,
      errorLocationCode: 'MODEL:BILLING:CREATE_CHECKOUT:PROVIDER_NOT_SUPPORTED',
    });
  });
});

// SEC-003: o webhook legado `dev` concede entitlement sem pagamento — em
// produção precisa falhar antes de qualquer efeito.
describe('models/billing — processWebhook com provider dev em produção', () => {
  test('webhook legado dev é bloqueado com 503', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      await expect(
        billing.processWebhook({
          event_type: 'subscription.paid',
          provider: 'dev',
          provider_ref: 'dev_x',
          user_id: '9c3d1a2b-0000-4000-8000-000000000001',
          plan: 'monthly',
        }),
      ).rejects.toMatchObject({
        statusCode: 503,
        errorLocationCode: 'MODEL:BILLING:PROCESS_WEBHOOK:DEV_PROVIDER_IN_PRODUCTION',
      });
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });
});
