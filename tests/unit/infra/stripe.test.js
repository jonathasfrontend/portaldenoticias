import crypto from 'node:crypto';

import {
  createCheckoutSession,
  resolveApiBaseUrl,
  retrieveInvoice,
  retrieveSubscription,
  signWebhookPayload,
  verifyWebhookSignature,
} from 'infra/stripe.js';

const SECRET = 'whsec_test';
const BODY = JSON.stringify({ id: 'evt_1', type: 'invoice.paid' });

function sign(rawBody, secret, timestamp) {
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  return `t=${timestamp},v1=${signature}`;
}

describe('infra/stripe — assinatura de webhook', () => {
  const timestamp = 1_800_000_000;

  it('aceita assinatura válida', () => {
    expect(() =>
      verifyWebhookSignature(BODY, sign(BODY, SECRET, timestamp), {
        secret: SECRET,
        now: (timestamp + 60) * 1000,
      }),
    ).not.toThrow();
  });

  it('rejeita corpo alterado, segredo errado e timestamp fora da tolerância', () => {
    const header = sign(BODY, SECRET, timestamp);

    expect(() => verifyWebhookSignature(BODY + 'x', header, { secret: SECRET, now: timestamp * 1000 })).toThrow(
      expect.objectContaining({ statusCode: 401 }),
    );
    expect(() =>
      verifyWebhookSignature(BODY, sign(BODY, 'whsec_errado', timestamp), {
        secret: SECRET,
        now: timestamp * 1000,
      }),
    ).toThrow(expect.objectContaining({ statusCode: 401 }));
    expect(() => verifyWebhookSignature(BODY, header, { secret: SECRET, now: (timestamp + 301) * 1000 })).toThrow(
      expect.objectContaining({ statusCode: 401 }),
    );
  });

  it('aceita múltiplos v1 (um válido) e ignora v0/chaves desconhecidas', () => {
    const unknown = `t=${timestamp},v0=abcd,k=v,` + sign(BODY, SECRET, timestamp).split(',').pop();

    expect(() => verifyWebhookSignature(BODY, unknown, { secret: SECRET, now: timestamp * 1000 })).not.toThrow();
  });

  it('rejeita header malformado/ausente', () => {
    for (const header of [undefined, '', 'sem-igual', 't=abc,v1=zz', 'v1=' + 'a'.repeat(64)]) {
      expect(() => verifyWebhookSignature(BODY, header, { secret: SECRET, now: 1_800_000_000_000 })).toThrow(
        expect.objectContaining({ statusCode: 401 }),
      );
    }
  });

  it('sem segredo → 503 com nome da variável', () => {
    expect(() => verifyWebhookSignature(BODY, sign(BODY, SECRET, timestamp), { secret: undefined })).toThrow(
      expect.objectContaining({ statusCode: 503, action: expect.stringContaining('STRIPE_WEBHOOK_SECRET') }),
    );
  });

  it('rejeita timestamp futuro fora da tolerância (Math.abs cobre o passado)', () => {
    const header = sign(BODY, SECRET, timestamp);

    expect(() => verifyWebhookSignature(BODY, header, { secret: SECRET, now: (timestamp - 301) * 1000 })).toThrow(
      expect.objectContaining({ statusCode: 401 }),
    );
  });

  it('signWebhookPayload sem segredo → 503 com nome da variável', () => {
    expect(() => signWebhookPayload(BODY, undefined)).toThrow(
      expect.objectContaining({ statusCode: 503, action: expect.stringContaining('STRIPE_WEBHOOK_SECRET') }),
    );
  });

  it('signWebhookPayload produz header no formato real', () => {
    const header = signWebhookPayload(BODY, SECRET, timestamp);

    expect(header).toBe(sign(BODY, SECRET, timestamp));
  });

  it('resolveApiBaseUrl ignora STRIPE_API_BASE_URL em produção', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalStripeApiBaseUrl = process.env.STRIPE_API_BASE_URL;

    try {
      process.env.STRIPE_API_BASE_URL = 'http://localhost:18999';
      process.env.NODE_ENV = 'production';
      expect(resolveApiBaseUrl()).toBe('https://api.stripe.com');
      process.env.NODE_ENV = 'test';
      expect(resolveApiBaseUrl()).toBe('http://localhost:18999');
    } finally {
      if (originalNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = originalNodeEnv;
      }

      if (originalStripeApiBaseUrl === undefined) {
        delete process.env.STRIPE_API_BASE_URL;
      } else {
        process.env.STRIPE_API_BASE_URL = originalStripeApiBaseUrl;
      }
    }
  });
});

describe('infra/stripe — helpers REST', () => {
  const base = {
    secretKey: 'sk_test_123',
    apiBaseUrl: 'https://api.stripe.test',
  };

  it('createCheckoutSession monta request com auth básica, form e idempotência', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }), {
        status: 200,
      }),
    );

    const session = await createCheckoutSession({
      ...base,
      priceId: 'price_monthly',
      userId: '9c3d' + '1a2b-0000-4000-8000-000000000000',
      plan: 'monthly',
      successUrl: 'http://localhost:3000/assinatura?checkout=sucesso',
      cancelUrl: 'http://localhost:3000/assinatura?checkout=cancelado',
      idempotencyKey: 'checkout:user:monthly:2026-12-15',
      apiVersion: '2024-06-20',
      fetchImpl,
    });

    expect(session).toStrictEqual({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' });

    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.stripe.test/v1/checkout/sessions');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe(`Basic ${Buffer.from('sk_test_123:').toString('base64')}`);
    expect(options.headers['Stripe-Version']).toBe('2024-06-20');
    expect(options.headers['Idempotency-Key']).toBe('checkout:user:monthly:2026-12-15');

    const form = Object.fromEntries(new URLSearchParams(options.body));
    expect(form).toMatchObject({
      mode: 'subscription',
      'line_items[0][price]': 'price_monthly',
      'line_items[0][quantity]': '1',
      'metadata[plan]': 'monthly',
      'subscription_data[metadata][plan]': 'monthly',
    });
  });

  it('createCheckoutSession mapeia erro da API para 502 sanitizado (sem chave no erro)', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: { code: 'card_declined' } }), { status: 402 }));

    const error = await createCheckoutSession({ ...base, priceId: 'price', userId: 'u', plan: 'monthly', fetchImpl })
      .then(() => {
        throw new Error('deveria ter rejeitado');
      })
      .catch((caughtError) => caughtError);

    expect(error).toMatchObject({ statusCode: 502 });
    expect(error.message).not.toContain('sk_test_123');
  });

  it('createCheckoutSession: 404 no POST (apiBaseUrl errada) vira 502, não sucesso com id indefinido', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('<html>404</html>', { status: 404 }));

    const error = await createCheckoutSession({ ...base, priceId: 'price', userId: 'u', plan: 'monthly', fetchImpl })
      .then(() => {
        throw new Error('deveria ter rejeitado');
      })
      .catch((caughtError) => caughtError);

    expect(error).toMatchObject({
      statusCode: 502,
      errorLocationCode: 'INFRA:STRIPE:CREATE_CHECKOUT_SESSION:INVALID_RESPONSE',
    });
    expect(error.message).not.toContain('sk_test_123');
    expect(error.message).not.toContain('<html>');
  });

  it('retrieveSubscription: 404 → null; 5xx/rede → 502', async () => {
    const notFound = vi.fn().mockResolvedValue(new Response('{}', { status: 404 }));
    await expect(retrieveSubscription('sub_x', { ...base, fetchImpl: notFound })).resolves.toBeNull();

    const boom = vi.fn().mockResolvedValue(new Response('{}', { status: 500 }));
    await expect(retrieveSubscription('sub_x', { ...base, fetchImpl: boom })).rejects.toMatchObject({
      statusCode: 502,
    });

    const network = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(retrieveSubscription('sub_x', { ...base, fetchImpl: network })).rejects.toMatchObject({
      statusCode: 502,
    });
  });

  it('retrieveSubscription e retrieveInvoice montam GET com path correto', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ id: 'obj_1' }), { status: 200 })));

    await retrieveSubscription('sub_1', { ...base, fetchImpl });
    await retrieveInvoice('in_1', { ...base, fetchImpl });

    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.stripe.test/v1/subscriptions/sub_1');
    expect(fetchImpl.mock.calls[0][1].method).toBe('GET');
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe(
      `Basic ${Buffer.from('sk_test_123:').toString('base64')}`,
    );
    expect(fetchImpl.mock.calls[1][0]).toBe('https://api.stripe.test/v1/invoices/in_1');
  });
});
