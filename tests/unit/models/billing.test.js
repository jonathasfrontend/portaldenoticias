import { NotFoundError } from 'errors';
import { createCheckoutSession, retrieveInvoice, retrieveSubscription, signWebhookPayload } from 'infra/stripe.js';
import billing from 'models/billing.js';
import entitlement from 'models/entitlement.js';
import user from 'models/user.js';

vi.mock('models/entitlement.js', () => ({
  default: {
    PLAN_DURATION_DAYS: { monthly: 30, annual: 365 },
    findActiveByUserId: vi.fn().mockResolvedValue(null),
    grant: vi.fn().mockResolvedValue({ entitlement: { id: 'ent_1' }, duplicated: false }),
    revokeByProviderRef: vi.fn(),
    revokeWithTombstone: vi.fn(),
  },
}));

vi.mock('infra/stripe.js', async () => {
  // Assinatura/verificação reais: os testes de webhook assinam o payload e o
  // `billing.js` verifica com o segredo do ambiente. Mesma instância no
  // `default` e nos named exports (o consumo pode ser por qualquer forma).
  const actual = await vi.importActual('infra/stripe.js');

  const stripeMock = {
    createCheckoutSession: vi.fn().mockResolvedValue({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/x' }),
    resolveApiBaseUrl: vi.fn(() => 'https://api.stripe.com'),
    signWebhookPayload: actual.signWebhookPayload,
    verifyWebhookSignature: actual.verifyWebhookSignature,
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

describe('models/billing — processStripeWebhook', () => {
  const USER_ID = '9c3d1a2b-0000-4000-8000-000000000001';
  const originalWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
    user.findOneById.mockResolvedValue({ id: USER_ID });
    entitlement.grant.mockResolvedValue({ entitlement: { id: 'ent_ok' }, duplicated: false });
    entitlement.revokeWithTombstone.mockResolvedValue({ id: 'ent_t', revoked_at: new Date() });
    entitlement.revokeByProviderRef.mockResolvedValue(null);
    retrieveSubscription.mockResolvedValue(null);
    retrieveInvoice.mockResolvedValue(null);
  });

  afterEach(() => {
    if (originalWebhookSecret === undefined) {
      delete process.env.STRIPE_WEBHOOK_SECRET;
    } else {
      process.env.STRIPE_WEBHOOK_SECRET = originalWebhookSecret;
    }
  });

  function stripeEvent(type, dataObject, extras = {}) {
    return {
      id: `evt_${Math.random().toString(16).slice(2)}`,
      type,
      created: 1_800_000_000,
      data: { object: dataObject },
      ...extras,
    };
  }

  function signedBody(event) {
    const rawBody = JSON.stringify(event);

    return { rawBody, header: signWebhookPayload(rawBody, 'whsec_test') };
  }

  test('invoice.paid com metadata no evento concede com provider_ref da subscription', async () => {
    entitlement.grant.mockResolvedValueOnce({ entitlement: { id: 'ent_9' }, duplicated: false });

    const event = stripeEvent('invoice.paid', {
      subscription: 'sub_123',
      parent: { subscription_details: { metadata: { user_id: USER_ID, plan: 'monthly' } } },
      lines: { data: [{ period: { end: 1_800_259_200 } }] },
    });
    const { rawBody, header } = signedBody(event);

    const result = await billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() });

    expect(result).toMatchObject({ received: true, event_type: 'invoice.paid', duplicated: false });
    expect(retrieveSubscription).not.toHaveBeenCalled();
    expect(entitlement.grant).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'stripe', provider_ref: 'sub_123', user_id: USER_ID, plan: 'monthly' }),
      expect.anything(),
    );
    // expires_at do item/linha do período (epoch s → Date)
    const { expires_at: expiresAt } = entitlement.grant.mock.calls[0][0];
    expect(expiresAt instanceof Date).toBe(true);
    expect(expiresAt.getTime()).toBe(1_800_259_200 * 1000);
  });

  test('precedência de expires_at: item da subscription → raiz → linha da fatura → fallback', async () => {
    // (a) sem metadata → retrieveSubscription devolve item com current_period_end
    retrieveSubscription.mockResolvedValueOnce({
      status: 'active',
      metadata: { user_id: USER_ID, plan: 'monthly' },
      items: { data: [{ current_period_end: 1_800_259_200 }] },
    });
    const eventA = stripeEvent('invoice.paid', { subscription: 'sub_1' });
    const bodyA = signedBody(eventA);
    await billing.processStripeWebhook(bodyA.rawBody, bodyA.header, { fetchImpl: vi.fn() });
    expect(retrieveSubscription).toHaveBeenCalledTimes(1);
    expect(entitlement.grant.mock.calls.at(-1)[0].expires_at.getTime()).toBe(1_800_259_200 * 1000);

    // (b) raiz da subscription (sem item) tem prioridade sobre a linha da fatura
    retrieveSubscription.mockResolvedValueOnce({
      status: 'active',
      metadata: { user_id: USER_ID, plan: 'monthly' },
      current_period_end: 1_800_260_000,
    });
    const eventB = stripeEvent('invoice.paid', {
      subscription: 'sub_2',
      lines: { data: [{ period: { end: 1_800_261_000 } }] },
    });
    const bodyB = signedBody(eventB);
    await billing.processStripeWebhook(bodyB.rawBody, bodyB.header, { fetchImpl: vi.fn() });
    expect(entitlement.grant.mock.calls.at(-1)[0].expires_at.getTime()).toBe(1_800_260_000 * 1000);

    // (c) metadata no evento (sem retrieve) → usa a linha da fatura
    const eventC = stripeEvent('invoice.paid', {
      subscription: 'sub_3',
      parent: { subscription_details: { metadata: { user_id: USER_ID, plan: 'monthly' } } },
      lines: { data: [{ period: { end: 1_800_261_000 } }] },
    });
    const bodyC = signedBody(eventC);
    await billing.processStripeWebhook(bodyC.rawBody, bodyC.header, { fetchImpl: vi.fn() });
    expect(entitlement.grant.mock.calls.at(-1)[0].expires_at.getTime()).toBe(1_800_261_000 * 1000);

    // (d) sem período em lugar nenhum → fallback event.created + duração do plano
    retrieveSubscription.mockResolvedValueOnce({
      status: 'active',
      metadata: { user_id: USER_ID, plan: 'annual' },
    });
    const eventD = stripeEvent('invoice.paid', { subscription: 'sub_4' });
    const bodyD = signedBody(eventD);
    await billing.processStripeWebhook(bodyD.rawBody, bodyD.header, { fetchImpl: vi.fn() });
    const granted = entitlement.grant.mock.calls.at(-1)[0];
    expect(new Date(granted.expires_at).getTime()).toBe(new Date((1_800_000_000 + 365 * 86_400) * 1000).getTime());
  });

  test('subscription 404 / canceled / incomplete_expired / metadata ausente → 200 ignorado', async () => {
    for (const [mock, reason] of [
      [null, 'subscription-not-found'],
      [{ status: 'canceled' }, 'subscription-not-active'],
      [{ status: 'incomplete_expired' }, 'subscription-not-active'],
      [{ status: 'active' }, 'metadata-missing'],
    ]) {
      retrieveSubscription.mockResolvedValueOnce(mock);
      const event = stripeEvent('invoice.paid', { subscription: 'sub_x' });
      const { rawBody, header } = signedBody(event);

      const result = await billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() });

      expect(result).toMatchObject({ received: true, ignored: true, reason });
      expect(entitlement.grant).not.toHaveBeenCalled();
    }
  });

  test('metadata inválida no evento → 200 metadata-missing sem consultar a Stripe', async () => {
    for (const metadata of [
      { user_id: USER_ID, plan: 'weekly' },
      { user_id: 'nao-e-uuid', plan: 'monthly' },
    ]) {
      const event = stripeEvent('invoice.paid', {
        subscription: 'sub_bad_meta',
        parent: { subscription_details: { metadata } },
      });
      const { rawBody, header } = signedBody(event);

      const result = await billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() });

      expect(result).toMatchObject({ received: true, ignored: true, reason: 'metadata-missing' });
    }

    expect(retrieveSubscription).not.toHaveBeenCalled();
    expect(entitlement.grant).not.toHaveBeenCalled();
  });

  test('subscription com metadata inválida após retrieve → 200 metadata-missing', async () => {
    retrieveSubscription.mockResolvedValueOnce({
      status: 'active',
      metadata: { user_id: USER_ID, plan: 'weekly' },
    });
    const event = stripeEvent('invoice.paid', { subscription: 'sub_bad_meta_2' });
    const { rawBody, header } = signedBody(event);

    const result = await billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() });

    expect(result).toMatchObject({ received: true, ignored: true, reason: 'metadata-missing' });
    expect(entitlement.grant).not.toHaveBeenCalled();
  });

  test('falha 5xx/rede na Stripe → 502 (para o Stripe retentar)', async () => {
    retrieveSubscription.mockRejectedValueOnce(Object.assign(new Error('boom'), { statusCode: 502 }));
    const event = stripeEvent('invoice.paid', { subscription: 'sub_x' });
    const { rawBody, header } = signedBody(event);

    await expect(billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() })).rejects.toMatchObject({
      statusCode: 502,
    });
  });

  test('fatura avulsa (sem subscription) → 200 ignorado', async () => {
    const event = stripeEvent('invoice.paid', { parent: { subscription_details: {} } });
    const { rawBody, header } = signedBody(event);

    const result = await billing.processStripeWebhook(rawBody, header, { fetchImpl: vi.fn() });

    expect(result).toMatchObject({ received: true, ignored: true, reason: 'not-a-subscription-invoice' });
    expect(entitlement.grant).not.toHaveBeenCalled();
  });

  test('customer.subscription.deleted com metadata → tombstone; sem metadata → só UPDATE', async () => {
    const eventA = stripeEvent('customer.subscription.deleted', {
      id: 'sub_del_1',
      metadata: { user_id: USER_ID, plan: 'monthly' },
    });
    const bodyA = signedBody(eventA);
    const resultA = await billing.processStripeWebhook(bodyA.rawBody, bodyA.header, {});

    expect(resultA.duplicated).toBe(false);
    expect(entitlement.revokeWithTombstone).toHaveBeenCalledWith(
      { provider: 'stripe', provider_ref: 'sub_del_1', user_id: USER_ID, plan: 'monthly' },
      expect.anything(),
    );

    entitlement.revokeByProviderRef.mockResolvedValueOnce(null);
    const eventB = stripeEvent('customer.subscription.deleted', { id: 'sub_del_2' });
    const bodyB = signedBody(eventB);
    const resultB = await billing.processStripeWebhook(bodyB.rawBody, bodyB.header, {});

    expect(resultB.duplicated).toBe(true);
    expect(entitlement.revokeByProviderRef).toHaveBeenCalledWith('stripe', 'sub_del_2', expect.anything());
  });

  test('customer.subscription.deleted com metadata inválida → fallback UPDATE por provider_ref', async () => {
    for (const metadata of [
      { user_id: 'nao-e-uuid', plan: 'monthly' },
      { user_id: USER_ID, plan: 'weekly' },
    ]) {
      const event = stripeEvent('customer.subscription.deleted', { id: 'sub_del_bad', metadata });
      const { rawBody, header } = signedBody(event);

      const result = await billing.processStripeWebhook(rawBody, header, {});

      expect(result.duplicated).toBe(true);
    }

    expect(entitlement.revokeWithTombstone).not.toHaveBeenCalled();
    expect(entitlement.revokeByProviderRef).toHaveBeenCalledTimes(2);
    expect(entitlement.revokeByProviderRef).toHaveBeenCalledWith('stripe', 'sub_del_bad', expect.anything());
  });

  test('customer.subscription.deleted com metadata válida e usuário inexistente → fallback UPDATE', async () => {
    user.findOneById.mockRejectedValueOnce(
      new NotFoundError({
        message: 'O id não foi encontrado no sistema.',
        action: 'Verifique se o "id" está digitado corretamente.',
        errorLocationCode: 'MODEL:USER:FIND_ONE_BY_ID:NOT_FOUND',
      }),
    );
    const event = stripeEvent('customer.subscription.deleted', {
      id: 'sub_del_ghost',
      metadata: { user_id: USER_ID, plan: 'annual' },
    });
    const { rawBody, header } = signedBody(event);

    const result = await billing.processStripeWebhook(rawBody, header, {});

    expect(result.duplicated).toBe(true);
    expect(entitlement.revokeWithTombstone).not.toHaveBeenCalled();
    expect(entitlement.revokeByProviderRef).toHaveBeenCalledWith('stripe', 'sub_del_ghost', expect.anything());

    user.findOneById.mockResolvedValueOnce(null);
    const eventNull = stripeEvent('customer.subscription.deleted', {
      id: 'sub_del_null',
      metadata: { user_id: USER_ID, plan: 'monthly' },
    });
    const bodyNull = signedBody(eventNull);
    const resultNull = await billing.processStripeWebhook(bodyNull.rawBody, bodyNull.header, {});

    expect(resultNull.duplicated).toBe(true);
    expect(entitlement.revokeByProviderRef).toHaveBeenCalledWith('stripe', 'sub_del_null', expect.anything());
  });

  test('charge.refunded: parcial ignorado; total com invoice+metadata revoga com tombstone', async () => {
    const partial = stripeEvent('charge.refunded', {
      amount: 1000,
      amount_refunded: 200,
      refunded: false,
      invoice: 'in_1',
    });
    const partialBody = signedBody(partial);
    expect((await billing.processStripeWebhook(partialBody.rawBody, partialBody.header, {})).reason).toBe(
      'partial-refund',
    );
    expect(retrieveInvoice).not.toHaveBeenCalled();

    retrieveInvoice.mockResolvedValueOnce({
      subscription: 'sub_9',
      parent: { subscription_details: {} },
    });
    retrieveSubscription.mockResolvedValueOnce({
      status: 'active',
      metadata: { user_id: USER_ID, plan: 'monthly' },
    });
    const full = stripeEvent('charge.refunded', {
      amount: 1000,
      amount_refunded: 1000,
      refunded: true,
      invoice: 'in_2',
    });
    const fullBody = signedBody(full);
    const result = await billing.processStripeWebhook(fullBody.rawBody, fullBody.header, {});

    expect(result.duplicated).toBe(false);
    expect(entitlement.revokeWithTombstone).toHaveBeenCalledWith(
      { provider: 'stripe', provider_ref: 'sub_9', user_id: USER_ID, plan: 'monthly' },
      expect.anything(),
    );

    const noInvoice = stripeEvent('charge.refunded', { amount: 1000, amount_refunded: 1000, refunded: true });
    const noInvoiceBody = signedBody(noInvoice);
    expect((await billing.processStripeWebhook(noInvoiceBody.rawBody, noInvoiceBody.header, {})).reason).toBe(
      'charge-without-invoice',
    );
  });

  test('charge.refunded total com subscription 404 → revoga só por provider_ref', async () => {
    retrieveInvoice.mockResolvedValueOnce({ subscription: 'sub_404' });
    retrieveSubscription.mockResolvedValueOnce(null);
    const event = stripeEvent('charge.refunded', {
      amount: 500,
      amount_refunded: 500,
      refunded: true,
      invoice: 'in_404',
    });
    const { rawBody, header } = signedBody(event);

    const result = await billing.processStripeWebhook(rawBody, header, {});

    expect(result.duplicated).toBe(true);
    expect(entitlement.revokeWithTombstone).not.toHaveBeenCalled();
    expect(entitlement.revokeByProviderRef).toHaveBeenCalledWith('stripe', 'sub_404', expect.anything());
  });

  test('evento desconhecido → 200 ignorado sem tocar no banco', async () => {
    const unknown = stripeEvent('payout.created', {});
    const { rawBody, header } = signedBody(unknown);

    const result = await billing.processStripeWebhook(rawBody, header, {});

    expect(result).toMatchObject({ received: true, ignored: true });
    expect(entitlement.grant).not.toHaveBeenCalled();
    expect(entitlement.revokeWithTombstone).not.toHaveBeenCalled();
    expect(entitlement.revokeByProviderRef).not.toHaveBeenCalled();
  });

  test('JSON inválido com assinatura válida → 422', async () => {
    const rawBody = 'não é json';
    const header = signWebhookPayload(rawBody, 'whsec_test');

    await expect(billing.processStripeWebhook(rawBody, header, {})).rejects.toMatchObject({
      statusCode: 422,
      errorLocationCode: 'MODEL:BILLING:PROCESS_STRIPE_WEBHOOK:INVALID_JSON',
    });
  });

  test('usuário inexistente com metadata válida → 422 (null e NotFoundError)', async () => {
    user.findOneById.mockResolvedValueOnce(null);
    const ghost = stripeEvent('invoice.paid', {
      subscription: 'sub_g',
      parent: { subscription_details: { metadata: { user_id: USER_ID, plan: 'monthly' } } },
    });
    const ghostBody = signedBody(ghost);

    await expect(billing.processStripeWebhook(ghostBody.rawBody, ghostBody.header, {})).rejects.toMatchObject({
      statusCode: 422,
      errorLocationCode: 'MODEL:BILLING:PROCESS_WEBHOOK:USER_NOT_FOUND',
    });

    user.findOneById.mockRejectedValueOnce(
      new NotFoundError({
        message: 'O id não foi encontrado no sistema.',
        action: 'Verifique se o "id" está digitado corretamente.',
        errorLocationCode: 'MODEL:USER:FIND_ONE_BY_ID:NOT_FOUND',
      }),
    );
    const ghost2 = stripeEvent('invoice.paid', {
      subscription: 'sub_g2',
      parent: { subscription_details: { metadata: { user_id: USER_ID, plan: 'monthly' } } },
    });
    const ghost2Body = signedBody(ghost2);

    await expect(billing.processStripeWebhook(ghost2Body.rawBody, ghost2Body.header, {})).rejects.toMatchObject({
      statusCode: 422,
      errorLocationCode: 'MODEL:BILLING:PROCESS_WEBHOOK:USER_NOT_FOUND',
    });
  });

  test('assinatura inválida → 401 antes de qualquer processamento', async () => {
    const event = stripeEvent('invoice.paid', { subscription: 'sub_1' });
    const { rawBody } = signedBody(event);

    await expect(billing.processStripeWebhook(rawBody, 't=1,v1=deadbeef', {})).rejects.toMatchObject({
      statusCode: 401,
    });

    const wrongSecretHeader = signWebhookPayload(rawBody, 'whsec_other');
    await expect(billing.processStripeWebhook(rawBody, wrongSecretHeader, {})).rejects.toMatchObject({
      statusCode: 401,
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:INVALID_SIGNATURE',
    });
    expect(entitlement.grant).not.toHaveBeenCalled();
  });
});
