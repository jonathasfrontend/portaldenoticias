import crypto from 'node:crypto';

import { ServiceError, UnauthorizedError } from 'errors';

const DEFAULT_API_BASE_URL = 'https://api.stripe.com';
const DEFAULT_TOLERANCE_SECONDS = 300;

function resolveApiBaseUrl() {
  if (process.env.NODE_ENV === 'production') {
    return DEFAULT_API_BASE_URL;
  }

  return process.env.STRIPE_API_BASE_URL || DEFAULT_API_BASE_URL;
}

function signWebhookPayload(rawBody, secret, timestamp = Math.floor(Date.now() / 1000)) {
  if (!secret) {
    throw new ServiceError({
      message: 'O segredo do webhook do Stripe não está configurado.',
      action: 'Defina "STRIPE_WEBHOOK_SECRET" no ambiente.',
      errorLocationCode: 'INFRA:STRIPE:SIGN_WEBHOOK_PAYLOAD:SECRET_NOT_FOUND',
      statusCode: 503,
    });
  }

  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  return `t=${timestamp},v1=${signature}`;
}

function parseSignatureHeader(signatureHeader) {
  if (typeof signatureHeader !== 'string' || signatureHeader.length === 0) {
    return null;
  }

  const parts = signatureHeader.split(',').map((part) => {
    const separatorIndex = part.indexOf('=');

    return separatorIndex === -1 ? null : [part.slice(0, separatorIndex).trim(), part.slice(separatorIndex + 1).trim()];
  });

  if (parts.some((part) => part === null)) {
    return null;
  }

  // `v0` e chaves desconhecidas são ignoradas por design (spec §9.2).
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);

  if (!Number.isInteger(timestamp) || signatures.length === 0) {
    return null;
  }

  return { timestamp, signatures };
}

function signaturesMatch(expectedHex, receivedHexList) {
  const expected = Buffer.from(expectedHex, 'hex');

  return receivedHexList.some((receivedHex) => {
    const received = Buffer.from(receivedHex, 'hex');

    // `timingSafeEqual` exige buffers de mesmo tamanho; comparar sem vazar
    // timing quando o comprimento difere.
    return received.length === expected.length && crypto.timingSafeEqual(received, expected);
  });
}

function verifyWebhookSignature(
  rawBody,
  signatureHeader,
  { secret = process.env.STRIPE_WEBHOOK_SECRET, toleranceSeconds = DEFAULT_TOLERANCE_SECONDS, now = Date.now() } = {},
) {
  if (!secret) {
    throw new ServiceError({
      message: 'O segredo do webhook do Stripe não está configurado.',
      action: 'Defina "STRIPE_WEBHOOK_SECRET" no ambiente.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:SECRET_NOT_FOUND',
      statusCode: 503,
    });
  }

  const parsed = parseSignatureHeader(signatureHeader);

  if (!parsed) {
    throw new UnauthorizedError({
      message: 'O header "stripe-signature" está ausente ou malformado.',
      action: 'Envie o header no formato t=timestamp,v1=assinatura.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:INVALID_HEADER',
    });
  }

  const ageInSeconds = Math.abs(Math.floor(now / 1000) - parsed.timestamp);

  if (ageInSeconds > toleranceSeconds) {
    throw new UnauthorizedError({
      message: 'O timestamp da assinatura do webhook está fora da tolerância.',
      action: 'Verifique o relógio do emissor e reenvie o evento.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:TIMESTAMP_OUT_OF_TOLERANCE',
    });
  }

  const expectedHex = crypto.createHmac('sha256', secret).update(`${parsed.timestamp}.${rawBody}`).digest('hex');

  if (!signaturesMatch(expectedHex, parsed.signatures)) {
    throw new UnauthorizedError({
      message: 'A assinatura do webhook do Stripe é inválida.',
      action: 'Verifique o segredo configurado e se o corpo não foi alterado.',
      errorLocationCode: 'INFRA:STRIPE:VERIFY_WEBHOOK_SIGNATURE:INVALID_SIGNATURE',
    });
  }
}

async function stripeRequest({
  method,
  path,
  secretKey,
  apiBaseUrl,
  apiVersion,
  body,
  headers: extraHeaders = {},
  fetchImpl = globalThis.fetch,
  errorLocationCode,
}) {
  try {
    // `Authorization` sempre prevalece; extras (ex.: `Idempotency-Key`) são mesclados.
    const headers = {
      ...extraHeaders,
      Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`,
    };

    if (apiVersion) {
      headers['Stripe-Version'] = apiVersion;
    }

    const response = await fetchImpl(`${apiBaseUrl}${path}`, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });

    const rawBody = await response.text();

    let parsed = null;

    try {
      parsed = JSON.parse(rawBody);
    } catch {
      parsed = null;
    }

    if (response.status === 404) {
      return { notFound: true };
    }

    if (!response.ok || parsed === null) {
      // Contexto sanitizado: nunca a chave nem o corpo inteiro da resposta.
      throw new ServiceError({
        message: 'A API do Stripe respondeu com erro.',
        action: 'Verifique as credenciais e o status do serviço Stripe; o Stripe retenta eventos com 502.',
        errorLocationCode,
        statusCode: 502,
        context: {
          status: response.status,
          stripe_error_code: parsed?.error?.code ?? null,
          request_id: parsed?.request_id ?? null,
        },
      });
    }

    return parsed;
  } catch (error) {
    if (error instanceof ServiceError) {
      throw error;
    }

    throw new ServiceError({
      message: 'Não foi possível falar com a API do Stripe.',
      action: 'Verifique a conectividade de saída; o Stripe retenta eventos com 502.',
      errorLocationCode,
      statusCode: 502,
      cause: error.stack,
    });
  }
}

async function createCheckoutSession({
  secretKey,
  priceId,
  userId,
  plan,
  successUrl,
  cancelUrl,
  apiBaseUrl,
  apiVersion,
  idempotencyKey,
  fetchImpl,
}) {
  const fields = new URLSearchParams({
    mode: 'subscription',
    'line_items[0][price]': priceId,
    'line_items[0][quantity]': '1',
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: userId,
    'metadata[user_id]': userId,
    'metadata[plan]': plan,
    'subscription_data[metadata][user_id]': userId,
    'subscription_data[metadata][plan]': plan,
  });

  const headers = {};

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const session = await stripeRequest({
    method: 'POST',
    path: '/v1/checkout/sessions',
    secretKey,
    apiBaseUrl,
    apiVersion,
    body: fields.toString(),
    headers,
    fetchImpl,
    errorLocationCode: 'INFRA:STRIPE:CREATE_CHECKOUT_SESSION:API_ERROR',
  });

  // 404 em POST (ex.: `apiBaseUrl` mal configurada) ou corpo sem `id`/`url`
  // não pode virar "sucesso" com `id: undefined`. Mesma sanitização do 502
  // acima: nunca a chave nem o corpo bruto da resposta.
  if (session.notFound || !session.id || !session.url) {
    throw new ServiceError({
      message: 'A API do Stripe respondeu com uma resposta inválida para a criação do checkout.',
      action: 'Verifique a "STRIPE_API_BASE_URL" e as credenciais do Stripe; o Stripe retenta eventos com 502.',
      errorLocationCode: 'INFRA:STRIPE:CREATE_CHECKOUT_SESSION:INVALID_RESPONSE',
      statusCode: 502,
      context: {
        not_found: session.notFound === true,
        has_session_id: Boolean(session.id),
        has_session_url: Boolean(session.url),
      },
    });
  }

  return { id: session.id, url: session.url };
}

async function retrieveSubscription(subscriptionId, opts = {}) {
  const result = await stripeRequest({
    method: 'GET',
    path: `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
    secretKey: opts.secretKey,
    apiBaseUrl: opts.apiBaseUrl ?? resolveApiBaseUrl(),
    apiVersion: opts.apiVersion,
    fetchImpl: opts.fetchImpl,
    errorLocationCode: 'INFRA:STRIPE:RETRIEVE_SUBSCRIPTION:API_ERROR',
  });

  return result.notFound ? null : result;
}

async function retrieveInvoice(invoiceId, opts = {}) {
  const result = await stripeRequest({
    method: 'GET',
    path: `/v1/invoices/${encodeURIComponent(invoiceId)}`,
    secretKey: opts.secretKey,
    apiBaseUrl: opts.apiBaseUrl ?? resolveApiBaseUrl(),
    apiVersion: opts.apiVersion,
    fetchImpl: opts.fetchImpl,
    errorLocationCode: 'INFRA:STRIPE:RETRIEVE_INVOICE:API_ERROR',
  });

  return result.notFound ? null : result;
}

export {
  createCheckoutSession,
  retrieveInvoice,
  retrieveSubscription,
  resolveApiBaseUrl,
  signWebhookPayload,
  verifyWebhookSignature,
};
export default Object.freeze({
  createCheckoutSession,
  retrieveInvoice,
  retrieveSubscription,
  resolveApiBaseUrl,
  signWebhookPayload,
  verifyWebhookSignature,
});
