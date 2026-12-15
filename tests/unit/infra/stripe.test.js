import crypto from 'node:crypto';

import { resolveApiBaseUrl, signWebhookPayload, verifyWebhookSignature } from 'infra/stripe.js';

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

  it('signWebhookPayload produz header no formato real', () => {
    const header = signWebhookPayload(BODY, SECRET, timestamp);

    expect(header).toBe(sign(BODY, SECRET, timestamp));
  });

  it('resolveApiBaseUrl ignora STRIPE_API_BASE_URL em produção', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.STRIPE_API_BASE_URL = 'http://localhost:18999';
    process.env.NODE_ENV = 'production';
    expect(resolveApiBaseUrl()).toBe('https://api.stripe.com');
    process.env.NODE_ENV = 'test';
    expect(resolveApiBaseUrl()).toBe('http://localhost:18999');
    process.env.NODE_ENV = originalNodeEnv;
    delete process.env.STRIPE_API_BASE_URL;
  });
});
